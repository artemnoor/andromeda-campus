import json
from collections import defaultdict
from uuid import uuid4

from sqlalchemy import select

from campus.db import catalog
from campus.db import models as m
from campus.domain import score


def activity(db, kind):
    db.execute(m.analytics.insert().values(kind=kind))


def recommend(db, responses, *, include_demo=True):
    options = defaultdict(dict)
    for option in db.execute(select(m.options)).mappings():
        options[option["dimension"]][option["slug"]] = option["label"]
    if not responses or any(
        set(values) - options[dimension].keys() for dimension, values in responses.items()
    ):
        raise ValueError("Выберите хотя бы один известный вариант")
    profiles = defaultdict(lambda: defaultdict(set))
    for row in db.execute(select(m.profile)).mappings():
        profiles[row["organization"]][row["dimension"]].add(row["option"])
    for row in db.execute(select(m.org_interests)).mappings():
        profiles[row["organization"]]["interests"].add(row["interest"])
    ranked = []
    organizations = select(m.organizations).where(m.organizations.c.publication == "published")
    if not include_demo:
        organizations = organizations.where(m.organizations.c.demo.is_(False))
    for org in db.execute(organizations).mappings():
        profile = profiles[org["slug"]]
        if org["format"]:
            profile["format"].add(org["format"])
        points, reasons = score(responses, profile, options)
        if points:
            ranked.append((points, org["slug"], reasons))
    ranked.sort(key=lambda row: (-row[0], row[1]))
    session_id = uuid4()
    db.execute(m.sessions.insert().values(id=session_id))
    db.execute(
        m.answers.insert(),
        [
            {"session_id": session_id, "dimension": dimension, "option": value}
            for dimension, values in responses.items()
            for value in set(values)
        ],
    )
    for position, (points, slug, reasons) in enumerate(ranked[:12], 1):
        db.execute(
            m.results.insert().values(
                session_id=session_id,
                organization=slug,
                score=points,
                position=position,
                reasons=json.dumps(reasons, ensure_ascii=False),
            )
        )
    activity(db, "recommendation_complete")
    return recommendation(db, session_id, include_demo=include_demo)


def recommendation(db, session_id, *, include_demo=True):
    if not db.scalar(select(m.sessions.c.id).where(m.sessions.c.id == session_id)):
        return None
    responses = defaultdict(list)
    for row in db.execute(
        select(m.answers)
        .where(m.answers.c.session_id == session_id)
        .order_by(m.answers.c.dimension, m.answers.c.option)
    ).mappings():
        responses[row["dimension"]].append(row["option"])
    matches = []
    for row in db.execute(
        select(m.results).where(m.results.c.session_id == session_id).order_by(m.results.c.position)
    ).mappings():
        org = catalog.public_row(db, m.organizations, row["organization"])
        if org and (include_demo or not org["demo"]):
            matches.append(
                {
                    "organization": catalog.organization(db, org),
                    "score": row["score"],
                    "reasons": json.loads(row["reasons"]),
                }
            )
    organization_slugs = [match["organization"]["slug"] for match in matches]
    related_events = (
        select(m.events)
        .where(
            m.events.c.publication == "published",
            *catalog.upcoming(m.events),
            m.events.c.slug.in_(
                select(m.organizers.c.event).where(m.organizers.c.organization.in_(organization_slugs))
            ),
        )
        .order_by(m.events.c.starts_at, m.events.c.slug)
        .limit(6)
    )
    if not include_demo:
        related_events = related_events.where(m.events.c.demo.is_(False))
    events = [catalog.event(db, row) for row in db.execute(related_events).mappings()]
    return {"id": session_id, "answers": responses, "matches": matches, "upcoming_events": events}
