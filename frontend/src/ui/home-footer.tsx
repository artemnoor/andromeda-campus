import { Link } from "react-router";
import { andromedaTelegram } from "./campus-contacts";
import styles from "./home-footer.module.css";

const clubPhotos = [
  "art-factory-bmstu-5.webp",
  "bauman-active-sports-2.webp",
  "formula-student-bmstu-3.webp",
  "legion-dance-family-5.webp",
  "kinoshki-1.webp",
  "bauman-tourism-club-5.webp",
  "youth-robotics-center-1.webp",
  "youth-space-center-5.webp",
  "volunteer-center-4.webp",
];

export function HomeFooter({ clubLogos }: { clubLogos: { slug: string; src: string }[] | undefined }) {
  const logos = clubLogos ?? [];
  const logosPerGroup = logos.length / (clubPhotos.length + 1);
  const collage = clubPhotos.flatMap((file, index) => [
    ...logos.slice(Math.round(index * logosPerGroup), Math.round((index + 1) * logosPerGroup)),
    { slug: file, src: `/assets/club-gallery/${file}`, photo: true },
  ]);
  collage.push(...logos.slice(Math.round(clubPhotos.length * logosPerGroup)));
  return <footer className={`${styles.footer} ${clubLogos ? styles.homeFooter : ""}`} aria-label="Подвал сайта">
    <div className={styles.surface}>
      <div className={styles.content}>
        <div className={styles.top}>
          <div className={styles.intro}>
            <Link viewTransition to="/" className={styles.brand} aria-label="Andromeda Campus — на главную">
              <img src="/assets/andromeda-symbol.webp" alt="" width="48" height="48" loading="lazy" />
              <span>Andromeda Campus</span>
            </Link>
            {clubLogos && <span className={styles.councilLogo}>
              <img src="/assets/studsovet-avatar.jpg" alt="Студсовет Бауманки"
                width={320} height={320} loading="lazy" decoding="async" />
            </span>}
          </div>
          <nav className={styles.nav} aria-label="Разделы сайта">
            <p className={styles.label}>Разделы</p>
            <Link viewTransition to="/organizations">Каталог клубов</Link>
            <Link viewTransition to="/discover">Подбор по интересам</Link>
            <Link viewTransition to="/events">Мероприятия</Link>
          </nav>
          <div className={styles.about} role="group" aria-labelledby="footer-feedback">
            <p className={styles.label} id="footer-feedback">Обратная связь</p>
            <p className={styles.description}><Link to="/feedback">Сообщить об ошибке или предложить запись в каталог</Link></p>
            <a className={styles.backToTop} href="#top">Вернуться наверх <span aria-hidden="true">↑</span></a>
          </div>
        </div>
        <nav className={styles.socials} aria-label="Социальные сети">
          <a className={`${styles.socialLink} ${styles.telegram}`} href={andromedaTelegram} target="_blank" rel="noreferrer" aria-label="Андромеда в Telegram">
            <span className={styles.socialIcon} aria-hidden="true" />
          </a>
          <a className={`${styles.socialLink} ${styles.vk}`} href="https://vk.ru/club236804216" target="_blank" rel="noreferrer" aria-label="Андромеда во ВКонтакте">
            <span className={styles.socialIcon} aria-hidden="true" />
          </a>
          <a className={`${styles.socialLink} ${styles.max}`} href="https://max.ru/studsovet_bmstu" target="_blank" rel="noreferrer" aria-label="Студсовет Бауманки в MAX">
            <span className={styles.socialIcon} aria-hidden="true" />
          </a>
        </nav>
        <div className={styles.bottom}>
          <span>© {new Date().getFullYear()} Андромеда</span>
          <span>МГТУ имени Н. Э. Баумана</span>
        </div>
      </div>
      {clubLogos && <div className={styles.clubCollage} aria-hidden="true">
        {collage.map(item => <img key={item.slug} className={"photo" in item ? styles.clubPhoto : styles.clubBadge}
          src={item.src} alt="" width={180} height={180} loading="lazy" decoding="async" />)}
      </div>}
    </div>
  </footer>;
}


