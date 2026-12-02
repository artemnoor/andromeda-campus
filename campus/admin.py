import os
from datetime import timedelta, timezone
from pathlib import Path
from secrets import compare_digest, token_urlsafe
from urllib.parse import urlsplit

from pydantic import TypeAdapter, ValidationError
from sqladmin import Admin, BaseView, ModelView, expose
from sqladmin.authentication import AuthenticationBackend
from sqladmin.authorization import Action, AuthorizationBackend
from sqladmin.filters import StaticValuesFilter
from sqladmin.i18n import I18nConfig
from sqlalchemy.orm import column_property, deferred, registry, relationship
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile
from starlette.exceptions import HTTPException
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import PlainTextResponse, RedirectResponse
from wtforms import SelectField
from wtforms.validators import Optional, Regexp

from campus import contracts as c
from campus import covers, staff
from campus.db import models as m
from campus.db.session import engine

CATALOG = "Каталог"
REFERENCES = "Справочники"
RECOMMENDATIONS = "Подбор"
MODERATION = "Обращения"
mapper = registry()


def mapped(name, table, properties=None):
    def display(self):
        for key in ("name", "label", "slug", "message", "id"):
            if value := getattr(self, key, None):
                return str(value)[:100]
        return str(tuple(getattr(self, col.key) for col in table.primary_key))

    model = type(name, (), {"__str__": display})
    mapper.map_imperatively(model, table, properties=properties or {})
    return model


Category = mapped("Category", m.categories)
Interest = mapped("Interest", m.interests)
Source = mapped("Source", m.sources)
ClubCover = mapped("ClubCover", m.club_covers, {"content": deferred(m.club_covers.c.content)})
ClubLogo = mapped(
    "ClubLogo",
    m.club_logos,
    {
        "content": deferred(m.club_logos.c.content),
        "has_image": column_property(m.club_logos.c.content.is_not(None)),
    },
)
Organization = mapped(
    "Organization",
    m.organizations,
    {
        "cover_record": relationship(
            ClubCover, lazy="joined", cascade="all, delete-orphan", uselist=False, passive_deletes=True
        ),
        "logo_record": relationship(
            ClubLogo, lazy="joined", cascade="all, delete-orphan", uselist=False, passive_deletes=True
        ),
        "categories": relationship(Category, secondary=m.org_categories),
        "interests": relationship(Interest, secondary=m.org_interests),
        "sources": relationship(Source, secondary=m.org_sources),
    },
)
Organization.cover_upload = None
Event = mapped(
    "Event",
    m.events,
    {
        "category_ref": relationship(Category),
        "interests": relationship(Interest, secondary=m.event_interests),
        "organizers": relationship(Organization, secondary=m.organizers),
        "sources": relationship(Source, secondary=m.event_sources),
    },
)
Link = mapped("OrganizationLink", m.org_links)
Verification = mapped(
    "Verification",
    m.verifications,
    {
        "organization_ref": relationship(Organization),
        "event_ref": relationship(Event),
        "source_ref": relationship(Source),
    },
)
Option = mapped("RecommendationOption", m.options)
Profile = mapped("RecommendationProfile", m.profile)
Report = mapped("FeedbackReport", m.feedback)
Decision = mapped("ModerationDecision", m.decisions, {"report": relationship(Report)})


class CampusAuth(AuthenticationBackend):
    def __init__(self, secret, charge, secure):
        super().__init__(
            secret,
            session_cookie="campus_staff",
            max_age=8 * 3600,
            same_site="strict",
            path="/admin",
            https_only=secure,
        )
        self.charge = charge

    async def login(self, request):
        await run_in_threadpool(self.charge, request, "staff-login", 10)
        form = await request.form()
        username, password = form.get("username"), form.get("password")
        if not isinstance(username, str) or not isinstance(password, str):
            return False
        if not 3 <= len(username) <= 64 or not 1 <= len(password) <= 256:
            return False
        row = await run_in_threadpool(staff.verify, username.strip().lower(), password)
        if not row:
            return False
        request.session.clear()
        request.session.update(user_id=row["username"], version=row["version"])
        return True

    async def logout(self, request):
        request.session.clear()
        return True

    async def authenticate(self, request):
        username = request.session.get("user_id")
        if not username:
            return False
        row = await run_in_threadpool(staff.account, username)
        if (
            not row
            or not row["active"]
            or not compare_digest(row["version"], request.session.get("version", ""))
        ):
            request.session.clear()
            return False
        request.state.staff_role = row["role"]
        request.state.staff_role_label = staff.ROLES[row["role"]]
        return True


class CampusPermissions(AuthorizationBackend):
    def has_permission(self, request, identity, action, obj=None):
        role = getattr(request.state, "staff_role", None)
        moderation = identity in {"feedback-report", "moderation-decision"}
        if role == "admin":
            return True
        if role == "moderator":
            return moderation
        return (
            role == "editor"
            and not moderation
            and identity != "staff-account"
            and action in {Action.LIST, Action.DETAILS, Action.CREATE, Action.EDIT}
        )


LABELS = {
    "slug": "Адрес карточки",
    "name": "Название",
    "summary": "Краткое описание",
    "description": "Полное описание",
    "location": "Место",
    "format": "Формат",
    "keywords": "Поисковые слова",
    "publication": "Публикация",
    "demo": "Демонстрационная запись",
    "image_url": "Ссылка на изображение",
    "audience": "Для кого",
    "activities": "Занятия",
    "skills": "Навыки",
    "join_conditions": "Как вступить",
    "first_visit": "Подтверждён открытый первый визит",
    "recruitment": "Набор",
    "starts_at": "Начало (МСК)",
    "ends_at": "Окончание (МСК)",
    "state": "Состояние",
    "registration": "Регистрация",
    "conditions": "Условия участия",
    "registration_url": "Ссылка на регистрацию",
    "category_ref": "Категория",
    "categories": "Категории",
    "interests": "Интересы",
    "organizers": "Организаторы",
    "sources": "Источники",
    "kind": "Тип",
    "url": "Ссылка",
    "label": "Подпись",
    "organization": "Клуб (slug)",
    "event": "Событие (slug)",
    "organization_ref": "Клуб",
    "event_ref": "Событие",
    "source_ref": "Источник",
    "received_at": "Получено (МСК)",
    "verified_at": "Проверено (МСК)",
    "created_at": "Добавлено",
    "dimension": "Раздел анкеты",
    "option": "Вариант (slug)",
    "message": "Сообщение",
    "source_url": "Ссылка на источник",
    "report_id": "Номер обращения",
    "report": "Обращение",
    "decision": "Решение",
    "note": "Комментарий",
    "username": "Логин",
    "role": "Роль",
    "active": "Доступ активен",
}
PUBLIC_URL = TypeAdapter(c.PublicUrl)
SLUG_CHECK = Regexp(
    r"^[a-z0-9]+(?:-[a-z0-9]+)*$", message="Используйте строчные латинские буквы, цифры и дефисы."
)
AVAILABILITY = {"unknown": "Не указано", "open": "Открыт", "closed": "Закрыт", "planned": "Планируется"}
PUBLICATION = {"draft": "Черновик", "published": "Опубликовано", "archived": "В архиве"}
FORMATS = {"": "Не указан", "onsite": "Очно", "online": "Онлайн", "hybrid": "Гибридный"}
DIMENSIONS = {
    "interests": "Интересы",
    "skills": "Навыки",
    "growth": "Развитие",
    "goals": "Цели",
    "format": "Формат",
    "time": "Время",
    "learning": "Обучение",
}
COMMON = ["slug", "name", "summary", "description", "location", "format", "keywords"]


MOSCOW = timezone(timedelta(hours=3), "МСК")
DATE_FIELDS = {"starts_at", "ends_at", "received_at", "verified_at"}
FORM_SECTIONS = {
    Organization: (
        (
            "Основное",
            ("name", "logo_upload", "cover_upload", "summary", "publication", "categories", "slug"),
            True,
        ),
        (
            "Описание и участие",
            (
                "description",
                "audience",
                "activities",
                "skills",
                "join_conditions",
                "first_visit",
                "recruitment",
                "location",
                "format",
            ),
            False,
        ),
        ("Поиск, источники и служебные поля", ("interests", "sources", "keywords", "demo"), False),
    ),
    Event: (
        ("Основное", ("name", "summary", "publication", "category_ref", "slug"), True),
        ("Когда и где", ("starts_at", "ends_at", "location", "format", "state"), True),
        ("Организаторы и участие", ("organizers", "registration", "registration_url", "conditions"), False),
        ("Описание, поиск и источники", ("description", "interests", "sources", "keywords", "demo"), False),
    ),
}
HELP = {
    "summary": "Одна или две фразы для списка на сайте.",
    "publication": "Черновик скрыт с сайта. Опубликованная карточка видна посетителям. Архив скрывает карточку.",
    "slug": "Часть ссылки на карточку, например bauman-robotics. Используйте латиницу, цифры и дефисы.",
    "categories": "Выберите одну или несколько категорий для фильтра каталога.",
    "interests": "По этим темам карточка попадёт в подборку по интересам.",
    "demo": "Включайте только для учебных примеров.",
}


class CampusModel(ModelView):
    form_include_pk = True
    can_export = False
    can_import = False
    form_sections = ()

    async def on_model_change(self, data, model, is_created, request):
        if not is_created:
            for column in self._mapper.primary_key:
                if column.key in data and data[column.key] != getattr(model, column.key):
                    raise ValueError("Адрес или ключ карточки нельзя поменять после создания.")

        for key in ("url", "image_url", "registration_url"):
            if data.get(key):
                try:
                    data[key] = str(PUBLIC_URL.validate_python(data[key]))
                except ValidationError:
                    raise ValueError(
                        f"{LABELS[key]} должна быть общедоступной ссылкой HTTP или HTTPS."
                    ) from None


class ClubView(CampusModel):
    @expose("/logo/{slug}", include_in_schema=False)
    async def preview_logo(self, request):
        if not self.has_permission(request, Action.DETAILS):
            raise HTTPException(403, "Нет доступа к логотипу")
        return await run_in_threadpool(
            covers.logo_response, request.path_params["slug"], published_only=False
        )

    @expose("/cover/{slug}", include_in_schema=False)
    async def preview_cover(self, request):
        if not self.has_permission(request, Action.DETAILS):
            raise HTTPException(403, "Нет доступа к обложке")
        return await run_in_threadpool(
            covers.cover_response, request.path_params["slug"], published_only=False
        )

    async def on_model_change(self, data, model, is_created, request):
        await super().on_model_change(data, model, is_created, request)
        form = await request.form()
        logo = form.get("logo_upload")
        if isinstance(logo, UploadFile) and logo.filename:
            content = await logo.read(covers.MAX_UPLOAD + 1)
            encoded = await run_in_threadpool(covers.prepare_cover, content, size=(512, 512))
            if model.logo_record is None:
                model.logo_record = ClubLogo(content=encoded)
            else:
                model.logo_record.content = encoded
        elif form.get("logo_remove") == "1" and model.logo_record is not None:
            model.logo_record.content = None

        upload = form.get("cover_upload")
        if isinstance(upload, UploadFile) and upload.filename:
            content = await upload.read(covers.MAX_UPLOAD + 1)
            encoded = await run_in_threadpool(covers.prepare_cover, content)
            if model.cover_record is None:
                model.cover_record = ClubCover(content=encoded)
            else:
                model.cover_record.content = encoded
            model.image_url = None
        elif form.get("cover_remove") == "1":
            model.cover_record = None
            model.image_url = None


def add_view(
    admin,
    model,
    title,
    section,
    columns,
    fields=(),
    *,
    options=None,
    search=(),
    icon="ti ti-list",
    readonly=False,
    append_only=False,
):
    options = options or {}
    fields = list(fields)
    detail_columns = list(dict.fromkeys([*columns, *fields]))
    args = {
        field: {"choices": list(choices.items()), "default": next(iter(choices))}
        for field, choices in options.items()
    }
    if "slug" in fields:
        args["slug"] = {"validators": [SLUG_CHECK]}
    for field in set(fields) & HELP.keys():
        args.setdefault(field, {})["description"] = HELP[field]
    for field in set(fields) & DATE_FIELDS:
        args.setdefault(field, {})["display_timezone"] = MOSCOW
    sections = FORM_SECTIONS.get(model, ())
    if "format" in args:
        args["format"]["validators"] = [Optional()]
    formatters = {
        field: (lambda obj, attr, labels=choices: labels.get(getattr(obj, attr), "—"))
        for field, choices in options.items()
    }
    admin.add_view(
        type(
            f"{model.__name__}Admin",
            (ClubView if model is Organization else CampusModel,),
            {
                "name": title,
                "name_plural": title,
                "category": section,
                "icon": icon,
                "column_labels": LABELS,
                "column_list": columns,
                "column_details_list": detail_columns,
                "column_searchable_list": list(search),
                "column_sortable_list": [field for field in columns if field in model.__table__.c],
                "form_sections": sections,
                "create_template": "sqladmin/campus_create.html" if sections else "sqladmin/create.html",
                "edit_template": "sqladmin/campus_edit.html" if sections else "sqladmin/edit.html",
                "column_filters": [
                    StaticValuesFilter(field, list(options[field].items()), title=LABELS[field])
                    for field in ("publication", "recruitment", "state")
                    if field in options
                ],
                "form_columns": fields,
                "form_args": args,
                "form_overrides": {field: SelectField for field in options},
                "column_formatters": formatters,
                "column_formatters_detail": formatters,
                "can_create": not readonly,
                "can_edit": not readonly and not append_only,
                "can_delete": not readonly and not append_only,
            },
            model=model,
        )
    )


class StaffView(BaseView):
    name = "Учётные записи"
    category = "Доступ"
    icon = "ti ti-shield-lock"

    def is_accessible(self, request):
        return getattr(request.state, "staff_role", None) == "admin"

    @expose("/staff", methods=["GET", "POST"], identity="staff-account", include_in_schema=False)
    async def staff_page(self, request):
        error = None
        if request.method == "POST":
            form = await request.form()
            try:
                username = str(form.get("username", "")).strip().lower()
                if username == request.session["user_id"]:
                    raise ValueError("Свою учётную запись можно изменить через команду campus.staff.")
                if form.get("action") == "disable":
                    await run_in_threadpool(staff.disable_account, username)
                elif form.get("action") == "set":
                    await run_in_threadpool(
                        staff.set_account,
                        username,
                        str(form.get("role", "")),
                        str(form.get("password", "")),
                    )
                else:
                    raise ValueError("Выберите действие.")
            except ValueError as exc:
                error = str(exc)
            else:
                return RedirectResponse(request.url_for("admin:view-staff-account"), status_code=303)
        return await self.templates.TemplateResponse(
            request,
            "sqladmin/staff.html",
            {"accounts": await run_in_threadpool(staff.list_accounts), "roles": staff.ROLES, "error": error},
            status_code=400 if error else 200,
        )


def mount_admin(app, charge):
    secret = os.getenv("CAMPUS_ADMIN_SECRET", "")
    if len(secret) < 32:
        secret = token_urlsafe(48)
    admin = Admin(
        app,
        engine,
        title="Andromeda · Управление",
        authentication_backend=CampusAuth(secret, charge, os.getenv("CAMPUS_ADMIN_HTTPS") == "1"),
        authorization_backend=CampusPermissions(),
        i18n_config=I18nConfig(default_locale="ru", language_header_name=None, language_cookie_name=None),
        templates_dir=str(Path(__file__).with_name("admin_templates")),
    )

    async def protect_admin(request, call_next):
        length = request.headers.get("content-length", "0")
        if length.isdecimal() and int(length) > 2 * covers.MAX_UPLOAD + 512 * 1024:
            return PlainTextResponse("Загрузите изображения до 5 МБ каждое.", status_code=413)
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            origin = urlsplit(request.headers.get("origin", ""))
            if (origin.scheme, origin.netloc) != (
                request.url.scheme,
                request.url.netloc,
            ) or request.headers.get("sec-fetch-site") not in {None, "same-origin"}:
                return PlainTextResponse("Откройте панель в браузере и повторите действие.", status_code=403)
        response = await call_next(request)
        if "/statics/" not in request.url.path:
            response.headers["Cache-Control"] = "no-store"
        return response

    admin.admin.add_middleware(BaseHTTPMiddleware, dispatch=protect_admin)

    add_view(
        admin,
        Organization,
        "Клубы",
        CATALOG,
        ["name", "publication", "recruitment", "slug"],
        [
            *COMMON,
            "audience",
            "activities",
            "skills",
            "join_conditions",
            "first_visit",
            "recruitment",
            "categories",
            "interests",
            "sources",
            "publication",
            "demo",
        ],
        options={"format": FORMATS, "recruitment": AVAILABILITY, "publication": PUBLICATION},
        search=["name", "slug", "summary"],
        icon="ti ti-users",
    )
    add_view(
        admin,
        Event,
        "Мероприятия",
        CATALOG,
        ["name", "starts_at", "publication", "state"],
        [
            *COMMON,
            "starts_at",
            "ends_at",
            "state",
            "registration",
            "conditions",
            "registration_url",
            "category_ref",
            "interests",
            "organizers",
            "sources",
            "publication",
            "demo",
        ],
        options={
            "format": FORMATS,
            "publication": PUBLICATION,
            "state": {"scheduled": "Запланировано", "cancelled": "Отменено", "postponed": "Перенесено"},
            "registration": {**AVAILABILITY, "not_required": "Не требуется"},
        },
        search=["name", "slug", "summary"],
        icon="ti ti-calendar",
    )
    add_view(
        admin,
        Link,
        "Ссылки клубов",
        CATALOG,
        ["organization", "label", "kind", "url"],
        ["organization", "label", "kind", "url"],
        search=["organization", "label"],
        options={
            "kind": {"website": "Сайт", "social": "Соцсеть", "contact": "Контакт", "join": "Вступление"}
        },
        icon="ti ti-link",
    )
    add_view(
        admin, Category, "Категории", REFERENCES, ["name", "slug"], ["name", "slug"], search=["name", "slug"]
    )
    add_view(
        admin, Interest, "Интересы", REFERENCES, ["name", "slug"], ["name", "slug"], search=["name", "slug"]
    )
    add_view(
        admin,
        Source,
        "Источники",
        REFERENCES,
        ["name", "slug", "kind", "url"],
        ["name", "slug", "kind", "url"],
        options={"kind": {"official": "Официальный", "demo": "Демонстрационный"}},
        search=["name", "slug"],
    )
    add_view(
        admin,
        Verification,
        "Проверки источников",
        REFERENCES,
        ["id", "organization_ref", "event_ref", "source_ref", "verified_at"],
        ["organization_ref", "event_ref", "source_ref", "received_at", "verified_at"],
    )
    add_view(
        admin,
        Option,
        "Варианты ответов",
        RECOMMENDATIONS,
        ["label", "dimension", "slug"],
        ["label", "dimension", "slug"],
        options={"dimension": DIMENSIONS},
        search=["label", "slug"],
    )
    add_view(
        admin,
        Profile,
        "Профили клубов",
        RECOMMENDATIONS,
        ["organization", "dimension", "option"],
        ["organization", "dimension", "option"],
        options={"dimension": DIMENSIONS},
        search=["organization"],
    )
    add_view(
        admin,
        Report,
        "Обращения",
        MODERATION,
        ["id", "kind", "message", "created_at"],
        ["organization", "event", "source_url"],
        search=["message", "organization", "event"],
        readonly=True,
        icon="ti ti-message",
    )
    add_view(
        admin,
        Decision,
        "Решения",
        MODERATION,
        ["report_id", "decision", "note", "created_at"],
        ["report", "decision", "note"],
        options={"decision": {"accepted": "Принято", "rejected": "Отклонено"}},
        append_only=True,
        icon="ti ti-check",
    )
    admin.add_view(StaffView)
