import { useSyncExternalStore } from "react";
import { Link } from "react-router";
import { Bookmark } from "@/ui/campus-icons";
import { clubLogoSource } from "@/features/club-logo";
import type { DTO } from "@/api";
import catalog from "@/styles/programs.module.css";
import styles from "./campus.module.css";
import cards from "./catalog-cards.module.css";

export const formats = { onsite: "Очно", online: "Онлайн", hybrid: "Смешанный" };
export const recruitment = { open: "Набор открыт", closed: "Набор закрыт", planned: "Набор планируется", unknown: "Набор не уточнён" };
export const registration = { open: "Регистрация открыта", closed: "Регистрация закрыта",
  planned: "Регистрация планируется", unknown: "Регистрация не уточнена", not_required: "Без регистрации" };
export const date = (value: string) => new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "long", timeStyle: "short", timeZone: "Europe/Moscow",
}).format(new Date(value));

const cardDate = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric", month: "long", timeZone: "Europe/Moscow",
});
const cardTime = new Intl.DateTimeFormat("ru-RU", {
  hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow",
});

function EventCardDate({ start, end }: { start: string; end: string | null }) {
  const first = new Date(start);
  const last = end ? new Date(end) : null;
  const day = cardDate.format(first);
  const startsAt = `${cardTime.format(first)} мск`;
  const title = `${date(start)} мск`;

  if (last && last > first && cardDate.format(last) !== day && end) {
    return <span className={cards.eventDate} title={`${title} — ${date(end)} мск`}>
      {cardDate.formatRange(first, last)} · <time dateTime={start}>{startsAt}</time>
    </span>;
  }

  return <time className={cards.eventDate} dateTime={start} title={title}>{day} · {startsAt}</time>;
}

const key = "andromeda-campus-favorites";
const change = "campus-favorites-change";
function subscribe(callback: () => void) {
  window.addEventListener(change, callback);
  window.addEventListener("storage", callback);
  return () => { window.removeEventListener(change, callback); window.removeEventListener("storage", callback); };
}
function snapshot() {
  try { return localStorage.getItem(key) ?? "[]"; } catch { return "[]"; }
}
export function useFavorites(): string[] {
  const stored = useSyncExternalStore(subscribe, snapshot, () => "[]");
  try {
    const raw: unknown = JSON.parse(stored);
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch { return []; }
}
export function Favorite({ slug, name, event = false }: { slug: string; name: string; event?: boolean }) {
  const entry = event ? "event:" + slug : slug;
  const favorites = useFavorites();
  const active = favorites.includes(entry);
  return <button aria-pressed={active} aria-label={name + " в избранном"} title={active ? "Убрать из избранного" : "В избранное"}
    className={catalog.cardAction} onClick={() => {
      try {
        localStorage.setItem(key, JSON.stringify(active ? favorites.filter(item => item !== entry) : [...favorites, entry]));
        window.dispatchEvent(new Event(change));
      } catch { /* Browser storage is unavailable. */ }
    }}><Bookmark size={16} fill={active ? "currentColor" : "none"} aria-hidden="true" /></button>;
}
function CardCover({ src }: { src: string }) {
  return <img className={cards.cover} src={src} width={600} height={260} alt="" loading="lazy" decoding="async" />;
}

export function ClubLogo({ slug, src }: { slug: string; src: string | null | undefined }) {
  const logo = clubLogoSource(slug, src);
  if (!logo) return null;
  return <div className={cards.clubLogo} aria-hidden="true">
    <img src={logo} alt="" width={128} height={128} loading="lazy" decoding="async" />
  </div>;
}

export function OrganizationCard({ item, children, directory = false, returnTo }: {
  item: DTO["Organization"]; children?: React.ReactNode; directory?: boolean; returnTo?: string;
}) {
  const cover = directory ? null : item.image_url;
  return <article className={directory ? cards.directoryCard : cover ? cards.illustrated : catalog.programCard}>
    {cover && <CardCover src={cover} />}
    <div className={cover ? `${catalog.cardTop} ${cards.meta}` : catalog.cardTop}><div className={styles.inline}>
      {item.categories.map(category => <span className={cover ? cards.kicker : catalog.programCode} key={category.slug}>{category.name}</span>)}
      {item.first_visit && <span className={catalog.programCode}>Можно прийти впервые</span>}
      {item.demo && <span className={catalog.programCode}>Демо</span>}
    </div><Favorite slug={item.slug} name={item.name} /></div>
    <div className={directory || cover ? cards.body : catalog.programSummary}>
      <div className={directory ? cards.clubIdentity : undefined}>
        <h3 className={directory || cover ? cards.title : catalog.programTitle}>{item.name}</h3>
        {directory && <ClubLogo slug={item.slug} src={item.logo_url} />}
      </div>
      <p className={styles.cardSummary}>{item.summary}</p>{children}</div>
    <div className={`${styles.cardFoot} ${styles.inline} ${cover ? cards.footer : ""}`}>
      <Link viewTransition className={catalog.detailsButton} state={{ returnTo }} to={`/organizations/${item.slug}`}>Подробнее</Link>
      <span className={catalog.factValue}>{recruitment[item.recruitment]}{item.format ? ` · ${formats[item.format]}` : ""}</span>
    </div>
  </article>;
}
export function EventCard({ item, cover, returnTo }: { item: DTO["Event"]; cover?: string | undefined; returnTo?: string }) {
  return <article className={cover ? cards.illustrated : catalog.programCard}>
    {cover && <CardCover src={cover} />}
    <div className={cover ? `${styles.inline} ${cards.meta} ${cards.eventMeta}` : styles.inline}>
      {cover ? <EventCardDate start={item.starts_at} end={item.ends_at} />
        : <time className={catalog.programCode} dateTime={item.starts_at}>{date(item.starts_at)} мск</time>}
      {item.demo && <span className={catalog.programCode}>Демо</span>}
      {item.state !== "scheduled" && <span className={catalog.programCode}>{item.state === "cancelled" ? "Отменено" : "Перенесено"}</span>}
      <Favorite slug={item.slug} name={item.name} event />
    </div>
    <div className={cover ? cards.body : catalog.programSummary}><h3 className={cover ? cards.title : catalog.programTitle}>{item.name}</h3>
      <p className={styles.cardSummary}>{item.summary}</p></div>
    <div className={`${styles.cardFoot} ${styles.inline} ${cover ? cards.footer : ""}`}>
      <Link viewTransition className={catalog.detailsButton} state={{ returnTo }} to={`/events/${item.slug}`}>О мероприятии</Link>
      <span className={catalog.factValue}>{item.location ?? item.organizers.map(org => org.name).join(", ")}</span></div>
  </article>;
}



