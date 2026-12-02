import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { useReducedMotion } from "motion/react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from "@/ui/campus-icons";
import home from "@/styles/home-page.module.css";
import { campusCovers } from "./campus-covers";
import { campusNews } from "./home-news";
import styles from "./home-news-feed.module.css";

const publishedDate = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "UTC", day: "numeric", month: "long",
});

const displayTime = 5500;
const newsCount = campusNews.length;
const canScroll = newsCount > 1;
const slides = canScroll ? [...campusNews.slice(-1), ...campusNews, ...campusNews.slice(0, 1)] : campusNews;

function cardStep(rail: HTMLOListElement) {
  const [first, second] = rail.children;
  return first && second ? second.getBoundingClientRect().left - first.getBoundingClientRect().left : 0;
}

function storyIndex(slideIndex: number) {
  return canScroll ? (slideIndex + newsCount - 1) % newsCount : slideIndex;
}

function recenterRail(rail: HTMLOListElement, step: number) {
  if (!step || !canScroll) return;
  if (rail.scrollLeft <= 1) rail.scrollLeft = newsCount * step;
  else if (rail.scrollLeft >= (newsCount + 1) * step - 1) rail.scrollLeft = step;
}

type RailDrag = { pointerId: number; x: number; y: number; left: number; step: number; moved: boolean };

export function HomeNewsFeed() {
  const railRef = useRef<HTMLOListElement>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  const animationFrame = useRef<number | null>(null);
  const elapsed = useRef(0);
  const scrollingUntil = useRef(0);
  const drag = useRef<RailDrag | null>(null);
  const suppressClick = useRef(false);
  const reducedMotion = useReducedMotion();
  const [paused, setPaused] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);

  useLayoutEffect(() => {
    const rail = railRef.current;
    if (rail && canScroll) rail.scrollLeft = cardStep(rail);
    return () => {
      if (animationFrame.current !== null) cancelAnimationFrame(animationFrame.current);
    };
  }, []);

  useEffect(() => {
    elapsed.current = 0;
    if (progressRef.current) progressRef.current.style.transform = "scaleX(0)";
  }, [activeIndex]);

  const settle = useCallback((rail: HTMLOListElement, target: number, step: number) => {
    if (animationFrame.current !== null) cancelAnimationFrame(animationFrame.current);
    const slide = Math.max(0, Math.min(newsCount + 1, target));
    const start = rail.scrollLeft;
    const distance = slide * step - start;
    rail.dataset.settling = "true";
    delete rail.dataset.dragging;

    const finish = () => {
      rail.scrollLeft = slide * step;
      recenterRail(rail, step);
      delete rail.dataset.settling;
      animationFrame.current = null;
      scrollingUntil.current = performance.now() + 180;
      setActiveIndex(storyIndex(slide));
    };

    if (reducedMotion || Math.abs(distance) < 1) {
      finish();
      return;
    }

    // Keep snap disabled until the animation lands, including when it lands on a loop copy.
    const duration = 320 + 520 * Math.sqrt(Math.min(1, Math.abs(distance) / step));
    const started = performance.now();
    const frame = (now: number) => {
      const progress = (now - started) / duration;
      if (progress >= 1) {
        finish();
        return;
      }
      const eased = (1 - Math.cos(Math.PI * Math.max(0, progress))) / 2;
      rail.scrollLeft = start + distance * eased;
      animationFrame.current = requestAnimationFrame(frame);
    };
    animationFrame.current = requestAnimationFrame(frame);
  }, [reducedMotion]);

  const move = useCallback((direction: number) => {
    const rail = railRef.current;
    if (!rail || drag.current?.moved) return;
    const step = cardStep(rail);
    if (!step) return;
    recenterRail(rail, step);
    settle(rail, Math.round(rail.scrollLeft / step) + direction, step);
  }, [settle]);

  useEffect(() => {
    const rail = railRef.current;
    const progress = progressRef.current;
    if (!rail || !progress || !canScroll || paused || reducedMotion) return;

    let frame = 0;
    let previousTime: number | undefined;
    const hover = window.matchMedia("(hover: hover)");

    const tick = (now: number) => {
      const delta = previousTime === undefined ? 0 : Math.min(now - previousTime, 100);
      previousTime = now;
      if (elapsed.current < displayTime && !document.hidden && !drag.current &&
          animationFrame.current === null && now >= scrollingUntil.current &&
          !rail.matches(":focus-within") && !(hover.matches && rail.matches(":hover"))) {
        elapsed.current = Math.min(elapsed.current + delta, displayTime);
        progress.style.transform = `scaleX(${elapsed.current / displayTime})`;
        if (elapsed.current === displayTime) move(1);
      }
      frame = requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      previousTime = undefined;
      if (entry && entry.intersectionRatio >= .55) frame = requestAnimationFrame(tick);
    }, { threshold: .55 });

    observer.observe(rail);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [move, paused, reducedMotion]);

  function startDrag(event: PointerEvent<HTMLOListElement>) {
    if (!event.isPrimary || event.button !== 0 || !canScroll) return;
    suppressClick.current = false;
    const rail = event.currentTarget;
    const step = cardStep(rail);
    if (step) drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY,
      left: rail.scrollLeft, step, moved: false };
  }

  function stopSettling(rail: HTMLOListElement) {
    if (animationFrame.current === null) return;
    cancelAnimationFrame(animationFrame.current);
    animationFrame.current = null;
    delete rail.dataset.settling;
  }

  function dragRail(event: PointerEvent<HTMLOListElement>) {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const rail = event.currentTarget;
    const distance = event.clientX - active.x;
    if (!active.moved) {
      const verticalDistance = Math.abs(event.clientY - active.y);
      if (verticalDistance > Math.max(8, Math.abs(distance))) {
        drag.current = null;
        return;
      }
      if (Math.abs(distance) < 8) return;
      active.moved = true;
      suppressClick.current = true;
      rail.setPointerCapture(event.pointerId);
      rail.dataset.dragging = "true";
      stopSettling(rail);
      recenterRail(rail, active.step);
      active.left = rail.scrollLeft;
    }
    const offset = Math.max(-active.step, Math.min(active.step, distance));
    rail.scrollLeft = active.left - offset;
  }

  function finishDrag(event: PointerEvent<HTMLOListElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    const { moved, left, step, x } = drag.current;
    drag.current = null;
    if (!moved) return;
    const distance = x - event.clientX;
    const threshold = Math.min(step * .24, 120);
    const start = Math.round(left / step);
    const target = event.type === "pointerup" && Math.abs(distance) >= threshold
      ? start + Math.sign(distance) : start;
    settle(event.currentTarget, target, step);
  }

  const formatCount = (value: number) => String(value).padStart(2, "0");

  return <section className={styles.feed} id="event-feed" aria-labelledby="news-feed-title">
    <h2 className={home.sectionTitle} id="news-feed-title">Лента новостей</h2>
    {newsCount ? <div className={styles.banner}>
      {canScroll && <div className={styles.controls} role="group" aria-label="Управление лентой новостей">
        {!reducedMotion && <button type="button" aria-label={paused ? "Запустить прокрутку" : "Приостановить прокрутку"}
          aria-controls="news-feed-slides" onClick={() => setPaused(!paused)}>
          {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
        </button>}
        <div className={styles.navigation}>
          <button type="button" aria-label="Предыдущая новость" aria-controls="news-feed-slides" onClick={() => move(-1)}>
            <ChevronLeft size={17} aria-hidden="true" />
          </button>
          <span className={styles.counter} role="group" aria-label={`Новость ${activeIndex + 1} из ${newsCount}`}>
            <span aria-hidden="true">{formatCount(activeIndex + 1)}</span>
            <span className={styles.progress} aria-hidden="true"><span ref={progressRef} /></span>
            <span aria-hidden="true">{formatCount(newsCount)}</span>
          </span>
          <button type="button" aria-label="Следующая новость" aria-controls="news-feed-slides" onClick={() => move(1)}>
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </div>
      </div>}
      <ol className={styles.rail} id="news-feed-slides" role="list" ref={railRef} data-scrollable={canScroll || undefined}
        onScroll={({ currentTarget: rail }) => {
          scrollingUntil.current = performance.now() + 180;
          if (animationFrame.current !== null || drag.current?.moved) return;
          const step = cardStep(rail);
          if (step) setActiveIndex(storyIndex(Math.round(rail.scrollLeft / step)));
        }}
        onScrollEnd={({ currentTarget: rail }) => {
          if (animationFrame.current === null && !drag.current?.moved) recenterRail(rail, cardStep(rail));
        }}
        onWheel={event => {
          if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) stopSettling(event.currentTarget);
        }}
        onPointerDown={startDrag} onPointerMove={dragRail} onPointerUp={finishDrag} onPointerCancel={finishDrag}
        onLostPointerCapture={event => {
          if (event.target === event.currentTarget) finishDrag(event);
        }} onPointerLeave={event => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) finishDrag(event);
        }}
        onClickCapture={event => {
          if (!suppressClick.current || !event.detail) return;
          event.preventDefault();
          event.stopPropagation();
          suppressClick.current = false;
        }}
        onDragStart={event => event.preventDefault()}>
        {slides.map((item, index) => {
          const repeated = canScroll && (index === 0 || index === slides.length - 1);
          const titleId = `home-news-${item.id}${repeated ? "-repeat" : ""}`;
          return <li className={styles.tile} key={titleId} aria-hidden={repeated || undefined}>
            <a className={styles.card} href={item.url} aria-labelledby={titleId} tabIndex={repeated ? -1 : undefined}
              onFocus={({ currentTarget: card }) => {
                if (!card.matches(":focus-visible")) return;
                const rail = railRef.current;
                if (rail) stopSettling(rail);
                card.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
              }}>
              <img className={styles.cover} src={campusCovers[storyIndex(index) % campusCovers.length]}
                width="500" height="200" loading="lazy" decoding="async" alt="" />
              <div className={styles.content}>
                <div className={styles.meta}>
                  <time dateTime={item.publishedOn}>{publishedDate.format(new Date(item.publishedOn))}</time>
                  <span>{item.source}</span>
                </div>
                <h3 id={titleId}>{item.title}</h3>
                <p className={styles.summary}>{item.summary}</p>
                <div className={styles.footer}>
                  <span className={styles.more} aria-hidden="true">Читать новость <ArrowUpRight size={17} /></span>
                </div>
              </div>
            </a>
          </li>;
        })}
      </ol>
    </div> : <p className={styles.empty}>Пока нет опубликованных новостей.</p>}
  </section>;
}
