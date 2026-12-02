from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Column,
    Computed,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    LargeBinary,
    MetaData,
    String,
    Table,
    Text,
    Uuid,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import TSVECTOR

metadata = MetaData()


def clock():
    return Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now())


def slug_column():
    return Column("slug", String(100), primary_key=True)


def reference(name, table, primary=False, nullable=False):
    return Column(name, String(100), ForeignKey(f"{table}.slug"), primary_key=primary, nullable=nullable)


def taxonomy(name):
    return Table(name, metadata, slug_column(), Column("name", String(120), nullable=False, unique=True))


def association(name, left, right, left_key, right_key):
    table = Table(name, metadata, reference(left_key, left, True), reference(right_key, right, True))
    Index(f"ix_{name}_reverse", table.c[right_key], table.c[left_key])
    return table


categories = taxonomy("categories")
interests = taxonomy("interests")
sources = Table(
    "sources",
    metadata,
    slug_column(),
    Column("name", String(160), nullable=False),
    Column("url", String(2048), unique=True),
    Column("kind", String(20), nullable=False),
    CheckConstraint("kind IN ('official','demo')", name="source_kind"),
    CheckConstraint("kind = 'demo' OR url IS NOT NULL", name="official_source_url"),
    clock(),
)


def listing_columns():
    return (
        slug_column(),
        Column("name", String(180), nullable=False),
        Column("summary", Text, nullable=False),
        Column("description", Text),
        Column("location", Text),
        Column("format", String(20)),
        Column("keywords", Text),
        Column("publication", String(20), nullable=False, server_default="draft"),
        Column("demo", Boolean, nullable=False, server_default=text("false")),
        clock(),
    )


def listing_checks():
    return (
        CheckConstraint("format IN ('onsite','online','hybrid')"),
        CheckConstraint("publication IN ('draft','published','archived')"),
    )


organizations = Table(
    "organizations",
    metadata,
    *listing_columns(),
    *listing_checks(),
    Column("image_url", String(2048)),
    Column("audience", Text),
    Column("activities", Text),
    Column("skills", Text),
    Column("join_conditions", Text),
    Column("first_visit", Boolean, nullable=False, server_default="false"),
    Column("recruitment", String(20), nullable=False, server_default="unknown"),
    CheckConstraint("recruitment IN ('open','closed','planned','unknown')"),
)
events = Table(
    "events",
    metadata,
    *listing_columns(),
    *listing_checks(),
    Column("starts_at", DateTime(timezone=True), nullable=False),
    Column("ends_at", DateTime(timezone=True)),
    CheckConstraint("ends_at IS NULL OR ends_at >= starts_at", name="event_interval"),
    Column("state", String(20), nullable=False, server_default="scheduled"),
    CheckConstraint("state IN ('scheduled','cancelled','postponed')", name="event_state"),
    Column("registration", String(20), nullable=False, server_default="unknown"),
    CheckConstraint("registration IN ('open','closed','planned','unknown','not_required')"),
    Column("conditions", Text),
    Column("registration_url", String(2048)),
    reference("category", "categories"),
)
org_categories = association(
    "organization_categories", "organizations", "categories", "organization", "category"
)
org_interests = association(
    "organization_interests", "organizations", "interests", "organization", "interest"
)
event_interests = association("event_interests", "events", "interests", "event", "interest")
organizers = association("event_organizers", "events", "organizations", "event", "organization")
org_sources = association("organization_sources", "organizations", "sources", "organization", "source")
event_sources = association("event_sources", "events", "sources", "event", "source")
org_links = Table(
    "organization_links",
    metadata,
    reference("organization", "organizations", True),
    Column("url", String(2048), primary_key=True),
    Column("label", String(160), nullable=False),
    Column("kind", String(20), nullable=False),
    CheckConstraint("kind IN ('website','social','contact','join')"),
)
verifications = Table(
    "verifications",
    metadata,
    Column("id", BigInteger, primary_key=True),
    reference("organization", "organizations", nullable=True),
    reference("event", "events", nullable=True),
    reference("source", "sources"),
    Column("received_at", DateTime(timezone=True), nullable=False),
    Column("verified_at", DateTime(timezone=True), nullable=False),
    CheckConstraint("num_nonnulls(organization, event) = 1", name="verification_target"),
    CheckConstraint("verified_at >= received_at", name="verification_timeline"),
)
options = Table(
    "recommendation_options",
    metadata,
    Column("dimension", String(20), primary_key=True),
    slug_column(),
    Column("label", String(180), nullable=False),
)
profile = Table(
    "organization_profile",
    metadata,
    reference("organization", "organizations", True),
    Column("dimension", String(20), primary_key=True),
    Column("option", String(100), primary_key=True),
)
sessions = Table("recommendation_sessions", metadata, Column("id", Uuid, primary_key=True), clock())
answers = Table(
    "recommendation_answers",
    metadata,
    Column("session_id", Uuid, ForeignKey("recommendation_sessions.id"), primary_key=True),
    Column("dimension", String(20), primary_key=True),
    Column("option", String(100), primary_key=True),
)
results = Table(
    "recommendation_results",
    metadata,
    Column("session_id", Uuid, ForeignKey("recommendation_sessions.id"), primary_key=True),
    reference("organization", "organizations", True),
    Column("score", Integer, nullable=False),
    Column("position", Integer, nullable=False),
    Column("reasons", Text, nullable=False),
    CheckConstraint("score > 0 AND position > 0"),
)
feedback = Table(
    "feedback_reports",
    metadata,
    Column("id", BigInteger, primary_key=True),
    Column("kind", String(25), nullable=False),
    Column("message", Text, nullable=False),
    reference("organization", "organizations", nullable=True),
    reference("event", "events", nullable=True),
    Column("source_url", String(2048)),
    CheckConstraint("num_nonnulls(organization, event) <= 1"),
    clock(),
)
decisions = Table(
    "moderation_decisions",
    metadata,
    Column("report_id", BigInteger, ForeignKey("feedback_reports.id"), primary_key=True),
    Column("decision", String(10), nullable=False),
    CheckConstraint("decision IN ('accepted','rejected')"),
    Column("note", Text, nullable=False),
    clock(),
)
analytics = Table(
    "analytics_events",
    metadata,
    Column("id", BigInteger, primary_key=True),
    Column("kind", String(40), nullable=False),
    clock(),
)
rate_limits = Table(
    "rate_limits",
    metadata,
    Column("bucket_start", BigInteger, primary_key=True),
    Column("key", String(64), primary_key=True),
    Column("hits", Integer, nullable=False),
)
Index(
    "ix_organizations_discovery",
    organizations.c.publication,
    organizations.c.format,
    organizations.c.recruitment,
)
Index("ix_events_discovery", events.c.publication, events.c.state, events.c.starts_at)
Index("ix_analytics_period", analytics.c.created_at, analytics.c.kind)
Index("ix_verifications_organization", verifications.c.organization, verifications.c.verified_at)
Index("ix_verifications_event", verifications.c.event, verifications.c.verified_at)

for table in (profile, answers):
    table.append_constraint(
        ForeignKeyConstraint(
            [table.c.dimension, table.c.option],
            ["recommendation_options.dimension", "recommendation_options.slug"],
        )
    )
for table in (organizations, events):
    table.append_column(
        Column(
            "document",
            TSVECTOR,
            Computed(
                "to_tsvector('russian'::regconfig, name || ' ' || summary || ' ' || "
                "coalesce(description, '') || ' ' || coalesce(keywords, ''))",
                persisted=True,
            ),
        )
    )
    Index(f"ix_{table.name}_search", table.c.document, postgresql_using="gin")


staff_accounts = Table(
    "staff_accounts",
    metadata,
    Column("username", String(64), primary_key=True),
    Column("password_hash", String(255), nullable=False),
    Column("role", String(16), nullable=False),
    Column("active", Boolean, nullable=False),
    Column("version", String(40), nullable=False),
    CheckConstraint("role IN ('admin','editor','moderator')", name="staff_role"),
)

club_covers = Table(
    "club_covers",
    metadata,
    Column(
        "organization", String(100), ForeignKey("organizations.slug", ondelete="CASCADE"), primary_key=True
    ),
    Column("content", LargeBinary, nullable=False),
)

club_logos = Table(
    "club_logos",
    metadata,
    Column(
        "organization", String(100), ForeignKey("organizations.slug", ondelete="CASCADE"), primary_key=True
    ),
    # Keep an explicit removal so the initial data loader does not restore the logo.
    Column("content", LargeBinary),
)
