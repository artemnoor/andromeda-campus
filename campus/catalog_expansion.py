"""Source-backed additions to the Campus catalog, checked on 2 December 2026."""

from datetime import datetime
from pathlib import Path

from sqlalchemy import func, select

from campus.db import models as m

REPORT = (
    "https://mf.bmstu.ru/sveden/files/eid/"
    "Otchet_o_rezulytatax_samoobsledovaniya_MGTU_im._N.E._Baumana_za_2025_g.pdf"
)
SOURCES = {
    "traektoria-bmstu": ("Сайт экскурсионного отряда «Траектория»", "https://traektoria.bmstu.ru/"),
    "bauman-student-football": (
        "Кафедра ФВ о студенческой сборной",
        "https://max.ru/id7701002520_gos27/AZ-8tf2iP40",
    ),
    "bmstu-student-science": (
        "МГТУ о студенческом научном обществе",
        "https://bmstu.ru/news/studencheskoe-nauchnoe-obshestvo-baumanki-prostranstvo-dlya-novykh-idei",
    ),
    "its-gamedev": ("Страница геймджема ITS BMSTU GameDev Club", "https://itch.io/jam/its-gamejam"),
    "its-bmstu": ("ITS BMSTU", "https://its-bmstu.ru/"),
    "bauman-tourism-club": ("Турклуб МГТУ", "https://tkmgtu.ru/"),
    "bauman-climbing-club": (
        "Клуб альпинизма и скалолазания МГТУ",
        "https://newstudentregistration.alpfederation.ru/club/324/events/",
    ),
    "kaluga-student-club": (
        "Студенческий клуб Калужского филиала",
        "https://kf.bmstu.ru/units/otdel-socialnogo-razvitiya/studencheskiy-klub",
    ),
    "estiem-moscow": ("ESTIEM LG Moscow", "https://t.me/s/forensics_bmstu?after=1853"),
    "legion-dance-family": ("LEGION Dance Family", "https://t.me/s/bmstu1830?before=5346"),
    "mytishchi-vmeste": ("Волонтёрский центр «Вместе»", "https://mf.bmstu.ru/sveden/objects/"),
    "podarim-radost": ("«Подарим радость»", "https://podarim-radost.mf.bmstu.ru/reports/"),
    "mytishchi-phoenix": ("PHOENIX Dance Family", "https://mf.bmstu.ru/news/2023/271/"),
    "mytishchi-radio": ("Радио «ЛесТех»", "https://mf.bmstu.ru/info/student/"),
    "bmstu-culture-2025": ("Дворец культуры в отчёте МГТУ за 2025 год", REPORT + "#page=107"),
    "bmstu-report-2025": ("Студенческие объединения в отчёте МГТУ за 2025 год", REPORT + "#page=116"),
    "bmstu-sports-2025": ("Студенческий спорт в отчёте МГТУ за 2025 год", REPORT + "#page=121"),
    "bmstu-engineering-2025": ("Студенческие КБ в отчёте МГТУ за 2025 год", REPORT + "#page=123"),
    "bmstu-stud-clubs-2025": (
        "Подборка объединений от Студенческого совета",
        "https://t.me/studsovet_bmstu/3162",
    ),
    "bmstu-studfest-2024": (
        "Приёмная комиссия о студенческой жизни",
        "https://t.me/s/ab_bmstu1830?before=316",
    ),
    "bmstu-kaluga-sports": (
        "Спортивный клуб Калужского филиала",
        "https://kf.bmstu.ru/units/otdel-socialnogo-razvitiya/sportivnyy-klub",
    ),
    "bmstu-bauman-kan": ("Страница клуба Bauman Kan", "https://sport.bmstu.ru/baumankan"),
}
TOPICS = {
    "space": "Космос",
    "cars": "Автоспорт",
    "electronics": "Электроника",
    "security": "Кибербезопасность",
    "ecology": "Экология",
    "career": "Карьера",
    "public-speaking": "Публичные выступления",
    "literature": "Литература",
    "humor": "Юмор",
    "quizzes": "Квизы",
    "music": "Музыка",
    "theatre": "Театр",
    "dance": "Танцы",
    "sports": "Спорт",
    "volleyball": "Волейбол",
    "esports": "Киберспорт",
    "history": "История",
}

# slug | title | categories | interests | summary
CLUB_GROUPS = {
    "traektoria-bmstu": """
traektoria-bmstu|Экскурсионный отряд «Траектория»|volunteering|history public-speaking|Студенты проводят экскурсии по Бауманке и обучают новых экскурсоводов.
""",
    "bauman-student-football": """
bauman-student-football|Студенческий футбольный клуб МГТУ|sports|football|Студенческая сборная тренируется и представляет Бауманку на соревнованиях вузов.
""",
    "bmstu-student-science": """
bmstu-student-science|Студенческое научное общество Бауманки|research|science community|Объединение помогает студентам начать заниматься исследованиями и организовывать научные мероприятия.
""",
    "its-gamedev": """
its-gamedev|ITS BMSTU GameDev Club|it arts|coding design|Студенческий клуб разработчиков игр проводит геймджемы и помогает собирать проектные команды.
""",
    "its-bmstu": """
its-bmstu|ITS BMSTU|it|coding community|Сообщество студентов, которые осваивают IT и работают над собственными проектами.
""",
    "bauman-tourism-club": """
bauman-tourism-club|Турклуб МГТУ|sports|sports community|Клуб проводит походы, туристические школы и слёты.
""",
    "bauman-climbing-club": """
bauman-climbing-club|Клуб альпинизма и скалолазания МГТУ|sports|sports|Клуб для занятий альпинизмом и скалолазанием.
""",
    "kaluga-student-club": """
kaluga-student-club|Студенческий клуб Калужского филиала|arts|music dance theatre|Студенческое объединение проводит концерты, фестивали и творческие встречи.
""",
    "estiem-moscow": """
estiem-moscow|ESTIEM LG Moscow|international business|career community|Бауманская группа ассоциации студентов инженерного менеджмента.
""",
    "legion-dance-family": """
legion-dance-family|LEGION Dance Family|arts|dance|Танцевальное объединение Бауманки.
""",
    "mytishchi-vmeste": """
mytishchi-vmeste|Волонтёрский центр «Вместе»|volunteering|help community|Волонтёрский центр Мытищинского филиала.
""",
    "podarim-radost": """
podarim-radost|«Подарим радость»|volunteering|help|Студенты Мытищинского филиала оказывают шефскую помощь детям.
""",
    "mytishchi-phoenix": """
mytishchi-phoenix|PHOENIX Dance Family|arts|dance|Танцевальный коллектив Мытищинского филиала.
""",
    "mytishchi-radio": """
mytishchi-radio|Радио «ЛесТех»|media|stories|Студенческое радио Мытищинского филиала.
""",
    "bmstu-engineering-2025": """
youth-space-center|Молодёжный космический центр|engineering research|space design|Студенческие проекты по космонавтике, от разработки малых аппаратов до научных школ и конференций.
hydronautics|Гидронавтика|robotics engineering|robots coding|Команда проектирует автономные подводные аппараты и разрабатывает системы управления для них.
formula-student-bmstu|Формула Студент МГТУ|engineering sports|cars design|Студенты проектируют гоночные болиды и выступают на инженерных соревнованиях Formula Student.
youth-robotics-center|Центр молодёжной робототехники|robotics engineering|robots electronics|Студенческое КБ по мобильной робототехнике и беспилотным системам, участвует в соревнованиях и проводит свои.
youth-engineering-center|Молодёжный инженерный центр|engineering|design electronics|Проектные мастерские по 3D-моделированию, работе с оборудованием и другим прикладным навыкам.
""",
    "bmstu-culture-2025": """
misailov-ensemble|Неаполитанский ансамбль имени Мисаиловых|arts|music|Музыкальный коллектив Дворца культуры МГТУ.
gaudeamus-choir|Камерный хор «Гаудеамус»|arts|music|Камерный хоровой коллектив Дворца культуры.
golos-theatre|Театральная студия «Голос»|arts|theatre public-speaking|Студия Дворца культуры для тех, кому интересны театр и работа на сцене.
alexander-show-ballet|Студия танца «Александр Шоу-Балет»|arts|dance|Хореографический коллектив Дворца культуры.
perpetuum-mobile-choir|Хор Perpetuum Mobile|arts|music|Хоровой коллектив Бауманки на базе Дворца культуры.
art-factory-bmstu|Art Factory BMSTU|arts|music theatre|Молодёжное творческое объединение при Дворце культуры.
""",
    "bmstu-report-2025": """
green-bmstu|Green BMSTU|volunteering|ecology help|Экологическое объединение студентов Бауманки.
humor-department|Кафедра юмора|arts|humor public-speaking|Студенческое объединение для тех, кто интересуется юмором и выступлениями.
vector-history-club|Историко-патриотический клуб «Вектор»|governance|history community|Клуб по истории университета и его выпускников. Участвует в подготовке тематических экскурсий.
""",
    "bmstu-sports-2025": """
bauman-active-sports|Bauman Active Sports|sports|sports community|Студенческий спортивный клуб для тех, кто хочет участвовать в активностях вместе с другими бауманцами.
bauman-pandas|Бауманские панды|sports|sports community|Студенческий спортивный клуб МГТУ. Представляет университет на соревнованиях.
bauman-esports|Центр поддержки киберспорта|sports|esports|Университетское объединение для студентов, которым интересен соревновательный гейминг.
izmailovo-football-league|Измайловская футбольная лига|sports|football|Студенческая футбольная лига, упоминаемая в отчёте университета.
""",
    "bmstu-stud-clubs-2025": """
best-bmstu|BEST в Бауманке|international engineering|languages career|Бауманская группа международного сообщества студентов технических вузов.
bauman-negotiation-club|Бауманский клуб переговоров|business|public-speaking career|Студенческий клуб для тех, кто интересуется переговорами и аргументацией.
literary-kvartirnik|Литературный квартирник|arts|literature public-speaking|Студенческое объединение вокруг литературы и камерных встреч.
infosec-club-ra|InfoSec Club Ra|it|security coding|Студенческий клуб по информационной безопасности.
kinoshki|Бауманский киноклуб «Киношки»|arts|film|Киноклуб для студентов, которые хотят смотреть и обсуждать фильмы.
""",
    "bmstu-studfest-2024": """
kvizon-bmstu|КвизON|arts|quizzes community|Бауманское объединение любителей командных викторин.
""",
    "bmstu-kaluga-sports": """
kaluga-student-sports|Спортивный клуб Калужского филиала|sports|sports volleyball football|Объединяет спортивные секции и команды Калужского филиала Бауманки.
""",
    "bmstu-bauman-kan": """
bauman-kan|Bauman Kan|sports|sports|Клуб японских боевых искусств, в котором представлены кендо и иайдо.
""",
}

EVENT_ORGANIZERS = {
    "bmstu-university": "МГТУ им. Н. Э. Баумана",
    "bmstu-linguistics": "Факультет «Лингвистика» МГТУ",
    "bmstu-physical-education": "Кафедра физического воспитания МГТУ",
}

RETIRED_CLUBS = (
    "student-council",
    "bauman-palace-of-culture",
    "youth-science-tech-center",
    "bauman-career-center",
    "studsovet-iu",
    "studsovet-mt",
    "studsovet-fnl",
    "studsovet-rlm",
    "studsovet-ibm",
    "studsovet-yur",
    "studsovet-dorm-10",
    "studsovet-dorm-11",
    "studsovet-mytishchi",
)

EVENTS = [
    {
        "slug": "mytishchi-volleyball-2026-12",
        "name": "Соревнования по волейболу в Мытищинском филиале",
        "summary": "Студенческие соревнования по волейболу среди девушек и юношей.",
        "location": "Спорткомплекс Мытищинского филиала, зал № 104",
        "starts_at": "2026-12-02T16:30:00+03:00",
        "category": "sports",
        "interest": "volleyball",
        "organizer": "bmstu-physical-education",
        "format": "onsite",
        "url": "https://sport.bmstu.ru/fv/events/mf-sorevnovaniya-po-voleybolu-sredi-devushek-i-yunoshey",
        "conditions": "Требуется регистрация. Возьмите спортивную форму и сменную обувь. Условия допуска приведены на странице соревнований.",
    },
    {
        "slug": "bmstu-linguistics-sections-2026",
        "name": "Актуальные вопросы лингвистики: секционные заседания",
        "summary": "Доклады о преподавании языков в техническом вузе и профессиональной лингводидактике.",
        "location": "Москва, Рубцовская наб., 2/18, УЛК МГТУ",
        "starts_at": "2026-12-02T09:00:00+03:00",
        "category": "research",
        "interest": "languages",
        "organizer": "bmstu-linguistics",
        "format": "hybrid",
        "url": "https://linguistics.bmstu.ru/about/news/opublikovany-programma-i-ssylki-dlya-uchastiya-v-onlayn-rezhime",
        "conditions": "Программа и правила очного и дистанционного участия опубликованы организаторами.",
    },
    {
        "slug": "fapm-2026",
        "name": "Фундаментальные и прикладные задачи механики",
        "summary": "Научная конференция по механике, посвящённая 180-летию со дня рождения Н. Е. Жуковского.",
        "location": "Москва, Рубцовская наб., 2/18, МГТУ им. Н. Э. Баумана",
        "starts_at": "2026-12-07T09:00:00+03:00",
        "ends_at": "2026-12-11T18:00:00+03:00",
        "category": "research",
        "interest": "science",
        "organizer": "bmstu-university",
        "format": "hybrid",
        "registration": "closed",
        "url": "https://fapm.bmstu.ru/program",
        "conditions": "Первый день посвящён Молодёжной школе механики. Регистрация слушателей по анонсу завершается 30 ноября.",
    },
    {
        "slug": "bmstu-triathlon-2026-12",
        "name": "Троеборье по тестам специализации",
        "summary": "Соревнования по общей физической подготовке на базе спорткомплекса МГТУ.",
        "location": "Спорткомплекс МГТУ, легкоатлетический манеж",
        "starts_at": "2026-12-12T11:35:00+03:00",
        "category": "sports",
        "interest": "sports",
        "organizer": "bmstu-physical-education",
        "format": "onsite",
        "url": "https://sport.bmstu.ru/fv/news-fv/troebore-po-testam-spetsializatsii-121226",
        "conditions": "Нужна предварительная регистрация. Участники подтверждают заявки с 11:10 до 11:35 в манеже.",
    },
    {
        "slug": "bmstu-basketball-tryouts-2026-12",
        "name": "Последний день отбора в секцию СПО «Баскетбол»",
        "summary": "Студенты первого и второго курсов могут пройти отбор в секцию на второй семестр. В последний день просмотры начинаются в 9:50, 12:00 и 14:00.",
        "location": "Спорткомплекс МГТУ, зал № 2",
        "starts_at": "2026-12-30T09:50:00+03:00",
        "category": "sports",
        "interest": "sports",
        "organizer": "bmstu-physical-education",
        "format": "onsite",
        "url": "https://sport.bmstu.ru/fv/news-fv/prosmotr-v-spo-basketbol",
        "conditions": "Просмотры проходят со 2 по 30 декабря по понедельникам–субботам в 9:50, 12:00 и 14:00.",
    },
    {
        "slug": "bmstu-zhukov-volleyball-cup-2026",
        "name": "Кубок студенческих команд памяти Валентина Жукова",
        "summary": "Волейбольный турнир мужских и женских команд вузов. Вход для зрителей свободный.",
        "location": "Москва, Новая Дорога, 11, стр. 3, ФОК МГТУ, большой зал",
        "starts_at": "2026-12-03T10:00:00+03:00",
        "ends_at": "2026-12-06T17:00:00+03:00",
        "category": "sports",
        "interest": "volleyball",
        "organizer": "bmstu-university",
        "format": "onsite",
        "registration": "not_required",
        "url": "https://sport.bmstu.ru/fv/news-fv/kubok-studencheskih-komand-pamyati-valentina-zhukova",
        "conditions": "Матчи 3–5 декабря идут с 10:00 до 20:00. Финал 6 декабря с 10:00 до 17:00, награждение в 18:00.",
    },
    {
        "slug": "bmstu-electrical-engineering-olympiad-2026",
        "name": "Олимпиада по электротехнике",
        "summary": "Студенты второго и третьего курсов решат задачи на расчёт электрических цепей.",
        "location": "МГТУ им. Н. Э. Баумана, аудитория 327",
        "starts_at": "2026-12-18T16:00:00+03:00",
        "category": "engineering",
        "interest": "science",
        "organizer": "bmstu-university",
        "format": "onsite",
        "url": "https://fn.bmstu.ru/олимпиада-по-электротехнике/",
        "conditions": "Кафедра ФН-7 перечислила факультеты, чьи студенты могут участвовать, в объявлении об олимпиаде.",
    },
]


CLUB_GUIDES = {
    "bauman-kan": (
        "https://sport.bmstu.ru/baumankan/faq",
        "Прочитать правила первой тренировки",
        "join",
        "Тренировки бесплатные. В первый раз приходи за 15 минут до начала. Проверь расписание и зал клуба.",
    ),
    "kinoshki": (
        "https://t.me/kinoshki_bmstu",
        "Открыть канал киноклуба",
        "social",
        "Следи за анонсами киновечеров и киноигр. В канале клуба есть контакт для вопросов.",
    ),
    "green-bmstu": (
        "https://telegram.me/s/greenbmstu",
        "Посмотреть акции Green BMSTU",
        "social",
        "В канале публикуются анонсы экологических акций и условия участия в них.",
    ),
    "bauman-negotiation-club": (
        "https://t.me/detervil",
        "Написать клубу в Telegram",
        "contact",
        "За расписанием ближайших встреч и условиями участия обратись к контакту из канала клуба.",
    ),
    "bauman-business-club": (
        "https://t.me/s/bauman_business_club",
        "Открыть афишу бизнес-клуба",
        "social",
        "В канале клуба публикуются лекции, встречи и ссылки для записи.",
    ),
    "volunteer-center": (
        "https://dobro.ru/organizations/10021347/about",
        "Найти волонтёрские проекты на Добро.рф",
        "website",
        "Команда помогает на мероприятиях Бауманки и проводит собственные акции. Открой профиль центра и выбери проект.",
    ),
    "bauman-active-sports": (
        "https://t.me/bas_bmstu",
        "Открыть канал Bauman Active Sports",
        "social",
        "Следи за анонсами спортивных активностей и проверяй условия в конкретном объявлении.",
    ),
    "bauman-pandas": (
        "https://sport.bmstu.ru/bp",
        "Открыть страницу клуба и контакты",
        "website",
        "На странице спортклуба есть календарь и контакты. Уточни у клуба, как присоединиться к выбранному направлению.",
    ),
    "best-bmstu": (
        "https://bmstu-best.ru/",
        "Связаться с BEST Moscow",
        "contact",
        "У команды есть контактная форма на сайте. Через неё можно спросить о ближайших мероприятиях и наборе.",
    ),
    "football-league": (
        "https://bauman_league.join.football/page/1000505",
        "Открыть страницу футбольной лиги",
        "website",
        "На странице лиги можно посмотреть информацию о турнирах. Условия участия зависят от соревнования.",
    ),
}


def seed_club_logos(db, put):
    assets = Path(__file__).with_name("assets") / "club-logos"
    real_slugs = set(db.scalars(select(m.organizations.c.slug).where(m.organizations.c.demo.is_(False))))
    for path in sorted(assets.glob("*.webp")):
        if path.stem in real_slugs:
            put(db, m.club_logos, organization=path.stem, content=path.read_bytes())


def expand(db, put, categories, interests):
    checked = datetime.fromisoformat("2026-12-02T00:00:00+03:00")
    for slug, label in categories.items():
        put(db, m.categories, slug=slug, name=label)
    for slug, label in {**interests, **TOPICS}.items():
        put(db, m.interests, slug=slug, name=label)
        put(db, m.options, dimension="interests", slug=slug, label=label)

    def attach(relation, target, slug, source):
        put(db, relation, **{target: slug}, source=source)
        put(db, m.verifications, **{target: slug}, source=source, received_at=checked, verified_at=checked)

    for source, records in CLUB_GROUPS.items():
        label, url = SOURCES[source]
        put(db, m.sources, slug=source, name=label, url=url, kind="official")
        for line in records.strip().splitlines():
            slug, name, tags, topics, summary = line.split("|")
            if not put(db, m.organizations, slug=slug, name=name, summary=summary, publication="published"):
                continue
            for tag in tags.split():
                put(db, m.org_categories, organization=slug, category=tag)
            for topic in topics.split():
                put(db, m.org_interests, organization=slug, interest=topic)
            attach(m.org_sources, "organization", slug, source)

    org = m.organizations
    db.execute(
        org.update()
        .where(org.c.slug.in_((*RETIRED_CLUBS, *EVENT_ORGANIZERS)), org.c.publication == "published")
        .values(publication="archived")
    )
    for slug, name in EVENT_ORGANIZERS.items():
        put(db, org, slug=slug, name=name, summary=name, publication="archived")

    for event in EVENTS:
        fields = dict(event)
        slug = fields["slug"]
        url, interest, organizer = (fields.pop(key) for key in ("url", "interest", "organizer"))
        for key in ("starts_at", "ends_at"):
            if key in fields:
                fields[key] = datetime.fromisoformat(fields[key])
        if not put(db, m.events, **fields, publication="published"):
            continue
        put(db, m.sources, slug=slug, name="Официальная программа или анонс", url=url, kind="official")
        put(db, m.event_interests, event=slug, interest=interest)
        put(db, m.organizers, event=slug, organization=organizer)
        attach(m.event_sources, "event", slug, slug)

    for slug, (url, label, kind, instructions) in CLUB_GUIDES.items():
        org = m.organizations
        if not db.scalar(select(org.c.slug).where(org.c.slug == slug, org.c.demo.is_(False))):
            continue
        source = f"{slug}-guide"
        source_url = "https://t.me/bmstufights" if slug == "bauman-negotiation-club" else url
        put(
            db,
            m.sources,
            slug=source,
            name="Официальные сведения об участии",
            url=source_url,
            kind="official",
        )
        if not put(db, m.org_sources, organization=slug, source=source):
            continue
        put(db, m.verifications, organization=slug, source=source, received_at=checked, verified_at=checked)
        put(db, m.org_links, organization=slug, label=label, url=url, kind=kind)
        fields = {"join_conditions": instructions}
        if slug == "bauman-kan":
            put(
                db,
                m.org_links,
                organization=slug,
                label="Посмотреть расписание тренировок",
                url="https://sport.bmstu.ru/baumankan/schedule",
                kind="website",
            )
            fields.update(
                format="onsite",
                audience="Студенты и аспиранты МГТУ",
                location="Москва, Спорткомплекс МГТУ, второй этаж, зал № 2",
            )
            db.execute(
                org.update()
                .where(org.c.slug == slug, org.c.recruitment == "unknown")
                .values(first_visit=True, recruitment="open")
            )
        db.execute(
            org.update()
            .where(org.c.slug == slug)
            .values({field: func.coalesce(org.c[field], value) for field, value in fields.items()})
        )


if __name__ == "__main__":
    from campus.db.session import engine
    from campus.seed import CATEGORIES, INTERESTS, put

    with engine.begin() as connection:
        expand(connection, put, CATEGORIES, INTERESTS)
        seed_club_logos(connection, put)
