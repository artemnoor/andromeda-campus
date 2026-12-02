"""Trusted operator workflow for source-backed catalog records."""

import argparse
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal

from pydantic import AwareDatetime, Field, model_validator
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from campus import contracts as c
from campus.db import models as m
from campus.db.session import engine


class Candidate(c.Input):
    kind: Literal["organization", "event"]
    slug: c.Slug
    name: str = Field(min_length=1, max_length=180)
    summary: str = Field(min_length=1, max_length=1000)
    description: str | None = Field(default=None, max_length=10000)
    location: str | None = Field(default=None, max_length=500)
    format: c.Format | None = None
    keywords: str | None = Field(default=None, max_length=1000)
    categories: list[c.Slug] = Field(min_length=1)
    interests: list[c.Slug] = Field(default_factory=list)
    source_slug: c.Slug
    source_name: str = Field(min_length=1, max_length=160)
    source_url: c.PublicUrl
    received_at: AwareDatetime
    organizers: list[c.Slug] = Field(default_factory=list)
    starts_at: AwareDatetime | None = None
    ends_at: AwareDatetime | None = None
    state: Literal["scheduled", "cancelled", "postponed"] = "scheduled"
    registration: Literal["open", "closed", "planned", "unknown", "not_required"] = "unknown"
    registration_url: c.PublicUrl | None = None
    conditions: str | None = Field(default=None, max_length=5000)
    recruitment: c.Recruitment = "unknown"
    image_url: c.PublicUrl | None = None
    audience: str | None = Field(default=None, max_length=500)
    activities: str | None = Field(default=None, max_length=5000)
    skills: str | None = Field(default=None, max_length=5000)
    join_conditions: str | None = Field(default=None, max_length=5000)
    first_visit: bool | None = None
    links: list[c.Link] = Field(default_factory=list)

    @model_validator(mode="after")
    def check_fields(self):
        if self.received_at > datetime.now(UTC):
            raise ValueError("Source receipt cannot be in the future")
        if self.kind == "event":
            if self.starts_at is None or len(self.categories) != 1 or not self.organizers:
                raise ValueError("Event requires start time, one category and an organizer")
            if self.ends_at is not None and self.ends_at < self.starts_at:
                raise ValueError("End precedes start")
        if any(link.kind not in ("website", "social", "contact", "join") for link in self.links):
            raise ValueError("Unknown organization link kind")
        return self


def ingest(db, candidate: Candidate, report_id: int | None):
    values = candidate.model_dump(mode="python")
    if (
        report_id is not None
        and db.scalar(
            select(m.decisions.c.decision).where(m.decisions.c.report_id == report_id),
        )
        != "accepted"
    ):
        raise ValueError("Report must be accepted before importing its reviewed data")

    kind = candidate.kind
    table = m.organizations if kind == "organization" else m.events
    common = ("slug", "name", "summary", "description", "location", "format", "keywords")
    details = (
        ("recruitment", "image_url", "audience", "activities", "skills", "join_conditions")
        if kind == "organization"
        else ("starts_at", "ends_at", "state", "registration", "registration_url", "conditions")
    )
    row = {key: values[key] for key in common + details}
    if kind == "organization" and candidate.first_visit is not None:
        row["first_visit"] = candidate.first_visit
    for key in ("image_url", "registration_url"):
        if row.get(key):
            row[key] = str(row[key])
    if kind == "event":
        row["category"] = candidate.categories[0]

    source = {
        "slug": candidate.source_slug,
        "name": candidate.source_name,
        "url": str(candidate.source_url),
        "kind": "official",
    }
    source_insert = insert(m.sources).values(**source).on_conflict_do_nothing(index_elements=["slug"])
    db.execute(source_insert)
    if db.scalar(select(m.sources.c.url).where(m.sources.c.slug == candidate.source_slug)) != source["url"]:
        raise ValueError("Source slug refers to another URL")
    statement = insert(table).values(**row, publication="published")
    changes = {key: val for key, val in row.items() if key != "slug"}
    applied = db.scalar(
        statement.on_conflict_do_update(
            index_elements=[table.c.slug],
            set_={**changes, "publication": "published"},
            where=~table.c.demo,
        ).returning(table.c.slug)
    )
    if not applied:
        raise ValueError("Cannot replace a demonstration record with an official record")

    def replace(relation, items):
        db.execute(relation.delete().where(relation.c[kind] == candidate.slug))
        if items:
            db.execute(relation.insert(), [{kind: candidate.slug, **item} for item in items])

    if kind == "organization":
        replace(m.org_categories, [{"category": key} for key in sorted(set(candidate.categories))])
        replace(m.org_interests, [{"interest": key} for key in sorted(set(candidate.interests))])
        replace(
            m.org_links,
            [{"url": str(link.url), "label": link.label, "kind": link.kind} for link in candidate.links],
        )
    else:
        organizers = set(candidate.organizers)
        published = db.execute(
            select(m.organizations.c.slug).where(
                m.organizations.c.slug.in_(organizers),
                m.organizations.c.publication == "published",
                ~m.organizations.c.demo,
            )
        ).scalars()
        if set(published) != organizers:
            raise ValueError("Every organizer must be a published sourced organization")
        replace(m.organizers, [{"organization": slug} for slug in sorted(organizers)])
        replace(m.event_interests, [{"interest": key} for key in sorted(set(candidate.interests))])
    relation = m.org_sources if kind == "organization" else m.event_sources
    db.execute(
        insert(relation)
        .values({kind: candidate.slug, "source": candidate.source_slug})
        .on_conflict_do_nothing()
    )
    db.execute(
        m.verifications.insert().values(
            {
                kind: candidate.slug,
                "source": candidate.source_slug,
                "received_at": candidate.received_at,
                "verified_at": datetime.now(UTC),
            }
        )
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    for action in ("validate", "publish"):
        command = sub.add_parser(action)
        command.add_argument("file", type=Path)
        if action == "publish":
            command.add_argument("--verified", action="store_true", required=True)
            command.add_argument("--report-id", type=int)
    archive = sub.add_parser("archive")
    archive.add_argument("kind", choices=("organization", "event"))
    archive.add_argument("slug")
    args = parser.parse_args()
    if args.action == "archive":
        table = m.organizations if args.kind == "organization" else m.events
        with engine.begin() as db:
            changed = db.execute(
                table.update().where(table.c.slug == args.slug).values(publication="archived")
            ).rowcount
            if not changed:
                parser.error("Record not found")
    else:
        candidate = Candidate.model_validate_json(args.file.read_text(encoding="utf-8"))
        if args.action == "publish":
            with engine.begin() as db:
                ingest(db, candidate, args.report_id)
        print(f"{args.action}: {candidate.kind}/{candidate.slug}")


if __name__ == "__main__":
    main()
