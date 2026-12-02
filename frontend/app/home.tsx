import { useEffect, useRef } from "react";
import { Link, useLoaderData } from "react-router";
import { useInView, useReducedMotion } from "motion/react";
import { loadAllClubs, taxonomy } from "@/api";
import { HomeNewsFeed } from "@/features/home-news-feed";
import { clubLogoSource } from "@/features/club-logo";
import { HomeCalendar } from "@/features/home-calendar";
import { HomeClubs } from "@/features/home-clubs";
import { ArrowUpRight } from "@/ui/campus-icons";
import { RotatingText } from "@/ui/rotating-text";
import home from "@/styles/home-page.module.css";

const featuredClubs = [
  { slug: "formula-student-bmstu", label: "Формула Студент", photo: "formula-student-bmstu-3.webp" },
  { slug: "legion-dance-family", label: "Legion Dance", photo: "legion-dance-family-5.webp" },
  { slug: "bauman-active-sports", label: "Bauman Active Sports", photo: "bauman-active-sports-2.webp" },
];

export async function clientLoader({ request }: { request: Request }) {
  const signal = request.signal;
  const [allOrgs, terms] = await Promise.all([
    loadAllClubs({}, signal),
    taxonomy(signal),
  ]);
  const clubLogos = allOrgs.items.flatMap(({ slug, name, logo_url }) => {
    const src = clubLogoSource(slug, logo_url);
    return src ? [{ slug, name, src }] : [];
  });
  return { clubLogos, allOrgs, terms };
}

function ClubLogoMarquee({ logos }: { logos: Awaited<ReturnType<typeof clientLoader>>["clubLogos"] }) {
  if (logos.length === 0) return null;

  return <div className={home.clubMarquee}>
    <div className={home.clubMarqueeTrack}>
      {[false, true].map(duplicate => <ul key={String(duplicate)} className={home.clubMarqueeGroup}
        aria-label={duplicate ? undefined : "Логотипы студенческих клубов"}
        aria-hidden={duplicate || undefined}>
        {logos.map(({ slug, name, src }) => <li key={slug} className={home.clubMarqueeTile}>
          <img src={src} alt={duplicate ? "" : name} width={104} height={72} decoding="async" loading="lazy" />
        </li>)}
      </ul>)}
    </div>
  </div>;
}

function StudentLifeLinks() {
  const layout = useRef<HTMLDivElement>(null);
  const visible = useInView(layout, { once: true, amount: .25 });

  return <section className={home.joinSection} aria-labelledby="student-life-title">
    <div className={`${home.frame} ${home.joinLayout}`} ref={layout} data-visible={visible}>
      <h2 className={home.joinTitle} id="student-life-title">
        Стань частью <span>студенческой жизни</span> <span>МГТУ им. Н.&nbsp;Э.&nbsp;Баумана</span>
      </h2>
      <div className={home.joinChoice} data-star-tone="clubs">
        <Link viewTransition className={home.joinLink} to="/organizations#campus-catalog">
          <span>Посмотреть клубы</span> <ArrowUpRight size={20} />
        </Link>
      </div>
      <div className={home.joinChoice} data-star-tone="events">
        <a className={home.joinLink} href="#calendar">
          <span>Посмотреть календарь мероприятий</span> <ArrowUpRight size={20} />
        </a>
      </div>
    </div>
  </section>;
}

export default function Home() {
  const { clubLogos, allOrgs, terms } = useLoaderData<typeof clientLoader>();
  const reduced = useReducedMotion();
  const clubCount = allOrgs.total.toLocaleString("ru-RU");
  const publishedSlugs = new Set(allOrgs.items.map(club => club.slug));
  const clubPhotos = featuredClubs.filter(club => publishedSlugs.has(club.slug));
  const directions = new Set(allOrgs.items.flatMap(club => club.categories.map(category => category.slug)));
  const countClubs = (...categorySlugs: string[]) => allOrgs.items.filter(club =>
    club.categories.some(category => categorySlugs.includes(category.slug))).length;
  const stats = [
    { label: "Клубы и команды", count: allOrgs.total },
    { label: "Направления в каталоге", count: directions.size },
    { label: "Инженерные и ИТ-клубы", count: countClubs("engineering", "robotics", "it") },
    { label: "Творческие коллективы", count: countClubs("arts") },
    { label: "Спортивные клубы", count: countClubs("sports") },
  ];

  useEffect(() => {
    if (window.location.hash === "#student-council-stats") {
      document.getElementById("student-council-stats")?.scrollIntoView();
    }
  }, []);

  return <main data-home className={home.page} id="main-content" tabIndex={-1}>
    <section className={home.firstScreen} data-header-background-trigger aria-label="Студенческая жизнь МГТУ имени Баумана">
      <div className={home.heroBackdrop} aria-hidden="true">
        <picture className={home.campusPicture}>
          <source media="(max-width: 700px)" srcSet="/assets/bmstu-campus-mobile-480.webp 480w, /assets/bmstu-campus-mobile-800.webp 800w, /assets/bmstu-campus-mobile-1122.webp 1122w" sizes="max(100vw, 80svh)" />
          <img className={home.campusImage} src="/assets/bmstu-campus-wide.webp" alt="" fetchPriority="high" />
        </picture>
      </div>
      <div className={`${home.frame} ${home.hero}`}>
        <div className={home.heroIntro}><h1 className={home.universityName}>
          <span className={home.sloganLead}><span className={home.sloganPrefix}>Найди</span>
            <span className={home.rotatingWordGroup}><RotatingText texts={["своих", "команду", "сообщество"]}
              mainClassName={home.rotatingWord ?? ""} splitLevelClassName={home.rotatingWordSplit ?? ""}
              splitBy="characters" staggerFrom="last" staggerDuration={.018} rotationInterval={2600}
              initial={reduced ? false : { y: "70%", opacity: 0 }} animate={{ y: 0, opacity: 1 }}
              exit={reduced ? { y: 0, opacity: 0 } : { y: "-35%", opacity: 0 }} auto={!reduced} loop /></span></span>
          <span className={home.sloganFollowup}>Открой студенческую жизнь.</span>
        </h1></div>
        <div className={home.heroActions} role="group" aria-label="Основные действия">
          <Link viewTransition className={home.heroPrimary} to="/organizations#campus-catalog">Смотреть клубы</Link>
          <a className={home.heroSecondary} href="#calendar">Календарь мероприятий</a>
        </div>
      </div>
    </section>
    <div className={home.directory}>
      <HomeNewsFeed />
      <div className={home.clubSection}>
        <ClubLogoMarquee logos={clubLogos} />
        <section className={home.statsSection} id="student-council-stats"
          aria-labelledby="student-council-stats-title">
          <div className={home.statsInner}>
            <div className={home.statsIntro} data-photos={clubPhotos.length > 0}>
              <div className={home.statsHeading}>
                <h2 id="student-council-stats-title" className={home.sectionTitle}>Клубы Бауманки</h2>
                <Link viewTransition className={home.statsLink} to="/organizations#campus-catalog">
                  Открыть каталог клубов <ArrowUpRight size={18} />
                </Link>
              </div>
              {clubPhotos.length > 0 && <ul className={home.statsPhotos} aria-label="Клубы из каталога">
                {clubPhotos.map(({ slug, label, photo }) => <li key={slug}>
                  <Link viewTransition className={home.statsPhoto} to={`/organizations/${slug}`}>
                    <img src={`/assets/club-gallery/${photo}`} alt="" loading="lazy" decoding="async" />
                    <span>{label}</span>
                  </Link>
                </li>)}
              </ul>}
              <span className={home.statsBackdrop} aria-hidden="true">{clubCount}</span>
            </div>
            <dl className={home.statsGrid}>
              {stats.map(({ label, count }) => <div key={label} className={home.stat}>
                <dt>{label}</dt>
                <dd>{count.toLocaleString("ru-RU")}</dd>
              </div>)}
            </dl>
          </div>
        </section>
        <div className={home.themedSection} data-star-tone="events">
          <div className={home.frame}><HomeCalendar /></div>
        </div>
      </div>
      <div className={home.themedSection} data-star-tone="clubs">
        <div className={home.frame}><HomeClubs initial={allOrgs} terms={terms} /></div>
      </div>
      <StudentLifeLinks />
    </div>
  </main>;
}
