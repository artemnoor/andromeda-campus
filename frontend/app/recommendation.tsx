import { Link, useLoaderData } from "react-router";
import { api, includeDemo, value } from "@/api";
import { EventCard, OrganizationCard } from "@/ui/catalog-cards";
import steps from "@/styles/prof-test.module.css";
import catalog from "@/styles/programs.module.css";
import styles from "@/ui/campus.module.css";

export async function clientLoader({ request, params }: { request: Request; params: { id?: string } }) {
  if (!params.id) throw new Response(null, { status: 404 });
  return api.GET("/api/v1/recommendations/{session_id}",
    { params: { path: { session_id: params.id }, query: { include_demo: includeDemo } }, signal: request.signal }).then(value);
}

export default function Recommendation() {
  const result = useLoaderData<typeof clientLoader>();
  return <main className={steps.page} id="main-content" tabIndex={-1}><div className={steps.main}>
    <header className={steps.intro}><h1 className={steps.title}>Результаты подбора</h1>
      <p className={steps.sourceNote}>Клубы выше в списке, если их профиль совпал с большим числом значимых для подбора ответов.</p>
    </header>
    <div className={styles.inline}>
      <Link className={`${steps.button} ${steps.buttonSecondary}`} to={`/discover?edit=${result.id}`}>Изменить ответы</Link>
      <Link className={`${steps.button} ${steps.buttonSecondary}`} to="/organizations">Открыть каталог клубов</Link>
    </div>
    {result.matches.length ? <div className={catalog.grid}>{result.matches.map(match =>
      <OrganizationCard key={match.organization.slug} item={match.organization}>
        <div><strong>Почему подходит</strong><ul className={styles.copy}>{match.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul></div>
      </OrganizationCard>)}</div> : <p className={styles.notice}>Совпадений пока нет. Измени ответы или открой каталог.</p>}
    {result.upcoming_events.length > 0 && <section className={styles.subsection}>
      <h2 className={catalog.sectionTitle}>Ближайшие события этих клубов</h2>
      <div className={catalog.grid}>{result.upcoming_events.map(item => <EventCard key={item.slug} item={item} />)}</div>
    </section>}
  </div></main>;
}

