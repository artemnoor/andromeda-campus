import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { api, value, type DTO } from "@/api";
import feedback from "@/styles/feedback.module.css";
import buttons from "@/styles/prof-test.module.css";
import styles from "@/ui/campus.module.css";

export const reportKinds: Record<DTO["Report"]["kind"], string> = {
  error: "Ошибка в данных", organization: "Предложить клуб", event: "Предложить мероприятие",
  outdated: "Устаревшие сведения", broken_link: "Неработающая ссылка",
};

export default function Feedback() {
  const [params] = useSearchParams();
  const clubUpdate = params.get("intent") === "club-update" && Boolean(params.get("organization"));
  const [pending, setPending] = useState(false);
  const [receipt, setReceipt] = useState<number>();
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body: DTO["Report"] = {
      message: String(form.get("message")), kind: String(form.get("kind")) as DTO["Report"]["kind"],
      source_url: String(form.get("source") || "") || null,
      organization: params.get("organization"), event: params.get("event"),
    };
    setPending(true);
    setError("");
    try { setReceipt(value(await api.POST("/api/v1/feedback", { body })).id); }
    catch (failure) { setError(failure instanceof Response ? await failure.text() : "Связь с сервером потеряна."); }
    finally { setPending(false); }
  }
  return <main className={feedback.page} id="main-content" tabIndex={-1}>
    <header className={feedback.intro}><h1>{clubUpdate ? "Обновление карточки клуба" : "Обратная связь"}</h1>
      <p className={feedback.description}>{clubUpdate
        ? "Расскажи, как вступить в клуб или прийти на первую встречу. Модератор проверит сведения перед публикацией."
        : "Нашёл ошибку в каталоге? Напиши, что исправить. Здесь же можно предложить клуб или мероприятие."}</p></header>
    {receipt === undefined ? <form className={styles.form} onSubmit={submit}>
      {clubUpdate ? <input type="hidden" name="kind" value="outdated" /> : <label className={styles.field}>Тип обращения<select name="kind" defaultValue={params.get("intent") === "suggest-event" ? "event" : undefined}>
        {Object.entries(reportKinds).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select></label>}
      <label className={styles.field}>{clubUpdate ? "Набор, ближайшая встреча или контакт" : "Что нужно изменить?"}
        <textarea name="message" rows={5} required minLength={10} maxLength={2000} /></label>
      <label className={styles.field}>Ссылка на источник, если есть<input name="source" type="url" maxLength={2048} /></label>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <button className={`${buttons.button} ${buttons.buttonSecondary}`} disabled={pending}>{pending ? "Отправляем…" : "Отправить"}</button>
    </form> : <section className={feedback.note} role="status"><h2>Обращение №{receipt} отправлено</h2>
      <p>Модератор проверит сведения.</p>
      <button className={`${buttons.button} ${buttons.buttonSecondary}`} onClick={() => setReceipt(undefined)}>Обратиться снова</button>
    </section>}
  </main>;
}

