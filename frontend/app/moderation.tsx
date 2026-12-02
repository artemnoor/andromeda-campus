import { useState, type FormEvent } from "react";
import { api, value, type DTO } from "@/api";
import { date } from "@/ui/catalog-cards";
import feedback from "@/styles/feedback.module.css";
import buttons from "@/styles/prof-test.module.css";
import styles from "@/ui/campus.module.css";
import { reportKinds } from "./feedback";

const primary = `${buttons.button} ${buttons.buttonSecondary}`;
function atMoscowMidnight(day: string) { return new Date(day + "T00:00:00+03:00").toISOString(); }

export default function Moderation() {
  const [token, setToken] = useState("");
  const [reports, setReports] = useState<DTO["ReportView"][]>();
  const [stats, setStats] = useState<DTO["Statistics"]>();
  const [status, setStatus] = useState<"pending" | "all" | "accepted" | "rejected">("pending");
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const headers = { Authorization: `Bearer ${token.trim()}` };
  async function perform(action: () => Promise<void>) {
    setError("");
    setBusy(true);
    try { await action(); }
    catch (failure) { setError(failure instanceof Response ? await failure.text() : "Не удалось связаться с сервером."); }
    finally { setBusy(false); }
  }
  async function load(next: number) {
    setReports(value(await api.GET("/api/v1/moderation/reports",
      { headers, params: { query: { status, offset: next, limit: 12 } } })));
    setOffset(next);
  }
  function decide(event: FormEvent<HTMLFormElement>, reportId: number) {
    event.preventDefault();
    const vals = new FormData(event.currentTarget);
    void perform(async () => {
      const result = await api.POST("/api/v1/moderation/reports/{report_id}/decision", {
        headers, params: { path: { report_id: reportId } }, body: {
          decision: vals.get("decision") === "accepted" ? "accepted" : "rejected", note: String(vals.get("note")),
        },
      });
      if (!result.response.ok) value(result);
      await load(offset);
    });
  }
  function statistics(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const vals = new FormData(event.currentTarget);
    void perform(async () => setStats(value(await api.GET("/api/v1/moderation/analytics", {
      headers, params: { query: { start: atMoscowMidnight(String(vals.get("start"))), end: atMoscowMidnight(String(vals.get("end"))) } },
    }))));
  }
  return <main className={feedback.page} id="main-content" tabIndex={-1}>
    <header className={feedback.intro}><h1>Модерация</h1></header>
    <form className={styles.form} onSubmit={event => { event.preventDefault(); void perform(() => load(0)); }}>
      <label className={styles.field}>Ключ модератора<input type="password" autoComplete="off" required value={token}
        onChange={event => { setToken(event.target.value); setReports(undefined); setStats(undefined); setError(""); }} /></label>
      <label className={styles.field}>Статус обращения<select aria-label="Статус обращения" value={status} onChange={event => setStatus(event.target.value as typeof status)}>
        <option value="pending">Ожидают проверки</option><option value="accepted">Приняты</option>
        <option value="rejected">Отклонены</option><option value="all">Все</option></select></label>
      <button className={primary} disabled={busy}>Загрузить обращения</button>
    </form>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {reports && <section><h2>Обращения</h2>
      {!reports.length && <p>На этой странице обращений нет.</p>}
      {reports.map(report => <article className={styles.notice} key={report.id}>
        <h3>№{report.id} · {reportKinds[report.kind]}</h3>
        <p>{date(report.created_at)} мск</p><p className={styles.wrap}>{report.message}</p>
        {(report.organization || report.event) && <p>Запись каталога — {report.organization || report.event}</p>}
        {report.source_url && <a className={styles.link} href={report.source_url} target="_blank" rel="noopener noreferrer">Источник из обращения ↗</a>}
        {report.decision ? <p>{report.decision === "accepted" ? "Принято" : "Отклонено"} · {report.note}</p>
          : <form className={styles.form} onSubmit={event => decide(event, report.id)}>
            <label className={styles.field}>Решение<select aria-label="Решение" name="decision"><option value="accepted">Принять</option><option value="rejected">Отклонить</option></select></label>
            <label className={styles.field}>Комментарий модератора<textarea name="note" required minLength={3} maxLength={1000} /></label>
            <button className={primary} disabled={busy}>Сохранить решение</button>
          </form>}
      </article>)}
      <div className={styles.inline}>
        {offset > 0 && <button className={primary} disabled={busy} onClick={() => void perform(() => load(Math.max(0, offset - 12)))}>Предыдущая страница</button>}
        {reports.length === 12 && <button className={primary} disabled={busy} onClick={() => void perform(() => load(offset + 12))}>Следующая страница</button>}
      </div>
    </section>}
    <section className={styles.subsection}><h2>Аналитика</h2>
      <form className={styles.form} onSubmit={statistics}>
        <label className={styles.field}>Начало периода (мск)<input type="date" name="start" required /></label>
        <label className={styles.field}>Конец периода (мск, не включая дату)<input type="date" name="end" required /></label>
        <button className={primary} disabled={busy || !token}>Показать статистику</button>
      </form>
      {stats && <ul>{Object.entries({
        organization_view: "Просмотры клубов", event_view: "Просмотры мероприятий", search: "Поиск",
        filter: "Фильтры", recommendation_start: "Запуски подбора", recommendation_complete: "Завершения подбора",
        organizer_click: "Переходы к организаторам", registration_click: "Переходы к регистрации", feedback_submit: "Обращения",
      }).map(([key, label]) => <li key={key}>{label} — {stats.counts[key as keyof typeof stats.counts] ?? 0}</li>)}</ul>}
    </section>
  </main>;
}

