"""Idempotent local fixture plus a small catalog of source-backed organizations."""

from datetime import UTC, datetime, timedelta

from sqlalchemy.dialects.postgresql import insert

from campus.catalog_expansion import expand, seed_club_logos
from campus.db import models as m
from campus.db.session import engine

CATEGORIES = {
    "it": "IT и программирование",
    "engineering": "Инженерия",
    "robotics": "Робототехника",
    "research": "Наука и исследования",
    "business": "Предпринимательство",
    "governance": "Студенческое самоуправление",
    "volunteering": "Волонтёрство",
    "arts": "Творчество",
    "sports": "Спорт",
    "media": "Медиа",
    "international": "Международная деятельность",
}
INTERESTS = {
    "coding": "Программирование",
    "design": "Проектирование",
    "robots": "Роботы",
    "science": "Научные эксперименты",
    "startups": "Стартапы",
    "community": "Студенческое сообщество",
    "help": "Помощь людям",
    "film": "Кино",
    "football": "Футбол",
    "stories": "Работа с медиа",
    "languages": "Языки и культуры",
}
OPTIONS = {
    "interests": INTERESTS,
    "skills": {
        "coding": "Умею программировать",
        "design": "Умею проектировать",
        "organizing": "Умею организовывать людей",
        "writing": "Умею писать и редактировать",
        "beginner": "Начинаю с нуля",
    },
    "growth": {
        "practice": "Хочу развить практические навыки",
        "leadership": "Хочу научиться вести команду",
        "creative": "Хочу развивать творческие навыки",
    },
    "goals": {
        "team": "Хочу найти команду",
        "portfolio": "Хочу собрать портфолио",
        "help": "Хочу помогать людям",
    },
    "format": {"onsite": "Очно", "online": "Онлайн", "hybrid": "Смешанный формат"},
    "time": {
        "light": "До 2 часов в неделю",
        "medium": "От 2 до 5 часов в неделю",
        "intensive": "Больше 5 часов в неделю",
    },
    "learning": {"ready": "Готов пробовать новое", "familiar": "Хочу применять знакомые навыки"},
}
OFFICIAL = "https://mf.bmstu.ru/sveden/files/eid/Otchet_o_rezulytatax_samoobsledovaniya_MGTU_im._N.E._Baumana_za_2025_g.pdf#page=116"
REAL = [
    (
        "bauman-business-club",
        "Bauman Business Club",
        "Объединение по предпринимательству.",
        "business",
        "startups",
    ),
    (
        "football-league",
        "Бауманская футбольная лига",
        "Футбольное объединение университета.",
        "sports",
        "football",
    ),
    ("volunteer-center", "Команда Университета", "Волонтёрский центр.", "volunteering", "help"),
    ("media-bmstu", "Media BMSTU", "Студенческое СМИ университета.", "media", "stories"),
]
DEMO = [
    (
        "demo-code",
        "Клуб разработки",
        "Командные проекты на Python и JavaScript.",
        "it",
        "coding",
        "hybrid",
        "open",
        "coding",
        "practice",
        "portfolio",
        "medium",
        "ready",
    ),
    (
        "demo-robotics",
        "Мастерская робототехники",
        "Прототипирование, электроника и сборка роботов.",
        "robotics",
        "robots",
        "onsite",
        "open",
        "design",
        "practice",
        "team",
        "medium",
        "ready",
    ),
    (
        "demo-engineering",
        "Инженерная мастерская",
        "Проектирование и испытание макетов.",
        "engineering",
        "design",
        "onsite",
        "planned",
        "design",
        "practice",
        "portfolio",
        "intensive",
        "familiar",
    ),
    (
        "demo-science",
        "Исследовательская группа",
        "Разбор статей и учебные эксперименты.",
        "research",
        "science",
        "hybrid",
        "closed",
        "beginner",
        "practice",
        "team",
        "medium",
        "ready",
    ),
    (
        "demo-art",
        "Студия короткого метра",
        "Сценарии, съёмка и монтаж студенческих фильмов.",
        "arts",
        "film",
        "onsite",
        "open",
        "writing",
        "creative",
        "portfolio",
        "light",
        "ready",
    ),
    (
        "demo-languages",
        "Разговорный клуб",
        "Практика языков и знакомство с разными культурами.",
        "international",
        "languages",
        "online",
        "open",
        "beginner",
        "creative",
        "team",
        "light",
        "ready",
    ),
]


def put(db, table, **values):
    return (
        db.scalar(
            insert(table).values(**values).on_conflict_do_nothing().returning(next(iter(table.primary_key)))
        )
        is not None
    )


def seed():
    with engine.begin() as db:
        expand(db, put, CATEGORIES, INTERESTS)
        for table, terms in ((m.categories, CATEGORIES), (m.interests, INTERESTS)):
            for slug, name in terms.items():
                put(db, table, slug=slug, name=name)
        for dimension, options in OPTIONS.items():
            for slug, label in options.items():
                put(db, m.options, dimension=dimension, slug=slug, label=label)
        put(
            db,
            m.sources,
            slug="bmstu-report-2025",
            name="Отчёт о самообследовании МГТУ за 2025 год",
            url=OFFICIAL,
            kind="official",
        )
        put(db, m.sources, slug="campus-demo", name="Демонстрационный набор Andromeda Campus", kind="demo")
        checked = datetime(2026, 11, 30, 23, 21, tzinfo=UTC)
        for slug, name, summary, category, interest in REAL:
            put(db, m.organizations, slug=slug, name=name, summary=summary, publication="published")
            put(db, m.org_categories, organization=slug, category=category)
            put(db, m.org_interests, organization=slug, interest=interest)
            if put(db, m.org_sources, organization=slug, source="bmstu-report-2025"):
                put(
                    db,
                    m.verifications,
                    organization=slug,
                    source="bmstu-report-2025",
                    received_at=checked,
                    verified_at=checked,
                )

        for slug, name, summary, category, interest, format, recruitment, *traits in DEMO:
            put(
                db,
                m.organizations,
                slug=slug,
                name=name,
                summary=summary,
                description=summary,
                format=format,
                recruitment=recruitment,
                publication="published",
                demo=True,
                join_conditions="Пример условий: рассказать, чем хотите заниматься в команде.",
                audience="Студенты",
                location="Учебная площадка (пример)" if format == "onsite" else None,
            )
            put(db, m.org_categories, organization=slug, category=category)
            put(db, m.org_interests, organization=slug, interest=interest)
            put(db, m.org_sources, organization=slug, source="campus-demo")
            for dimension, option in zip(("skills", "growth", "goals", "time", "learning"), traits):
                put(db, m.profile, organization=slug, dimension=dimension, option=option)
        put(db, m.org_categories, organization="demo-robotics", category="engineering")
        anchor = datetime.now(UTC).replace(hour=15, minute=0, second=0, microsecond=0)
        for slug, name, owner, category, interest, days, state in (
            ("demo-code-meetup", "Встреча клуба разработки", "demo-code", "it", "coding", 3, "scheduled"),
            (
                "demo-robotics-lab",
                "Знакомство с робототехникой",
                "demo-robotics",
                "robotics",
                "robots",
                6,
                "scheduled",
            ),
            (
                "demo-film-review",
                "Разбор короткометражного фильма",
                "demo-art",
                "arts",
                "film",
                9,
                "scheduled",
            ),
            ("demo-past", "Прошлая встреча клуба разработки", "demo-code", "it", "coding", -4, "scheduled"),
            ("demo-cancelled", "Отменённая встреча", "demo-robotics", "robotics", "robots", 4, "cancelled"),
            (
                "demo-postponed",
                "Перенесённая встреча",
                "demo-languages",
                "international",
                "languages",
                5,
                "postponed",
            ),
        ):
            starts_at = anchor + timedelta(days=days)
            put(
                db,
                m.events,
                slug=slug,
                name=name,
                summary="Пример карточки мероприятия.",
                category=category,
                starts_at=starts_at,
                ends_at=starts_at + timedelta(hours=2),
                state=state,
                publication="published",
                demo=True,
                format="hybrid",
                registration="not_required",
                conditions="Учебный пример. Фактическое мероприятие не запланировано.",
            )
            put(db, m.organizers, event=slug, organization=owner)
            put(db, m.event_interests, event=slug, interest=interest)
            put(db, m.event_sources, event=slug, source="campus-demo")

        seed_club_logos(db, put)


if __name__ == "__main__":
    seed()
