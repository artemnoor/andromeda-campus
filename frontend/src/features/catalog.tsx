import { useId, useState, type FormEvent } from "react";
import { Form, Link, useSearchParams } from "react-router";
import { Search, SlidersHorizontal, X } from "@/ui/campus-icons";
import { api, includeDemo, loadAllClubs, taxonomy, track, value, type DTO } from "@/api";
import type { paths } from "@/api-schema";
import { EventCard, formats, recruitment, registration } from "@/ui/catalog-cards";
import { ClubGroups } from "./club-groups";
import cards from "@/ui/catalog-cards.module.css";
import { CampusHero } from "@/ui/campus-editorial";
import editorial from "@/ui/campus-editorial.module.css";
import catalog from "@/styles/programs.module.css";
import search from "@/styles/catalog-search.module.css";
import styles from "@/ui/campus.module.css";

const size = 12;
const eventCovers = [
  "/assets/bmstu-glass-campus-clouds.webp",
  "/assets/bmstu-main-building-night.webp",
  "/assets/bmstu-aerial-campus.webp",
];
const common = ["q", "category", "interest", "format", "sort"] as const;
function read(request: Request, keys: readonly string[]) {
  const params = new URL(request.url).searchParams;
  return Object.fromEntries(keys.flatMap(key => params.get(key) ? [[key, params.get(key)]] : []));
}
export async function organizationsLoader({ request }: { request: Request }, category?: string | null) {
  const query = read(request, [...common, "recruitment"]) as NonNullable<paths["/api/v1/organizations"]["get"]["parameters"]["query"]>;
  query.first_visit = new URL(request.url).searchParams.get("first_visit") === "true";
  if (category !== undefined) query.category = category;
  const [results, terms] = await Promise.all([
    loadAllClubs(query, request.signal), taxonomy(request.signal),
  ]);
  return { results, terms };
}
export async function eventsLoader({ request }: { request: Request }) {
  const query = read(request, [...common, "status", "scope", "campus"]) as NonNullable<paths["/api/v1/events"]["get"]["parameters"]["query"]>;
  query.include_demo = includeDemo;
  query.limit = size;
  query.offset = Math.max(0, Math.min(10000, Math.trunc(Number(new URL(request.url).searchParams.get("offset"))) || 0));
  const [results, terms] = await Promise.all([
    api.GET("/api/v1/events", { params: { query }, signal: request.signal }).then(value), taxonomy(request.signal),
  ]);
  return { results, terms };
}
type Option = [string, string];
const entries = (items: DTO["Taxon"][]): Option[] => items.map(item => [item.slug, item.name]);

export function Catalog({ results, terms, events = false }: {
  results: DTO["Organizations"] | DTO["Events"]; terms: DTO["Taxonomies"]; events?: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const id = useId();
  const fields: [string, string, Option[]][] = [
    ["category", "Категория", entries(terms.categories)], ["interest", "Интерес", entries(terms.interests)],
    ["format", "Формат", Object.entries(formats)],
    events ? ["status", "Регистрация", Object.entries(registration)] : ["recruitment", "Набор", Object.entries(recruitment)],
    ...(events ? [
      ["scope", "Период", [["week", "На этой неделе"], ["past", "Прошедшие"],
        ["changes", "Отменённые и перенесённые"], ["all", "Все"]]],
      ["campus", "Кампус", [["moscow", "Москва"], ["mytishchi", "Мытищи"], ["kaluga", "Калуга"]]],
    ] satisfies [string, string, Option[]][] : []),
    ["sort", "Сортировка", events ? [["date", "Сначала ближайшие по дате"], ["date_desc", "Сначала поздние по дате"]]
      : [["name", "По названию"], ["new", "Сначала новые"]]],
  ];
  const filtered = fields.filter(([name]) => params.has(name)).length;
  const [open, setOpen] = useState(filtered > 0);
  const title = events ? "Календарь мероприятий" : "Каталог клубов";
  const offset = Math.max(0, Math.trunc(Number(params.get("offset"))) || 0);
  const base = events ? "/events" : "/organizations";
  const returnPath = base + (params.size ? "?" + params.toString() : "");
  const returnTo = returnPath + "#campus-catalog";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = new URLSearchParams();
    if (!events && params.has("first_visit")) next.set("first_visit", "true");
    for (const [key, val] of new FormData(event.currentTarget)) {
      if (typeof val === "string" && val.trim()) next.set(key, val.trim());
    }
    if (next.has("q")) track("search");
    if (fields.some(([name]) => next.has(name))) track("filter");
    setParams(next);
  }
  function pageUrl(next: number) {
    const query = new URLSearchParams(params);
    if (next) query.set("offset", String(next)); else query.delete("offset");
    return "?" + query.toString();
  }
  return <main className={catalog.page} id="main-content" tabIndex={-1} data-event-catalog={events || undefined}>
    <div className={editorial.frame}>
      <CampusHero title={title} catalog
        summary={events ? "Лекции, соревнования и встречи студенческих сообществ МГТУ имени Баумана."
          : "Найди клуб, команду или студенческое сообщество по своим интересам."} />
      <section className={editorial.listing} id="campus-catalog"
        aria-labelledby="campus-catalog-title">
        <h2 id="campus-catalog-title" className={events ? undefined : catalog.srOnly}>
          {events ? "Мероприятия" : "Студенческие клубы"}
        </h2>
        <Form className={search.panel} role="search" key={params.toString()} onSubmit={submit}>
          <div className={search.searchRow}><div className={search.searchArea}><div className={search.searchBox}>
            <Search className={search.searchIcon} aria-hidden="true" />
            <div className={search.inputWrap}><input type="search" name="q" maxLength={160} aria-label="Поиск по каталогу"
              placeholder={events ? "Название или описание" : "Название клуба"} defaultValue={params.get("q") || ""} /></div>
            <button type="submit" className={editorial.primary}>Найти</button>
          </div></div>
          <button type="button" className={search.filterToggle} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
            <SlidersHorizontal aria-hidden="true" />Фильтры {filtered > 0 && <span className={search.badge}>{filtered}</span>}
          </button></div>
          <div className={search.filterReveal} data-open={open} id={id} inert={!open}><div className={search.filterClip}>
            <div className={search.filters}>{fields.map(([name, label, options]) =>
              <label key={name} className={styles.field}>{label}<select aria-label={label} name={name} defaultValue={params.get(name) || ""}>
                <option value="">{name === "scope" ? "Предстоящие" : name === "sort" ? "По умолчанию" : "Любой вариант"}</option>
                {options.filter(([key]) => name !== "scope" || key !== "upcoming").map(([key, text]) => <option key={key} value={key}>{text}</option>)}
              </select></label>)}</div>
            <div className={`${styles.inline} ${search.filterActions}`}><button className={catalog.detailsButton} type="submit">Применить фильтры</button>
              <Link className={catalog.toolbarReset} to={base + "#campus-catalog"} preventScrollReset><X size={15} /> Сбросить</Link></div>
          </div></div>
        </Form>
        <p className={`${styles.copy} ${search.resultCount}`} role="status">Найдено {results.total}</p>
        {results.items.length ? (events
          ? <div className={cards.grid}>{results.items.filter(item => "starts_at" in item).map((item, index) =>
            <EventCard key={item.slug} item={item} cover={eventCovers[index % eventCovers.length]} returnTo={returnTo} />)}</div>
          : <ClubGroups clubs={results.items.filter(item => "categories" in item)}
            categories={terms.categories} category={params.get("category")} search={params.toString()} />)
          : <div className={styles.notice}>
            <p>{params.has("q") ? "По этому запросу ничего не найдено." : events
              ? "На выбранный период и по этим фильтрам мероприятий пока нет." : "Клубов по этим фильтрам пока нет."}</p>
            <div className={styles.inline}>
              <Link className={styles.link} to={base + "#campus-catalog"} preventScrollReset>{events ? "Все предстоящие мероприятия" : "Все клубы"}</Link>
              {!events && <Link className={styles.link} to="/discover">Подобрать по интересам</Link>}
              {!events && terms.categories.slice(0, 4).map(term =>
                <Link key={term.slug} className={styles.link} to={`?category=${term.slug}`} preventScrollReset>{term.name}</Link>)}
            </div>
          </div>}
        {events && (offset > 0 || offset + size < results.total) && <nav aria-label="Страницы каталога" className={styles.inline}>
          {offset > 0 && <Link className={catalog.detailsButton} to={pageUrl(Math.max(0, offset - size))}>Назад</Link>}
          {offset + size < results.total && <Link className={catalog.detailsButton} to={pageUrl(offset + size)}>Следующая страница</Link>}
        </nav>}
      </section>
    </div>
  </main>;
}


