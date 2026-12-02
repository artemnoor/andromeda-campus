import ipaddress
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AfterValidator, AwareDatetime, BaseModel, ConfigDict, Field, HttpUrl, StringConstraints

Slug = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", max_length=100)]
Format = Literal["onsite", "online", "hybrid"]
Recruitment = Literal["open", "closed", "planned", "unknown"]
Dimension = Literal["interests", "skills", "growth", "goals", "format", "time", "learning"]
Action = Literal[
    "organization_view",
    "event_view",
    "search",
    "filter",
    "recommendation_start",
    "recommendation_complete",
    "organizer_click",
    "registration_click",
    "feedback_submit",
]


def public_url(url: HttpUrl) -> HttpUrl:
    host = (url.host or "").strip("[]").rstrip(".")
    if (
        url.username
        or url.password
        or "." not in host
        or host.endswith((".local", ".localhost", ".internal"))
    ):
        raise ValueError("Укажите общедоступный HTTP(S)-адрес без логина и пароля")
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        return url
    if not address.is_global:
        raise ValueError("Укажите общедоступный HTTP(S)-адрес")
    return url


PublicUrl = Annotated[HttpUrl, AfterValidator(public_url)]
CoverPath = Annotated[str, StringConstraints(pattern=r"^/api/v1/club-covers/[a-z0-9]+(?:-[a-z0-9]+)*$")]
LogoPath = Annotated[str, StringConstraints(pattern=r"^/api/v1/club-logos/[a-z0-9]+(?:-[a-z0-9]+)*$")]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Error(BaseModel):
    error: str
    message: str


class Taxon(BaseModel):
    slug: Slug
    name: str


class Link(BaseModel):
    label: str
    url: PublicUrl
    kind: str


class Source(BaseModel):
    name: str
    url: PublicUrl | None
    kind: str
    received_at: datetime | None
    verified_at: datetime | None


class Organization(BaseModel):
    image_url: PublicUrl | CoverPath | None = None
    logo_url: LogoPath | None = None
    slug: Slug
    name: str
    summary: str
    format: Format | None
    recruitment: Recruitment
    first_visit: bool = False
    categories: list[Taxon]
    demo: bool


class Organizer(BaseModel):
    slug: Slug
    name: str
    has_profile: bool = True


class Event(BaseModel):
    slug: Slug
    name: str
    summary: str
    starts_at: datetime
    ends_at: datetime | None
    location: str | None
    format: Format | None
    category: Slug
    state: Literal["scheduled", "cancelled", "postponed"]
    registration: Literal["open", "closed", "planned", "unknown", "not_required"]
    organizers: list[Organizer]
    demo: bool


class OrganizationDetail(Organization):
    description: str | None
    location: str | None
    audience: str | None
    activities: str | None
    skills: str | None
    join_conditions: str | None
    interests: list[Taxon]
    links: list[Link]
    sources: list[Source]
    verified_at: datetime | None
    upcoming: list[Event]
    similar: list[Organization]


class EventDetail(Event):
    description: str | None
    conditions: str | None
    registration_url: PublicUrl | None
    sources: list[Source]
    verified_at: datetime | None


class Organizations(BaseModel):
    items: list[Organization]
    total: int


class Events(BaseModel):
    items: list[Event]
    total: int


class Search(BaseModel):
    organizations: Organizations
    events: Events


class Taxonomies(BaseModel):
    categories: list[Taxon]
    interests: list[Taxon]


class Option(BaseModel):
    dimension: Dimension
    slug: Slug
    label: str


class Answers(Input):
    answers: dict[Dimension, Annotated[list[Slug], Field(min_length=1, max_length=12)]]


class Match(BaseModel):
    organization: Organization
    score: int
    reasons: list[str]


class Recommendation(BaseModel):
    id: UUID
    answers: dict[Dimension, list[Slug]]
    matches: list[Match]
    upcoming_events: list[Event]


class Report(Input):
    kind: Literal["error", "organization", "event", "outdated", "broken_link"]
    message: str = Field(min_length=10, max_length=2000)
    organization: Slug | None = None
    event: Slug | None = None
    source_url: PublicUrl | None = None


class Receipt(BaseModel):
    id: int


class Decision(Input):
    decision: Literal["accepted", "rejected"]
    note: str = Field(min_length=3, max_length=1000)


class ReportView(Report):
    id: int
    created_at: datetime
    decision: str | None
    note: str | None


class Activity(Input):
    kind: Literal[
        "organization_view",
        "event_view",
        "search",
        "filter",
        "recommendation_start",
        "organizer_click",
        "registration_click",
    ]


class Statistics(BaseModel):
    start: AwareDatetime
    end: AwareDatetime
    counts: dict[Action, int]
