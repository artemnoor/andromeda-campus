.PHONY: up down setup migrate seed dev-api dev-web unit e2e check
up:
	docker compose up --build --wait
down:
	docker compose down
setup:
	uv sync --locked
	cd frontend && npm ci
migrate:
	uv run alembic upgrade head
seed:
	uv run python -m campus.seed
dev-api:
	uv run uvicorn campus.api:app --host 127.0.0.1 --port 8001
dev-web:
	cd frontend && npm run dev
unit:
	uv run pytest -q
	cd frontend && npm test
e2e:
	cd frontend && npm run test:e2e
check:
	uv run ruff check campus tests tools migrations
	uv run python -m tools.export_openapi --check
	cd frontend && npm run api:check && npm run lint && npm run typecheck && npm run build

