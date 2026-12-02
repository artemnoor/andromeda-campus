import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ArrowDown, ArrowLeft, ArrowRight, CalendarDays, List } from "@/ui/campus-icons";
import { api, includeDemo, value, type DTO } from "@/api";
import { campusCovers } from "./campus-covers";
import home from "@/styles/home-page.module.css";
import styles from "./home-calendar.module.css";

type CampusEvent = DTO["Event"];
type View = "month" | "week";

const zone = "Europe/Moscow";
const moscowDay = new Intl.DateTimeFormat("sv-SE", { timeZone: zone, dateStyle: "short" });
const eventTime = new Intl.DateTimeFormat("ru-RU", { timeZone: zone, hour: "2-digit", minute: "2-digit" });
const monthName = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", month: "long" });
const dayLabel = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", day: "numeric", month: "long" });
const fullDay = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", dateStyle: "full" });
const weekdays = [["Пн", "Понедельник"], ["Вт", "Вторник"], ["Ср", "Среда"], ["Чт", "Четверг"],
  ["Пт", "Пятница"], ["Сб", "Суббота"], ["Вс", "Воскресенье"]];
const states = { scheduled: "", cancelled: "Отменено", postponed: "Перенесено" };

const dateAt = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day));
const moveDay = (date: Date, count: number) => dateAt(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + count);
const dayKey = (date: Date) => date.toISOString().slice(0, 10);
const monday = (date: Date) => moveDay(date, -((date.getUTCDay() + 6) % 7));
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function moveMonth(date: Date, offset: number) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + offset;
  return dateAt(year, month, Math.min(date.getUTCDate(), dateAt(year, month + 1, 0).getUTCDate()));
}

async function loadCalendar(signal: AbortSignal) {
  const limit = 100;
  const items = new Map<string, CampusEvent>();
  for (let offset = 0; ; offset += limit) {
    const page = value(await api.GET("/api/v1/events", {
      params: { query: { scope: "all", sort: "date", include_demo: includeDemo, limit, offset } },
      signal,
    }));
    for (const event of page.items) items.set(event.slug, event);
    if (!page.items.length || offset + page.items.length >= page.total) break;
  }
  return [...items.values()];
}

function EventEntry({ item, day, color, illustrated = false }: {
  item: CampusEvent; day: string; color: number; illustrated?: boolean;
}) {
  const startsAt = new Date(item.starts_at);
  const sameDay = moscowDay.format(startsAt) === day;
  const time = sameDay ? eventTime.format(startsAt) : "Продолжается";
  const status = states[item.state];
  const organizer = item.organizers[0];
  const Name = illustrated ? "h4" : "span";
  const label = <>
    <Name className={styles.eventName}>{item.name}</Name>
    {status && <span className={styles.status}>{status}</span>}
  </>;

  return <Link className={illustrated ? styles.eventCard : styles.event} data-color={color}
    data-changed={Boolean(status) || undefined} to={`/events/${item.slug}`}
    title={`${item.name} · ${time}${status ? " · " + status : ""}`}>
    {illustrated ? <>
      <img className={styles.cover} src={campusCovers[color % campusCovers.length]} alt="" loading="lazy" decoding="async" />
      <div className={styles.cardContent}>
        <div className={styles.cardMeta}>
          {sameDay ? <time dateTime={item.starts_at}>{time}</time> : <span>{time}</span>}
          {item.demo && <span>Демо</span>}
          {organizer && <span className={styles.badge} title={organizer.name} aria-label={organizer.name}>
            {organizer.name.split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase()}
          </span>}
        </div>
        {label}
      </div>
    </> : label}
  </Link>;
}

export function HomeCalendar() {
  const [today] = useState(() => new Date(moscowDay.format(new Date()) + "T00:00:00Z"));
  const [{ date: selected, direction }, setSelection] = useState<{ date: Date; direction: number }>({
    date: today, direction: 0,
  });
  const calendarPage = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>("month");
  const [filter, setFilter] = useState<string>();
  const [items, setItems] = useState<CampusEvent[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (window.location.hash === "#calendar") {
      document.getElementById("calendar")?.scrollIntoView();
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadCalendar(controller.signal).then(result => {
      if (!controller.signal.aborted) setItems(result);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [attempt]);

  useLayoutEffect(() => {
    const page = calendarPage.current;
    if (!page || !direction || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const animation = page.animate([
      { opacity: 0.6, transform: `translateX(${direction * 20}px)` },
      { opacity: 1, transform: "translateX(0)" },
    ], { duration: 260, easing: "cubic-bezier(0.2, 0.7, 0.25, 1)" });
    return () => animation.cancel();
  }, [selected, direction]);

  const selectedKey = dayKey(selected);
  const todayKey = dayKey(today);
  const year = selected.getUTCFullYear();
  const month = selected.getUTCMonth();
  const firstOfMonth = dateAt(year, month, 1);
  const lastOfMonth = dateAt(year, month + 1, 0);
  const first = monday(view === "month" ? firstOfMonth : selected);
  const last = moveDay(monday(view === "month" ? lastOfMonth : selected), 6);
  const periodStart = dayKey(view === "month" ? firstOfMonth : first);
  const periodEnd = dayKey(view === "month" ? lastOfMonth : last);
  const days = [];
  for (let day = first; day <= last; day = moveDay(day, 1)) days.push(day);

  const organizers = new Map<string, { slug: string; name: string; count: number }>();
  const scheduled = (items ?? []).flatMap(item => {
    const start = new Date(item.starts_at);
    const end = item.ends_at ? new Date(item.ends_at) : start;
    const from = moscowDay.format(start);
    const to = item.state === "scheduled" && end > start ? moscowDay.format(end.getTime() - 1) : from;
    if (from > periodEnd || to < periodStart) return [];
    for (const org of item.organizers) {
      organizers.set(org.slug, { ...org, count: (organizers.get(org.slug)?.count ?? 0) + 1 });
    }
    return [{ item, from, to }];
  });
  const featured = [...organizers.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ru")).slice(0, 4);
  const visible = filter ? scheduled.filter(({ item }) => item.organizers.some(org => org.slug === filter)) : scheduled;
  const eventsOn = (key: string) => visible.filter(({ from, to }) => from <= key && key <= to);
  const colorOf = (item: CampusEvent) => {
    const index = featured.findIndex(org => item.organizers.some(candidate => candidate.slug === org.slug));
    return index < 0 ? 4 : index;
  };
  const selectedEvents = view === "month" ? eventsOn(selectedKey) : [];
  const weekLabel = dayLabel.formatRange(first, last);
  const monthLabel = `${capitalize(monthName.format(selected))} ${year}`;
  const period = view === "month" ? monthLabel : weekLabel;

  function changeView(next: View) {
    setView(next);
    if (direction) setSelection({ date: selected, direction: 0 });
  }

  return <section className={styles.section} id="calendar" aria-labelledby="calendar-title">
    <h2 className={home.sectionTitle} id="calendar-title">Календарь мероприятий</h2>
    <div className={styles.calendar} data-view={view}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarTop}>
          <label className={styles.monthPicker}>
            <span aria-hidden="true">{monthLabel} <ArrowDown size={16} /></span>
            <select aria-label={`Месяц календаря, ${year}`} value={month}
              onChange={event => setSelection({ date: dateAt(year, Number(event.currentTarget.value), 1), direction: 0 })}>
              {Array.from({ length: 12 }, (_, index) =>
                <option key={index} value={index}>{capitalize(monthName.format(dateAt(year, index, 1)))}</option>)}
            </select>
          </label>
          <div className={styles.switch} role="group" aria-label="Вид календаря">
            <button type="button" aria-pressed={view === "month"} onClick={() => changeView("month")}>
              <CalendarDays size={17} aria-hidden="true" /> Месяц
            </button>
            <button type="button" aria-pressed={view === "week"} onClick={() => changeView("week")}>
              <List size={17} aria-hidden="true" /> Неделя
            </button>
          </div>
          <div className={styles.navigation} role="group" aria-label="Перейти к другому периоду">
            {([-1, 1] as const).map(direction => {
              const previous = direction < 0;
              const label = view === "month"
                ? previous ? "Предыдущий месяц" : "Следующий месяц"
                : previous ? "Предыдущая неделя" : "Следующая неделя";
              const Arrow = previous ? ArrowLeft : ArrowRight;
              return <button type="button" key={direction} className={styles.arrow} aria-label={label}
                onClick={() => setSelection(({ date }) => ({
                  date: view === "month" ? moveMonth(date, direction) : moveDay(date, direction * 7),
                  direction,
                }))}>
                <Arrow size={19} aria-hidden="true" />
              </button>;
            })}
          </div>
        </div>
        {view === "week" && <div className={styles.range}>{weekLabel}</div>}
      </div>

      {(featured.length > 0 || filter) && <aside className={styles.sidebar} aria-labelledby="calendar-organizers-title">
        <h3 id="calendar-organizers-title">Мероприятия от:</h3>
        {featured.length > 0 && <div className={styles.organizers}>
          {featured.map((org, index) => <button type="button" key={org.slug} data-color={index} aria-pressed={filter === org.slug}
            aria-label={`${org.name}, мероприятий: ${org.count}`} onClick={() => setFilter(filter === org.slug ? undefined : org.slug)}>
            <strong>{org.count}</strong><span>{org.name}</span>
          </button>)}
        </div>}
        {filter && <button className={styles.reset} type="button" onClick={() => setFilter(undefined)}>Все организаторы</button>}
      </aside>}

      <div className={styles.body}>
        <p className={items ? styles.announcement : styles.notice} role="status">
          {failed ? "Не удалось загрузить мероприятия." : items ? period : "Загружаем мероприятия…"}
        </p>
        {failed && <button className={styles.reset} type="button" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>
          Повторить загрузку
        </button>}
        <div className={styles.weekdays} aria-hidden="true">
          {weekdays.map(([short]) => <span key={short}>{short}</span>)}
        </div>
        <div className={styles.pageClip}>
          <div ref={calendarPage}>
            <ol className={styles.days} aria-label={period} role="list">
              {days.map((day, index) => {
                const key = dayKey(day);
                const outside = view === "month" && day.getUTCMonth() !== month;
                const events = outside ? [] : eventsOn(key);
                const selectedDay = key === selectedKey;
                return <li key={key} className={styles.day} data-outside={outside || undefined}
                  data-current={key === todayKey || undefined}>
                  {view === "month" ? <>
                    <time className={styles.dayNumber} dateTime={key} aria-label={fullDay.format(day)}>{day.getUTCDate()}</time>
                    {!outside && <button type="button" className={styles.dayButton} aria-pressed={selectedDay}
                      aria-current={key === todayKey ? "date" : undefined}
                      aria-label={`${fullDay.format(day)}, мероприятий: ${events.length}`} onClick={() => setSelection({ date: day, direction: 0 })}>
                      {day.getUTCDate()}
                      {events.length > 0 && <span className={styles.marker} data-color={colorOf(events[0]!.item)} />}
                    </button>}
                  </> : <h3 className={styles.weekDate}>
                    <abbr title={weekdays[index]![1]}>{weekdays[index]![0]}</abbr>
                    <time dateTime={key} aria-current={key === todayKey ? "date" : undefined}>{dayLabel.format(day)}</time>
                  </h3>}
                  {events.length > 0 && <ul className={styles.dayEvents} role="list">
                    {events.map(({ item }) => <li key={item.slug}>
                      <EventEntry item={item} day={key} color={colorOf(item)} illustrated={view === "week"} />
                    </li>)}
                  </ul>}
                </li>;
              })}
            </ol>
            {view === "month" && <div className={styles.mobileAgenda}>
              <h3>{capitalize(fullDay.format(selected))}</h3>
              <ul role="list">
                {selectedEvents.map(({ item }) => <li key={item.slug}>
                  <EventEntry item={item} day={selectedKey} color={colorOf(item)} illustrated />
                </li>)}
              </ul>
              {items && !selectedEvents.length && <p>На этот день мероприятий нет.</p>}
            </div>}
          </div>
        </div>
      </div>
    </div>
  </section>;
}
