import { useEffect, useState } from "react";
import { Link } from "react-router";
import { api, includeDemo, value, type DTO } from "@/api";
import { EventCard, OrganizationCard, useFavorites } from "@/ui/catalog-cards";
import catalog from "@/styles/programs.module.css";
import styles from "@/ui/campus.module.css";

export default function Favorites() {
  const key = JSON.stringify(useFavorites());
  const [state, setState] = useState<{ key: string; items: (DTO["Organization"] | DTO["Event"])[]; error: boolean }>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const signal = new AbortController();
    const entries: string[] = JSON.parse(key);
    void Promise.all(entries.map(async entry => {
      const event = entry.startsWith("event:");
      const params = { path: { slug: event ? entry.slice("event:".length) : entry } };
      const options = { params, signal: signal.signal };
      const result = event ? await api.GET("/api/v1/events/{slug}", options)
        : await api.GET("/api/v1/organizations/{slug}", options);
      if (result.response.status === 404) return null;
      const item = value<DTO["Organization"] | DTO["Event"]>(result);
      return item.demo && !includeDemo ? null : item;
    })).then(items => {
      if (!signal.signal.aborted) setState({ key, items: items.filter(item => item !== null), error: false });
    }, () => { if (!signal.signal.aborted) setState({ key, items: [], error: true }); });
    return () => signal.abort();
  }, [key, attempt]);
  const clubs = state?.items.filter(item => "categories" in item) ?? [];
  const events = state?.items.filter(item => "starts_at" in item) ?? [];
  return <main className={catalog.page} id="main-content" tabIndex={-1}><div className={catalog.main}>
    <h1 className={catalog.sectionTitle}>Избранное</h1>
    {key === "[]" ? <div className={styles.notice}>
      <p>Здесь появятся сохранённые клубы и мероприятия.</p>
      <div className={styles.inline}><Link className={styles.link} to="/organizations">Найти клуб</Link>
        <Link className={styles.link} to="/events">Смотреть мероприятия</Link></div>
    </div>
      : state?.key !== key ? <p role="status">Загружаем избранное…</p>
      : state.error ? <p role="alert">Не удалось загрузить избранное. <button onClick={() => retry(attempt + 1)}>Повторить</button></p>
      : state.items.length ? <>
        {events.length > 0 && <section className={styles.subsection}><h2 className={catalog.sectionTitle}>Мероприятия</h2>
          <div className={catalog.grid}>{events.map(item => <EventCard item={item} key={item.slug} />)}</div>
        </section>}
        {clubs.length > 0 && <section className={styles.subsection}><h2 className={catalog.sectionTitle}>Клубы</h2>
          <div className={catalog.grid}>{clubs.map(item => <OrganizationCard item={item} key={item.slug} />)}</div>
        </section>}
      </> : <p className={styles.notice}>Сохранённые карточки сейчас недоступны.</p>}
  </div></main>;
}

