import os
from datetime import UTC, datetime
from hmac import compare_digest, digest
from secrets import token_urlsafe
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import func, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import OperationalError

from campus import application as use
from campus import contracts as c
from campus.admin import mount_admin
from campus.covers import cover_response, logo_response
from campus.db import catalog as repo
from campus.db import models as m
from campus.db.session import engine

app = FastAPI(title="Andromeda Campus API", version="1.0.0")
router = APIRouter(
    prefix="/api/v1",
    responses={
        **{code: {"model": c.Error} for code in (401, 404, 409, 429, 503)},
        422: {"model": c.Error, "description": "Unprocessable Content"},
    },
)
bearer = HTTPBearer(auto_error=False)
local_rate_secret = token_urlsafe(32)


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    return JSONResponse(
        {"error": f"http_{exc.status_code}", "message": str(exc.detail)},
        status_code=exc.status_code,
        headers=exc.headers,
    )


@app.exception_handler(RequestValidationError)
async def invalid(request: Request, exc: RequestValidationError):
    return JSONResponse(
        {"error": "validation", "message": "Проверьте значения полей запроса"}, status_code=422
    )


@app.exception_handler(OperationalError)
async def unavailable(request: Request, exc: OperationalError):
    return JSONResponse(
        {"error": "unavailable", "message": "База данных временно недоступна"}, status_code=503
    )


def require_admin(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]):
    token = os.getenv("CAMPUS_MODERATOR_TOKEN", "")
    supplied = credentials.credentials if credentials else ""
    if len(token) < 24 or not compare_digest(token.encode(), supplied.encode()):
        raise HTTPException(401, "Требуется ключ модератора", headers={"WWW-Authenticate": "Bearer"})


def charge(request, action, quota):
    address = request.client.host if request.client else "unknown"
    secret = os.getenv("CAMPUS_RATE_SECRET", "") or local_rate_secret
    key = digest(secret.encode(), f"{action}:{address}".encode(), "sha256").hex()
    bucket = int(datetime.now(UTC).timestamp() // 60) * 60
    with engine.begin() as db:
        db.execute(m.rate_limits.delete().where(m.rate_limits.c.bucket_start < bucket - 120))
        statement = insert(m.rate_limits).values(bucket_start=bucket, key=key, hits=1)
        hits = db.scalar(
            statement.on_conflict_do_update(
                index_elements=[m.rate_limits.c.bucket_start, m.rate_limits.c.key],
                set_={"hits": m.rate_limits.c.hits + 1},
            ).returning(m.rate_limits.c.hits)
        )
    if hits > quota:
        raise HTTPException(
            429, "Слишком много запросов. Попробуйте через минуту", headers={"Retry-After": "60"}
        )


SearchText = Annotated[str | None, Query(max_length=160)]
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0, le=10000)]


@router.get("/health")
def health() -> dict[str, str]:
    with engine.connect() as db:
        db.execute(text("select 1"))
    return {"status": "ok"}


@router.get("/taxonomies", response_model=c.Taxonomies)
def taxonomies():
    with engine.connect() as db:
        return {"categories": repo.taxons(db, m.categories), "interests": repo.taxons(db, m.interests)}


@router.get("/organizations", response_model=c.Organizations)
def organizations(
    q: SearchText = None,
    category: c.Slug | None = None,
    interest: c.Slug | None = None,
    format: c.Format | None = None,
    recruitment: c.Recruitment | None = None,
    sort: Literal["name", "new"] = "name",
    limit: Limit = 24,
    offset: Offset = 0,
    include_demo: bool = True,
    first_visit: bool = False,
):
    with engine.connect() as db:
        return repo.filter_catalog(
            db,
            m.organizations,
            q=q,
            category=category,
            interest=interest,
            format=format,
            recruitment=recruitment,
            sort=sort,
            limit=limit,
            offset=offset,
            include_demo=include_demo,
            first_visit=first_visit,
        )


@router.get("/club-covers/{slug}", include_in_schema=False)
def uploaded_club_cover(slug: c.Slug):
    return cover_response(slug, published_only=True)


@router.get("/club-logos/{slug}", include_in_schema=False)
def uploaded_club_logo(slug: c.Slug):
    return logo_response(slug, published_only=True)


@router.get("/organizations/{slug}", response_model=c.OrganizationDetail)
def organization(slug: c.Slug):
    with engine.connect() as db:
        row = repo.public_row(db, m.organizations, slug)
        if not row:
            raise HTTPException(404, "Клуб не найден")
        result = repo.organization(db, row)
        sources = repo.sources(db, "organization", slug, m.org_sources)
        return {
            **result,
            "sources": sources,
            "verified_at": latest(sources),
            "interests": repo.related(db, m.org_interests, "organization", slug, m.interests, "interest"),
            "links": db.execute(
                select(m.org_links)
                .where(m.org_links.c.organization == slug)
                .order_by(m.org_links.c.kind, m.org_links.c.url)
            )
            .mappings()
            .all(),
            "upcoming": repo.by_organizer(db, slug, include_demo=row["demo"]),
            "similar": repo.filter_catalog(
                db,
                m.organizations,
                exclude=slug,
                limit=4,
                category=result["categories"][0]["slug"],
                include_demo=row["demo"],
            )["items"]
            if result["categories"]
            else [],
        }


def latest(sources):
    return max((source["verified_at"] for source in sources if source["verified_at"]), default=None)


@router.get("/events", response_model=c.Events)
def events(
    q: SearchText = None,
    category: c.Slug | None = None,
    interest: c.Slug | None = None,
    format: c.Format | None = None,
    status: Literal["open", "closed", "planned", "unknown", "not_required"] | None = None,
    scope: Literal["upcoming", "week", "past", "changes", "all"] = "upcoming",
    sort: Literal["date", "date_desc"] = "date",
    limit: Limit = 24,
    offset: Offset = 0,
    include_demo: bool = True,
    campus: Literal["moscow", "mytishchi", "kaluga"] | None = None,
):
    with engine.connect() as db:
        return repo.filter_catalog(
            db,
            m.events,
            q=q,
            category=category,
            interest=interest,
            format=format,
            status=status,
            scope=scope,
            sort=sort,
            limit=limit,
            offset=offset,
            include_demo=include_demo,
            campus=campus,
        )


@router.get("/events/{slug}", response_model=c.EventDetail)
def event(slug: c.Slug):
    with engine.connect() as db:
        row = repo.public_row(db, m.events, slug)
        if not row:
            raise HTTPException(404, "Мероприятие не найдено")
        sources = repo.sources(db, "event", slug, m.event_sources)
        return {**repo.event(db, row), "sources": sources, "verified_at": latest(sources)}


@router.get("/search", response_model=c.Search)
def search(q: Annotated[str, Query(min_length=1, max_length=160)], limit: Limit = 10):
    with engine.connect() as db:
        return {
            "organizations": repo.filter_catalog(db, m.organizations, q=q, limit=limit),
            "events": repo.filter_catalog(db, m.events, q=q, sort="date", limit=limit),
        }


@router.get("/recommendations/options", response_model=list[c.Option])
def options():
    with engine.connect() as db:
        return (
            db.execute(select(m.options).order_by(m.options.c.dimension, m.options.c.slug)).mappings().all()
        )


@router.post("/recommendations", response_model=c.Recommendation, status_code=201)
def recommend(payload: c.Answers, request: Request, include_demo: bool = True):
    charge(request, "recommendation", 20)
    with engine.begin() as db:
        try:
            return use.recommend(db, payload.answers, include_demo=include_demo)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc


@router.get("/recommendations/{session_id}", response_model=c.Recommendation)
def recommendation(session_id: UUID, include_demo: bool = True):
    with engine.connect() as db:
        result = use.recommendation(db, session_id, include_demo=include_demo)
        if result is None:
            raise HTTPException(404, "Результат подбора не найден")
        return result


@router.post("/feedback", response_model=c.Receipt, status_code=201)
def feedback(payload: c.Report, request: Request):
    charge(request, "feedback", 6)
    with engine.begin() as db:
        if payload.organization and payload.event:
            raise HTTPException(422, "Укажите только одну запись каталога")
        for slug, table in ((payload.organization, m.organizations), (payload.event, m.events)):
            if slug and not repo.public_row(db, table, slug):
                raise HTTPException(404, "Запись каталога не найдена")
        item = db.scalar(
            m.feedback.insert().values(**payload.model_dump(mode="json")).returning(m.feedback.c.id)
        )
        use.activity(db, "feedback_submit")
        return {"id": item}


@router.post("/analytics", status_code=204)
def analytics(payload: c.Activity, request: Request):
    charge(request, "analytics", 180)
    with engine.begin() as db:
        use.activity(db, payload.kind)


@router.get("/moderation/reports", response_model=list[c.ReportView], dependencies=[Depends(require_admin)])
def reports(
    status: Literal["pending", "accepted", "rejected", "all"] = "pending",
    limit: Limit = 24,
    offset: Offset = 0,
):
    query = (
        select(m.feedback, m.decisions.c.decision, m.decisions.c.note)
        .outerjoin(m.decisions)
        .order_by(m.feedback.c.created_at.desc(), m.feedback.c.id.desc())
        .limit(limit)
        .offset(offset)
    )
    if status != "all":
        query = query.where(m.decisions.c.decision == (None if status == "pending" else status))
    with engine.connect() as db:
        return db.execute(query).mappings().all()


@router.post(
    "/moderation/reports/{report_id}/decision", status_code=204, dependencies=[Depends(require_admin)]
)
def decide(report_id: int, payload: c.Decision):
    with engine.begin() as db:
        if not db.scalar(select(m.feedback.c.id).where(m.feedback.c.id == report_id)):
            raise HTTPException(404, "Обращение не найдено")
        statement = insert(m.decisions).values(report_id=report_id, **payload.model_dump())
        saved = db.scalar(statement.on_conflict_do_nothing().returning(m.decisions.c.report_id))
        if saved is None:
            raise HTTPException(409, "По обращению уже принято решение")


@router.get("/moderation/analytics", response_model=c.Statistics, dependencies=[Depends(require_admin)])
def statistics(start: c.AwareDatetime, end: c.AwareDatetime):
    if end <= start or (end - start).days > 366:
        raise HTTPException(422, "Укажите период длительностью до 366 дней")
    with engine.connect() as db:
        rows = db.execute(
            select(m.analytics.c.kind, func.count())
            .where(
                m.analytics.c.created_at >= start,
                m.analytics.c.created_at < end,
            )
            .group_by(m.analytics.c.kind)
        ).all()
        return {"start": start, "end": end, "counts": dict(rows)}


app.include_router(router)
mount_admin(app, charge)
