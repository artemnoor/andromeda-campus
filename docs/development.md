# Локальная разработка

Понадобятся Python 3.11+, uv, Node.js 22.12+ с npm и PostgreSQL 17 с поддержкой ICU. Для запуска контейнеров см. [быстрый старт](../README.md#быстрый-запуск).

## Запустить API и интерфейс

1. Создайте пустую PostgreSQL-базу для Campus и укажите `CAMPUS_DATABASE_URL` в окружении. Формат адреса приведён ниже. Специальные символы в пароле закодируйте для URL.

   ```text
   postgresql+psycopg://user:password@127.0.0.1:5432/campus
   ```

2. Из корня репозитория установите зависимости, примените миграции и загрузите начальные данные.

   ```sh
   uv sync --locked
   uv run alembic upgrade head
   uv run python -m campus.seed
   uv run uvicorn campus.api:app --host 127.0.0.1 --port 8001
   ```

   Если настройки записаны в `.env`, запускайте команды, которым нужна база или ключи, через `uv run --env-file .env …`. На Windows с PostgreSQL 17 можно выполнить `.\tools\local-services.ps1` вместо ручной настройки базы. Скрипт поднимает кластер с локальным доверием на `127.0.0.1:55439` и запускает API. Используйте его на доверенном компьютере.

3. Во втором терминале запустите интерфейс.

   ```sh
   cd frontend
   npm ci
   npm run dev
   ```

4. Откройте [интерфейс](http://127.0.0.1:4190/), [проверку базы](http://127.0.0.1:8001/api/v1/health) и [Swagger UI](http://127.0.0.1:8001/docs). Успешная проверка базы возвращает `{"status":"ok"}`. При другом адресе API задайте `API_PROXY_TARGET` для Vite.

| Переменная | Где используется |
| --- | --- |
| `CAMPUS_DATABASE_URL` | API, миграции и команды работы с данными. Compose формирует адрес сам. |
| `CAMPUS_DB_PASSWORD`, `CAMPUS_WEB_PORT` | Пароль базы и порт сайта в Compose. |
| `CAMPUS_DEMO` | Значение `1` запускает загрузку начального набора в Compose. |
| `VITE_CAMPUS_DEMO` | Значение `1` включает демонстрационные карточки и события. Задавайте до запуска Vite или сборки. |
| `CAMPUS_RATE_SECRET` | Общий ключ счётчиков квот для процессов API. |
| `CAMPUS_MODERATOR_TOKEN`, `CAMPUS_ADMIN_SECRET`, `CAMPUS_ADMIN_HTTPS` | Ключ модерации, секрет сессии админки и режим cookie для HTTPS. |

## Изменить API

После изменения DTO или маршрутов обновите контракт и типы из корня проекта.

```sh
uv run python -m tools.export_openapi
npm --prefix frontend run api:generate
```

См. [архитектуру](architecture.md) и [команды проверки](verification.md) перед отправкой изменений.
