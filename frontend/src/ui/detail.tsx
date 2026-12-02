import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { track, type DTO } from "@/api";
import { date } from "./catalog-cards";
import { CampusHero } from "./campus-editorial";
import editorial from "./campus-editorial.module.css";
import detail from "@/styles/program-detail.module.css";
import styles from "./campus.module.css";

export function Viewed({ kind, slug }: { kind: "event_view" | "organization_view"; slug: string }) {
  useEffect(() => track(kind), [kind, slug]);
  return null;
}
export function Detail({ title, parent, demo, summary, image, contain, actions, children }: {
  title: string; parent: "/organizations" | "/events"; demo: boolean; summary: string; children: ReactNode;
  image: string; contain?: boolean; actions?: ReactNode;
}) {
  const state: unknown = useLocation().state;
  const returnTo = state && typeof state === "object" && "returnTo" in state
    && typeof state.returnTo === "string"
    && (state.returnTo.startsWith(parent + "?") || state.returnTo === parent + "#campus-catalog"
      || (parent === "/organizations" &&
        /^\/organizations\/categories\/(?:[a-z0-9-]+|~other)(?:\?[^#]*)?#category-clubs$/.test(state.returnTo)))
    ? state.returnTo : parent;
  return <main className={detail.page} id="main-content" tabIndex={-1}>
    <div className={editorial.frame}>
      <Link viewTransition to={returnTo} className={`${styles.link} ${editorial.back}`}>
        {parent === "/events" ? "← Мероприятия" :
          returnTo.startsWith("/organizations/categories/") ? "← К направлению" : "← Клубы"}
      </Link>
      <CampusHero title={title} summary={summary} image={image} contain={contain}>
        {actions}
        {demo && <span className={editorial.demo}>Демонстрационная запись</span>}
      </CampusHero>
      <div className={editorial.content}>{children}</div>
    </div>
  </main>;
}
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return <dl className={editorial.facts}>{items.map(([label, val]) =>
    val != null && val !== "" && <div key={label}><dt>{label}</dt><dd>{val}</dd></div>)}</dl>;
}

export function External({ href, children, action, variant = "text" }: {
  href: string; children: ReactNode; action?: "organizer_click" | "registration_click" | undefined;
  variant?: "text" | "primary" | "secondary";
}) {
  return <a href={href} target="_blank" rel="noopener noreferrer"
    className={variant === "text" ? styles.link : editorial[variant]} onClick={() => action && track(action)}>
    {children}{variant === "text" && " ↗"}
  </a>;
}
export function Sources({ items, checked }: { items: DTO["Source"][]; checked: string | null }) {
  return <section className={detail.section}><div className={detail.sectionHeading}><h2>Источники и актуальность</h2></div>
    {items.length ? <ul className={styles.stack}>{items.map(item =>
      <li key={item.name}>{item.url ? <External href={item.url}>{item.name}</External> : item.name}
        {item.verified_at && <span> · проверено {date(item.verified_at)} мск</span>}</li>)}</ul>
      : <p className={styles.copy}>Сведения об источниках отсутствуют.</p>}
    <p className={styles.copy}>Последняя проверка — {checked ? date(checked) + " мск" : "дата неизвестна"}.</p>
  </section>;
}


