import os
from datetime import UTC, datetime, timedelta
from io import BytesIO
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import func, select

from campus import staff
from campus.api import app
from campus.db import models as m
from campus.db.session import engine
from campus.intake import Candidate, ingest
from campus.seed import seed

pytestmark = pytest.mark.skipif(
    os.environ.get("CAMPUS_RUN_INTEGRATION") != "1",
    reason="Run only against an isolated test database",
)


@pytest.fixture(scope="module")
def client():
    if not engine.url.database or not engine.url.database.endswith("_test"):
        pytest.fail("Use a dedicated database ending with _test")
    seed()
    seed()
    return TestClient(app)


def test_catalog_search_filters_and_pagination(client):
    data = client.get(
        "/api/v1/organizations",
        params={
            "q": "роботов",
            "category": "robotics",
            "interest": "robots",
            "format": "onsite",
            "recruitment": "open",
        },
    ).json()
    assert data["total"] == 1
    assert data["items"][0]["slug"] == "demo-robotics"
    assert client.get("/api/v1/organizations?limit=1").json()["total"] >= 11
    assert not client.get("/api/v1/organizations?q=zzzzzxyz").json()["items"]
    assert client.get("/api/v1/organizations?format=invalid").status_code == 422
    assert client.get("/api/v1/organizations/unknown").status_code == 404
    assert client.get("/api/v1/search?q=роботов").json()["organizations"]["total"] == 1


def test_calendar_schedule_boundaries(client):
    all_events = {row["slug"] for row in client.get("/api/v1/events?scope=all").json()["items"]}
    assert {"demo-past", "demo-cancelled", "demo-postponed"} <= all_events
    upcoming = {row["slug"] for row in client.get("/api/v1/events?limit=100").json()["items"] if row["demo"]}
    assert upcoming == {"demo-code-meetup", "demo-robotics-lab", "demo-film-review"}
    assert client.get("/api/v1/events/demo-code-meetup").json()["organizers"][0]["slug"] == "demo-code"


def test_official_event_organizer_is_visible_without_club_profile(client):
    organizers = client.get("/api/v1/events/fapm-2026").json()["organizers"]
    assert organizers == [{
        "slug": "bmstu-university",
        "name": "МГТУ им. Н. Э. Баумана",
        "has_profile": False,
    }]
    assert client.get("/api/v1/organizations/bmstu-university").status_code == 404


def test_public_catalog_search_and_first_visit(client):
    for query, slug in (("киношки", "kinoshki"), ("волонтерство", "volunteer-center")):
        response = client.get("/api/v1/organizations", params={"q": query, "include_demo": False})
        assert response.status_code == 200
        assert slug in {item["slug"] for item in response.json()["items"]}
    first_visits = client.get("/api/v1/organizations?first_visit=true&include_demo=false").json()["items"]
    assert any(item["slug"] == "bauman-kan" and item["first_visit"] for item in first_visits)
    detail = client.get("/api/v1/organizations/bauman-kan").json()
    assert detail["join_conditions"]
    assert any(link["kind"] == "join" for link in detail["links"])
    events = client.get("/api/v1/events?scope=all&campus=mytishchi&include_demo=false").json()["items"]
    assert {item["slug"] for item in events} == {"mytishchi-volleyball-2026-12"}


def test_admin_logo_and_cover_lifecycle(client):
    source = client.get("/api/v1/organizations/bauman-pandas").json()
    assert source["logo_url"] == "/api/v1/club-logos/bauman-pandas"
    assert client.get(source["logo_url"]).headers["content-type"] == "image/webp"

    username = "logo-editor-" + uuid4().hex[:8]
    password = uuid4().hex
    staff.set_account(username, "editor", password)
    test_admin = TestClient(app, headers={"Origin": "http://testserver"}, follow_redirects=False)
    assert (
        test_admin.post("/admin/login", data={"username": username, "password": password}).status_code == 302
    )
    slug = "logo-test-" + uuid4().hex[:8]
    fields = {
        "slug": slug,
        "name": "Клуб для проверки",
        "summary": "Проверка загрузки изображений",
        "format": "",
        "recruitment": "unknown",
        "publication": "draft",
    }
    edit = f"/admin/organization/edit/{slug}"
    public_logo = f"/api/v1/club-logos/{slug}"
    public_cover = f"/api/v1/club-covers/{slug}"
    admin_logo = f"/admin/organization/logo/{slug}"

    def png(color):
        data = BytesIO()
        Image.new("RGB", (72, 72), color).save(data, format="PNG")
        return "image.png", data.getvalue(), "image/png"

    try:
        assert (
            test_admin.post(
                "/admin/organization/create",
                data=fields,
                files={"cover_upload": png("blue"), "logo_upload": png("green")},
            ).status_code
            == 302
        )
        form = test_admin.get(edit)
        assert form.status_code == 200 and admin_logo in form.text
        assert test_admin.get(admin_logo).headers["content-type"] == "image/webp"
        assert client.get(public_logo).status_code == 404

        fields["publication"] = "published"
        assert test_admin.post(edit, data=fields).status_code == 302
        logo = client.get(public_logo).content
        cover = client.get(public_cover).content
        assert test_admin.post(edit, data=fields, files={"logo_upload": png("red")}).status_code == 302
        assert client.get(public_logo).content != logo
        assert client.get(public_cover).content == cover

        assert test_admin.post(edit, data={**fields, "logo_remove": "1"}).status_code == 302
        assert client.get(public_logo).status_code == 404
        assert client.get(f"/api/v1/organizations/{slug}").json()["logo_url"] is None
        assert client.get(public_cover).content == cover
    finally:
        with engine.begin() as db:
            db.execute(m.organizations.delete().where(m.organizations.c.slug == slug))
        staff.disable_account(username)


def test_recommendations_round_trip(client):
    url = "/api/v1/recommendations"
    assert client.post(url, json={"answers": {"interests": ["unknown"]}}).status_code == 422
    request = {"answers": {"interests": ["coding"], "skills": ["coding"], "format": ["hybrid"]}}
    response = client.post(url, json=request)
    assert response.status_code == 201
    result = response.json()
    assert result["matches"][0]["organization"]["slug"] == "demo-code"
    assert result["matches"][0]["score"] >= 10
    assert "Программирование" in result["matches"][0]["reasons"]
    assert client.get(f"{url}/{result['id']}").json() == result
    assert client.post(url, json=request).json()["matches"] == result["matches"]


def test_feedback_storage_moderation_and_metrics(client, monkeypatch):
    token = "integration-only-moderator-token"
    monkeypatch.setenv("CAMPUS_MODERATOR_TOKEN", token)
    headers = {"Authorization": f"Bearer {token}"}
    feedback = "/api/v1/feedback"
    payload = {"kind": "error", "message": "Достаточно подробный отзыв", "organization": "demo-code"}
    assert client.post(feedback, json={**payload, "source_url": "http://127.0.0.1/"}).status_code == 422
    assert client.post(feedback, json={**payload, "event": "demo-past"}).status_code == 422
    identity = client.post(feedback, json=payload).json()["id"]
    with engine.connect() as db:
        assert (
            db.scalar(select(m.feedback.c.message).where(m.feedback.c.id == identity)) == payload["message"]
        )
    url = "/api/v1/moderation/reports"
    assert client.get(url).status_code == 401
    assert identity in {row["id"] for row in client.get(url, headers=headers).json()}
    assert (
        client.post(
            f"{url}/{identity}/decision",
            headers=headers,
            json={"decision": "accepted", "note": "Сведения проверены"},
        ).status_code
        == 204
    )
    assert (
        client.post(
            f"{url}/{identity}/decision",
            headers=headers,
            json={"decision": "rejected", "note": "Повторная попытка"},
        ).status_code
        == 409
    )
    assert client.post("/api/v1/analytics", json={"kind": "registration_click"}).status_code == 204
    now = datetime.now(UTC)
    params = {"start": (now - timedelta(days=1)).isoformat(), "end": (now + timedelta(days=1)).isoformat()}
    counts = client.get("/api/v1/moderation/analytics", params=params, headers=headers).json()["counts"]
    assert counts["feedback_submit"] >= 1
    assert counts["registration_click"] >= 1
    assert counts["recommendation_complete"] >= 1


def test_rate_limit(client, monkeypatch):
    monkeypatch.setenv("CAMPUS_RATE_SECRET", "test-rate-key-" + datetime.now(UTC).isoformat())
    payload = {"kind": "event", "message": "Предложение мероприятия для каталога"}
    for _ in range(6):
        assert client.post("/api/v1/feedback", json=payload).status_code == 201
    assert client.post("/api/v1/feedback", json=payload).status_code == 429


def test_operator_intake_validates_and_tracks_history(client):
    candidate = Candidate(
        kind="organization",
        slug="integration-example",
        name="Пример интеграции",
        summary="Тестовая запись из отдельной базы",
        categories=["sports"],
        source_slug="integration-source",
        source_name="Источник для интеграционного сценария",
        source_url="https://example.com/fixture",
        received_at=datetime.now(UTC),
    )
    with engine.begin() as db:
        with pytest.raises(ValueError):
            ingest(db, candidate, 0)
        before = db.scalar(
            select(func.count())
            .select_from(m.verifications)
            .where(m.verifications.c.organization == candidate.slug)
        )
        ingest(db, candidate, None)
        ingest(db, candidate, None)
        after = db.scalar(
            select(func.count())
            .select_from(m.verifications)
            .where(m.verifications.c.organization == candidate.slug)
        )
    assert after == before + 2
    assert client.get("/api/v1/organizations/integration-example").json()["sources"][0]["verified_at"]
