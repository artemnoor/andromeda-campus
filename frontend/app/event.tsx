import { useState } from "react";
import { Link, useLoaderData } from "react-router";
import { api, taxonomy, value } from "@/api";
import { date, Favorite, formats, registration } from "@/ui/catalog-cards";
import { Detail, External, Facts, Sources, Viewed } from "@/ui/detail";
import { calendarLink } from "@/features/event-calendar";
import editorial from "@/ui/campus-editorial.module.css";
import detail from "@/styles/program-detail.module.css";
import styles from "@/ui/campus.module.css";

export async function clientLoader({ params, request }: { params: { slug?: string }; request: Request }) {
  if (!params.slug) throw new Response(null, { status: 404 });
  const [item, terms] = await Promise.all([
    api.GET("/api/v1/events/{slug}", { params: { path: { slug: params.slug } }, signal: request.signal }).then(value),
    taxonomy(request.signal),
  ]);
  const url = new URL(request.url);
  return { item, url: url.origin + url.pathname, now: Date.now(),
    category: terms.categories.find(term => term.slug === item.category)?.name };
}

export default function EventPage() {
  const { item, category, now, url } = useLoaderData<typeof clientLoader>();
  const upcoming = item.state === "scheduled" && new Date(item.starts_at).getTime() >= now;
  const signup = upcoming && item.registration === "open" ? item.registration_url : null;
  const announcement = item.sources.find(source => source.url && source.kind !== "demo")?.url;
  const state = item.state === "cancelled" ? "Отменено" : item.state === "postponed" ? "Перенесено"
    : upcoming ? "Предстоит" : item.ends_at && new Date(item.ends_at).getTime() > now ? "Идёт" : "Прошло";
  return <Detail title={item.name} summary={item.summary} parent="/events" demo={item.demo}
    image="/assets/bmstu-glass-campus-clouds.webp"
    actions={<>
      <div className={editorial.buttonPair}>
        {signup ? <External href={signup} action="registration_click" variant="primary">Перейти к регистрации</External>
          : announcement ? <External href={announcement} variant="primary">Открыть официальный анонс</External>
            : <a className={editorial.primary} href="#event-participation">Смотреть условия участия</a>}
        {upcoming && !item.demo && <a className={editorial.secondary} href={calendarLink(item, url, now)}
          download={item.slug + ".ics"}>Добавить в календарь</a>}
        <ShareEvent key={url} url={url} />
        <Favorite slug={item.slug} name={item.name} event />
      </div>
    </>}>
    <Viewed kind="event_view" slug={item.slug} />
    <section className={detail.section} id="event-participation"><div className={detail.sectionHeading}><h2>Когда, где и как участвовать</h2></div>
      {item.description && <p className={styles.copy}>{item.description}</p>}
      <Facts items={[
        ["Статус", state], ["Начало", date(item.starts_at) + " мск"], ["Окончание", item.ends_at ? date(item.ends_at) + " мск" : null],
        ["Категория", category], ["Место", item.location], ["Формат", item.format ? formats[item.format] : null],
        ["Условия участия", item.conditions],
        ["Регистрация", item.registration === "unknown" && item.conditions ? null : registration[item.registration]],
        ["Организаторы", item.organizers.length ? <span className={styles.inline}>{item.organizers.map(org =>
          org.has_profile === false
            ? <span key={org.slug}>{org.name}</span>
            : <Link className={styles.link} to={`/organizations/${org.slug}`} key={org.slug}>{org.name}</Link>)}</span> : null],
      ]} />
    </section>
    <Sources items={item.sources} checked={item.verified_at} />
    <Link className={styles.link} to={`/feedback?event=${item.slug}`}>Сообщить об ошибке</Link>
  </Detail>;
}

function ShareEvent({ url }: { url: string }) {
  const [status, setStatus] = useState<"copied" | "manual" | null>(null);
  return <>
    <button className={editorial.secondary} type="button" onClick={async () => {
      try {
        await navigator.clipboard.writeText(url);
        setStatus("copied");
      } catch {
        setStatus("manual");
      }
    }}>Скопировать ссылку</button>
    <span role="status">{status === "copied" && "Ссылка скопирована"}</span>
    {status === "manual" && <label className={styles.field}>Ссылка на событие
      <input readOnly value={url} onFocus={event => event.currentTarget.select()} />
    </label>}
  </>;
}
