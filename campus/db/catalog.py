from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, or_, select, text

from campus.catalog_expansion import EVENT_ORGANIZERS
from campus.db import models as m


def now():
    return datetime.now(UTC)


def taxons(db, table):
    return db.execute(select(table).order_by(table.c.name)).mappings().all()


def related(db, relation, key, slug, table, target):
    return (
        db.execute(
            select(table)
            .join(relation, relation.c[target] == table.c.slug)
            .where(relation.c[key] == slug)
            .order_by(table.c.slug)
        )
        .mappings()
        .all()
    )


def organization(db, row):
    slug = row["slug"]
    has_cover, has_logo = db.execute(
        select(
            select(m.club_covers.c.organization).where(m.club_covers.c.organization == slug).exists(),
            select(m.club_logos.c.organization)
            .where(m.club_logos.c.organization == slug, m.club_logos.c.content.is_not(None))
            .exists(),
        )
    ).one()
    return {
        **row,
        "image_url": f"/api/v1/club-covers/{slug}" if has_cover else row["image_url"],
        "logo_url": f"/api/v1/club-logos/{slug}" if has_logo else None,
        "categories": related(db, m.org_categories, "organization", row["slug"], m.categories, "category"),
    }


def event(db, row):
    organizers = related(db, m.organizers, "event", row["slug"], m.organizations, "organization")
    public = []
    for organizer in organizers:
        slug = organizer["slug"]
        if organizer["publication"] == "published":
            public.append({"slug": slug, "name": organizer["name"], "has_profile": True})
        elif organizer["publication"] == "archived" and slug in EVENT_ORGANIZERS:
            public.append({"slug": slug, "name": EVENT_ORGANIZERS[slug], "has_profile": False})
    return {**row, "organizers": public}


def sources(db, key, slug, relation):
    rows = related(db, relation, key, slug, m.sources, "source")
    result = []
    for source in rows:
        verification = (
            db.execute(
                select(m.verifications)
                .where(m.verifications.c[key] == slug, m.verifications.c.source == source["slug"])
                .order_by(m.verifications.c.verified_at.desc(), m.verifications.c.id.desc())
                .limit(1)
            )
            .mappings()
            .first()
        )
        result.append(
            {
                **source,
                "received_at": verification["received_at"] if verification else None,
                "verified_at": verification["verified_at"] if verification else None,
            }
        )
    return result


def public_row(db, table, slug):
    return (
        db.execute(select(table).where(table.c.slug == slug, table.c.publication == "published"))
        .mappings()
        .first()
    )


def upcoming(table):
    return (table.c.state == "scheduled", table.c.starts_at >= now())


def by_organizer(db, slug, *, include_demo=True):
    query = (
        select(m.events)
        .join(m.organizers, m.organizers.c.event == m.events.c.slug)
        .where(
            m.organizers.c.organization == slug, m.events.c.publication == "published", *upcoming(m.events)
        )
        .order_by(m.events.c.starts_at, m.events.c.slug)
        .limit(8)
    )
    if not include_demo:
        query = query.where(m.events.c.demo.is_(False))
    return [event(db, row) for row in db.execute(query).mappings()]


def filter_catalog(
    db,
    table,
    *,
    q=None,
    category=None,
    interest=None,
    format=None,
    recruitment=None,
    status=None,
    scope="upcoming",
    sort="name",
    limit=24,
    offset=0,
    exclude=None,
    include_demo=True,
    campus=None,
    first_visit=False,
):
    is_event = table is m.events
    clauses = [table.c.publication == "published"]
    if not include_demo:
        clauses.append(table.c.demo.is_(False))
    if exclude:
        clauses.append(table.c.slug != exclude)
    if q and (q := q.strip()):
        q = q.lower().replace("ё", "е")
        pattern = "%" + q.replace("\\", "\\\\").replace("%", r"\%").replace("_", r"\_") + "%"
        document = table.c.document
        name = func.replace(func.lower(table.c.name.collate("campus_ru")), "ё", "е")
        matches = [
            document.op("@@")(func.plainto_tsquery(text("'russian'::regconfig"), q)),
            name.like(pattern, escape="\\"),
        ]
        if not is_event and q in {"волонтер", "волонтерство", "добровольчество", "доброволец"}:
            matches.append(
                table.c.slug.in_(
                    select(m.org_categories.c.organization).where(
                        m.org_categories.c.category == "volunteering"
                    )
                )
            )
        clauses.append(or_(*matches))
    if category:
        clauses.append(
            table.c.category == category
            if is_event
            else table.c.slug.in_(
                select(m.org_categories.c.organization).where(m.org_categories.c.category == category)
            )
        )
    if interest:
        relation, key = (m.event_interests, "event") if is_event else (m.org_interests, "organization")
        clauses.append(table.c.slug.in_(select(relation.c[key]).where(relation.c.interest == interest)))
    if format:
        clauses.append(table.c.format == format)
    if is_event:
        if scope in {"upcoming", "week"}:
            clauses.extend(upcoming(table))
            if scope == "week":
                local = now().astimezone(ZoneInfo("Europe/Moscow"))
                monday = local.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(
                    days=7 - local.weekday()
                )
                clauses.append(table.c.starts_at < monday)
        elif scope == "past":
            clauses.extend(
                (table.c.state == "scheduled", func.coalesce(table.c.ends_at, table.c.starts_at) < now())
            )
        elif scope == "changes":
            clauses.append(table.c.state.in_(("cancelled", "postponed")))
        if status:
            clauses.append(table.c.registration == status)
        if campus:
            location = func.lower(table.c.location.collate("campus_ru"))
            patterns = {"mytishchi": "%мытищ%", "kaluga": "%калуг%", "moscow": "%москва%"}
            if campus == "moscow":
                clauses.append(or_(location.like(patterns[campus]), location.like("спорткомплекс мгту%")))
            else:
                clauses.append(location.like(patterns[campus]))
    else:
        if recruitment:
            clauses.append(table.c.recruitment == recruitment)
        if first_visit:
            clauses.append(table.c.first_visit.is_(True))
    sort_column = {"name": func.lower(table.c.name).collate("campus_ru"), "new": table.c.created_at.desc()}
    if is_event:
        sort_column.update(date=table.c.starts_at, date_desc=table.c.starts_at.desc())
    query = (
        select(table).where(*clauses).order_by(sort_column[sort], table.c.slug).limit(limit).offset(offset)
    )
    total = db.scalar(select(func.count()).select_from(table).where(*clauses))
    serialize = event if is_event else organization
    return {"items": [serialize(db, row) for row in db.execute(query).mappings()], "total": total}
