import type { ReactNode } from "react";
import styles from "./campus-editorial.module.css";

export function CampusHero({ title, summary, image, children, contain = false, catalog = false }: {
  title: string; summary: string; image?: string; children?: ReactNode; contain?: boolean | undefined; catalog?: boolean;
}) {
  return <header className={catalog ? `${styles.hero} ${styles.catalogHero}` : styles.hero} data-header-background-trigger>
    <div className={styles.intro}>
      <h1>{title}</h1>
      <p>{summary}</p>
      {children && <div className={styles.actions}>{children}</div>}
    </div>
    {image === undefined ? <div className={styles.stars} aria-hidden="true" /> : <div className={styles.media}>
      <img src={image} alt="" width={800} height={600} fetchPriority="high"
        referrerPolicy="no-referrer" className={contain ? styles.contain : undefined} />
    </div>}
  </header>;
}

