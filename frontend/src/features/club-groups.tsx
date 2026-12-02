import { ArrowUpRight } from "@/ui/campus-icons";
import { Link } from "react-router";
import type { DTO } from "@/api";
import styles from "./club-groups.module.css";

const categoryCopy: Record<string, [string, string]> = {
  it: ["Код и цифровые проекты", "Для тех, кто хочет писать код, разбираться в технологиях и пробовать себя в командных цифровых проектах."],
  volunteering: ["Помощь людям и городу", "Здесь можно найти сообщества, которые помогают людям, организуют добровольческие акции и занимаются экологическими инициативами."],
  engineering: ["Конструирование и испытания", "Для тех, кто любит придумывать, собирать и проверять технические решения вместе с другими студентами."],
  media: ["Тексты, фото и видео", "Здесь собраны сообщества для тех, кто хочет рассказывать истории, снимать, писать и работать с медиа."],
  international: ["Языки и культурный обмен", "Здесь собраны сообщества, где можно знакомиться со студентами из разных стран, практиковать языки и узнавать о других культурах."],
  research: ["Исследования и научные проекты", "Для тех, кому интересно задавать научные вопросы, разбираться в новых темах и обсуждать идеи с единомышленниками."],
  business: ["Стартапы и командные проекты", "Для тех, кто хочет проверять идеи, собирать команду и разбираться, как из проекта вырастает бизнес."],
  robotics: ["Роботы, электроника и автоматика", "Здесь собраны сообщества для тех, кто хочет собирать и программировать роботов, работать с электроникой и испытывать прототипы."],
  sports: ["Тренировки, команды и турниры", "Здесь можно найти команду, выбрать вид спорта или узнать, кто проводит тренировки, игры и студенческие соревнования."],
  governance: ["Инициативы и жизнь университета", "Для тех, кто хочет представлять интересы студентов, организовывать события и участвовать в жизни университета."],
  arts: ["Сцена, кино и искусство", "Здесь собраны творческие студии и сообщества для тех, кто хочет выступать, обсуждать искусство или делать свои проекты."],
};

export const otherClubsSlug = "~other";
export const otherClubsName = "Другие клубы";

export function clubCategoryCopy(slug: string): [string, string] {
  return Object.hasOwn(categoryCopy, slug)
    ? categoryCopy[slug]!
    : ["Студенческие сообщества", "Познакомься с клубами этого направления: в карточках есть описание, контакты и способы участия, если их опубликовал клуб."];
}

const clubPlural = new Intl.PluralRules("ru");
export function clubCount(count: number) {
  const form = clubPlural.select(count);
  return `${count} ${form === "one" ? "клуб" : form === "few" ? "клуба" : "клубов"}`;
}

export function categoryArtworkSource(slug: string) {
  const icon = Object.hasOwn(categoryCopy, slug) ? slug : "other";
  return `/assets/club-category-sketches/${icon}.webp`;
}

export function CategoryArtwork({ slug, priority = false, card = false }: {
  slug: string; priority?: boolean; card?: boolean;
}) {
  return <div className={card ? styles.cardArt : styles.art} aria-hidden="true">
    <img src={categoryArtworkSource(slug)} width={362} height={362} alt=""
      loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} decoding="async" />
  </div>;
}

export function ClubGroups({ clubs, categories, category, search }: {
  clubs: DTO["Organization"][];
  categories: DTO["Taxon"][];
  category: string | null;
  search: string;
}) {
  const groups = new Map(categories.map(term => [term.slug, { name: term.name, items: [] as DTO["Organization"][] }]));
  const uncategorized: DTO["Organization"][] = [];

  for (const club of clubs) {
    if (!club.categories.length) uncategorized.push(club);
    for (const term of club.categories) {
      if (category && category !== term.slug) continue;
      const group = groups.get(term.slug) ?? { name: term.name, items: [] };
      group.items.push(club);
      groups.set(term.slug, group);
    }
  }

  const visible = [...groups].filter(([, group]) => group.items.length > 0)
    .map(([slug, group]) => ({ slug, ...group }));
  if (uncategorized.length) visible.push({ slug: otherClubsSlug, name: otherClubsName, items: uncategorized });

  return <div className={styles.groups}>
    {visible.map(({ slug, name, items }) =>
      <Link key={slug} className={styles.group}
        to={`/organizations/categories/${slug}${search ? `?${search}` : ""}`} viewTransition>
        <CategoryArtwork slug={slug} card />
        <div className={styles.cardText}>
          <h3>{name}</h3>
          <p>{clubCategoryCopy(slug)[0]}</p>
        </div>
        <span className={styles.cardCount}>{clubCount(items.length)}</span>
        <span className={styles.arrow} aria-hidden="true"><ArrowUpRight size={21} /></span>
      </Link>)}
  </div>;
}
