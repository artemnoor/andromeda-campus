# Архитектура Andromeda Campus

Изучен публичный коммит `baaec235ec2a52e92f7fed7ac446ccd3d87878d7`. Проверены React-приложение, доменные инварианты, DTO, SQLAlchemy-репозитории, Alembic, FastAPI-адаптеры, Compose, Makefile, локальные инструкции, ADR и тестовые границы. В checkout отсутствовали `AGENTS.md`. [Репозиторий Andromeda](https://github.com/artemnoor/andromeda-bmstu-monorepo/tree/baaec235ec2a52e92f7fed7ac446ccd3d87878d7)

В оригинале `domain` владеет семантикой, `packages/contracts` — транспортными DTO, `packages/db` — схемой и репозиториями, FastAPI связывает их на границе публикации. Академическая выгрузка версионируется целиком, с указателем на активный релиз и отдельной границей предложений. Исходный `ontology/campus.py` описывает географические точки академического каталога. У студенческих объединений собственный жизненный цикл. [ADR-006](https://github.com/artemnoor/andromeda-bmstu-monorepo/blob/baaec235/docs/adr/ADR-006-domain-and-contract-owners.md) · [ADR-008](https://github.com/artemnoor/andromeda-bmstu-monorepo/blob/baaec235/docs/adr/ADR-008-proposal-workflow-and-atomic-publication.md)

React 19.3, React Router 7.18.4, Vite 7.3.7, TypeScript 5.9.3, openapi-fetch 0.17, openapi-typescript 7.13 и Playwright 1.64 соответствуют версиям референса. Python-стек использует те же семейства библиотек и свой lockfile. Оригинальная БД требует PostgreSQL 16, Campus рассчитан на PostgreSQL 17.

## Архитектурные решения

| Решение | Как оно работает |
| --- | --- |
| Модульный монолит | `frontend` содержит React Router и CSS Modules. `campus/domain.py` определяет правила ранжирования. `application.py` связывает сценарий с хранилищем. `contracts.py` определяет DTO для FastAPI. `db` владеет схемой, соединением и запросами. `intake.py` отвечает за редакторский импорт. |
| Публикация по записи | Публичный API читает статус `published`. Приём обращения фиксируется отдельно. Проверенные сведения, связи и отметка проверки записываются одной транзакцией. |
| Поиск в PostgreSQL | Русский полнотекстовый поиск по названию, описанию и ключевым словам. Хранимый `tsvector` и GIN-индекс, плюс буквальное частичное совпадение названия. Фильтры SQL сочетаются по AND. Для стабильной выдачи при одинаковом значении сортировки используется `slug`. |
| Типы из контракта | Pydantic формирует OpenAPI. `uv run python -m tools.export_openapi` сохраняет спецификацию. `npm run api:generate` из `frontend` создаёт декларации TypeScript. |
| Объяснимый подбор | Веса интересов, навыков, развития, целей, формата, времени и открытости новому равны 5, 2, 4, 3, 3, 2 и 1. Балл складывается по совпадениям, повторы игнорируются. При равном балле используется slug. Ответы и ранжированные совпадения сохраняются в транзакции. Ближайшие события организаторов вычисляются при открытии результата. |
| Границы доступа | Публичные операции чтения отделены от форм и защищённых маршрутов. Модератор использует Bearer-ключ. Изменения каталога доступны доверенному оператору CLI с доступом к БД. Ключ в интерфейсе держится в памяти вкладки. |
| Аналитика и ограничение запросов | Аналитика хранит только тип и время. В таблице квот короткоживущий HMAC от адреса и назначения запроса. Для статистики используется полуоткрытый интервал `[start, end)`. |

Веса задаются переменными `CAMPUS_WEIGHT_INTERESTS`, `CAMPUS_WEIGHT_SKILLS`, `CAMPUS_WEIGHT_GROWTH`, `CAMPUS_WEIGHT_GOALS`, `CAMPUS_WEIGHT_FORMAT`, `CAMPUS_WEIGHT_TIME`, `CAMPUS_WEIGHT_LEARNING`. Изменения действуют после перезапуска при новом подборе.

## ER-диаграмма

```mermaid
erDiagram
  ORGANIZATIONS ||--o{ ORGANIZATION_CATEGORIES : classified
  CATEGORIES ||--o{ ORGANIZATION_CATEGORIES : contains
  CATEGORIES ||--o{ EVENTS : classifies
  ORGANIZATIONS ||--o{ ORGANIZATION_INTERESTS : has
  INTERESTS ||--o{ ORGANIZATION_INTERESTS : links
  EVENTS ||--o{ EVENT_INTERESTS : has
  INTERESTS ||--o{ EVENT_INTERESTS : links
  ORGANIZATIONS ||--o{ EVENT_ORGANIZERS : organizes
  EVENTS ||--o{ EVENT_ORGANIZERS : has
  ORGANIZATIONS ||--o{ ORGANIZATION_LINKS : links
  SOURCES ||--o{ ORGANIZATION_SOURCES : supports
  ORGANIZATIONS ||--o{ ORGANIZATION_SOURCES : cites
  SOURCES ||--o{ EVENT_SOURCES : supports
  EVENTS ||--o{ EVENT_SOURCES : cites
  SOURCES ||--o{ VERIFICATIONS : evidence
  ORGANIZATIONS o|--o{ VERIFICATIONS : checked
  EVENTS o|--o{ VERIFICATIONS : checked
  ORGANIZATIONS o|--o{ FEEDBACK_REPORTS : refers
  EVENTS o|--o{ FEEDBACK_REPORTS : refers
  FEEDBACK_REPORTS ||--o| MODERATION_DECISIONS : resolved
  ORGANIZATIONS ||--o{ ORGANIZATION_PROFILE : profile
  RECOMMENDATION_OPTIONS ||--o{ ORGANIZATION_PROFILE : traits
  RECOMMENDATION_OPTIONS ||--o{ RECOMMENDATION_ANSWERS : selected
  RECOMMENDATION_SESSIONS ||--o{ RECOMMENDATION_ANSWERS : records
  RECOMMENDATION_SESSIONS ||--o{ RECOMMENDATION_RESULTS : ranks
  ORGANIZATIONS ||--o{ RECOMMENDATION_RESULTS : recommended
```

| Таблицы | Назначение |
| --- | --- |
| `organizations`, `events` | Slug, описания, формат, состояние публикации, признак демо. У событий отдельные статус расписания, регистрация и интервал в timestamptz. Неизвестные даты, формат и другие необязательные поля хранятся как NULL. Статусы с явным неизвестным значением используют `unknown`. |
| `categories`, `interests` и связующие таблицы | Категории и интересы редактируются в БД. У мероприятия одна основная категория, несколько интересов и организаторов. Контакты, соцсети, сайты и вступление представлены типизированными URL в `organization_links`. |
| `sources`, `organization_sources`, `event_sources`, `verifications` | Источники и история получения и проверки. В каждой проверке одна цель, дата проверки следует за датой получения. |
| `feedback_reports`, `moderation_decisions` | Обращение с необязательной ссылкой на запись, итоговое решение и комментарий. Первичный ключ решения защищает от двойной обработки. |
| `recommendation_*`, `organization_profile` | UUID сессии, варианты и выбранные ответы, профиль организации, баллы и причины. |
| `analytics_events`, `rate_limits` | Время и вид события для агрегации, краткоживущие счётчики квот. |

Полная схема определена в [моделях](../campus/db/models.py) и [миграциях](../migrations/versions/).

