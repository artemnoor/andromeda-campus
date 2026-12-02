import detail from "@/styles/program-detail.module.css";
import styles from "@/ui/campus.module.css";
import data from "./club-gallery-data.json";
import gallery from "./club-gallery.module.css";

const photosByClub: Record<string, { file: string; alt: string; source: string }[]> = data;

export function ClubGallery({ slug }: { slug: string }) {
  const photos = photosByClub[slug];
  if (!photos?.length) return null;

  return <section className={detail.section} aria-labelledby="club-gallery-title">
    <div className={detail.sectionHeading}><h2 id="club-gallery-title">Фотогалерея</h2></div>
    <ul className={gallery.grid}>
      {photos.map(photo => {
        const image = "/assets/club-gallery/" + photo.file;
        return <li key={photo.file}>
          <a className={gallery.photo} href={image} target="_blank" rel="noopener noreferrer"
            aria-label={photo.alt + " — открыть фото"}>
            <img src={image} alt={photo.alt} loading="lazy" decoding="async" />
          </a>
          <a className={styles.link} href={photo.source} target="_blank" rel="noopener noreferrer"
            aria-label={"Источник фото: " + photo.alt}>Источник ↗</a>
        </li>;
      })}
    </ul>
  </section>;
}
