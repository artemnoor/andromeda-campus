import { useEffect, useRef, useState } from "react";
import { Link, useLoaderData, useNavigate } from "react-router";
import { api, includeDemo, track, value } from "@/api";
import { dimensions, questions, toggleAnswer, type Responses } from "@/features/recommendation";
import steps from "@/styles/prof-test.module.css";
import styles from "@/ui/campus.module.css";

const lastResultKey = "andromeda-campus-recommendation";
export async function clientLoader({ request }: { request: Request }) {
  const id = new URL(request.url).searchParams.get("edit");
  const [options, previous] = await Promise.all([
    api.GET("/api/v1/recommendations/options", { signal: request.signal }).then(value),
    id ? api.GET("/api/v1/recommendations/{session_id}", {
      params: { path: { session_id: id }, query: { include_demo: includeDemo } }, signal: request.signal,
    }).then(value) : null,
  ]);
  let last: string | null = null;
  try { last = localStorage.getItem(lastResultKey); } catch { /* Optional local history. */ }
  return { options, previous, last };
}

export default function Discover() {
  const { options, previous, last } = useLoaderData<typeof clientLoader>();
  const navigate = useNavigate();
  const [started, setStarted] = useState(Boolean(previous));
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Responses>(previous?.answers ?? {});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const dimension = dimensions[step] ?? "interests";
  const final = step === dimensions.length - 1;
  useEffect(() => {
    if (started) heading.current?.focus({ preventScroll: true });
  }, [started, step]);

  async function showResults() {
    setPending(true);
    setError("");
    try {
      const result = value(await api.POST("/api/v1/recommendations", {
        params: { query: { include_demo: includeDemo } }, body: { answers },
      }));
      try { localStorage.setItem(lastResultKey, result.id); } catch { /* Optional local history. */ }
      await navigate(`/discover/${result.id}`);
    } catch (failure) { setError(failure instanceof Response ? await failure.text() : "Не удалось получить результаты."); }
    finally { setPending(false); }
  }
  return <main className={steps.page} id="main-content" tabIndex={-1}><div className={steps.main}>
    <header className={steps.intro}><h1 className={steps.title}>Подбор по интересам</h1>
      <p className={steps.sourceNote}>Выбери, чем хочешь заниматься. Покажем подходящие клубы и объясним, почему они попали в список.</p></header>
    {!started ? <div className={styles.inline}>
      <button className={`${steps.button} ${steps.buttonBlue}`} onClick={() => { track("recommendation_start"); setStarted(true); }}>Начать подбор</button>
      {last && <Link className={`${steps.button} ${steps.buttonSecondary}`} to={`/discover/${last}`}>Последние результаты</Link>}
    </div> : <section aria-labelledby="question">
      <div className={steps.progressHead}><p className={steps.stepCount}>Шаг {step + 1} <span>из {dimensions.length}</span></p>
        <button className={steps.restartLink} type="button" disabled={pending} onClick={() => { setAnswers({}); setStep(0); setError(""); }}>Начать заново</button>
      </div>
      <div className={steps.progressTrack} role="progressbar" aria-label="Прогресс подбора" aria-valuenow={step + 1} aria-valuemax={dimensions.length}><span style={{ width: `${100 * (step + 1) / dimensions.length}%` }} /></div>
      <div className={steps.question} key={dimension}>
        <div className={steps.questionHeading}><h2 id="question" ref={heading} tabIndex={-1}>{questions[dimension]}</h2><p>Можно выбрать несколько вариантов или пропустить вопрос.</p></div>
        <div className={steps.choiceGrid}>{options.filter(option => option.dimension === dimension).map(option =>
          <button type="button" className={`${steps.choiceCard} ${steps.choiceCardCompact}`} key={option.slug}
            aria-label={option.label} aria-pressed={answers[dimension]?.includes(option.slug) ?? false} disabled={pending}
            onClick={() => setAnswers(current => toggleAnswer(current, dimension, option.slug))}><strong>{option.label}</strong></button>)}</div>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <div className={steps.controls}>
        <button className={`${steps.button} ${steps.buttonSecondary}`} type="button" disabled={step === 0 || pending} onClick={() => setStep(step - 1)}>Назад</button>
        {!final && <button className={`${steps.button} ${steps.buttonSecondary}`} type="button"
          disabled={pending} onClick={() => setStep(step + 1)}>Дальше</button>}
        {(final || Object.keys(answers).length > 0) && <button className={`${steps.button} ${steps.buttonBlue}`} type="button"
          disabled={pending || !Object.keys(answers).length} onClick={() => void showResults()}>
          {pending ? "Подбираем…" : "Показать результаты"}</button>}
      </div>
      {final && !Object.keys(answers).length && <p className={steps.sourceNote}>Выбери хотя бы один вариант ответа.</p>}
    </section>}
  </div></main>;
}

