import { Link, useLoaderData, useLocation } from "react-router";
import { ArrowDown } from "@/ui/campus-icons";
import { organizationsLoader } from "@/features/catalog";
import { CategoryArtwork, clubCategoryCopy, clubCount, otherClubsName, otherClubsSlug } from "@/features/club-groups";
import categoryStyles from "@/features/club-groups.module.css";
import { OrganizationCard } from "@/ui/catalog-cards";
import cards from "@/ui/catalog-cards.module.css";
import editorial from "@/ui/campus-editorial.module.css";
import campus from "@/ui/campus.module.css";
import catalog from "@/styles/programs.module.css";
import type { Route } from "./+types/club-category";

export async function clientLoader({ request, params }: Route.ClientLoaderArgs) {
  const slug = params.category;
  const other = slug === otherClubsSlug;
  if (!other && !/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug)) {
    throw new Response("Категория не найдена", { status: 404 });
  }
  const { results, terms } = await organizationsLoader({ request }, other ? null : slug);
  const name = other ? otherClubsName : terms.categories.find(category => category.slug === slug)?.name;
  if (!name) throw new Response("Категория не найдена", { status: 404 });
  const clubs = other ? results.items.filter(item => item.categories.length === 0) : results.items;
  return { slug, name, clubs };
}

export const meta: Route.MetaFunction = ({ data }) =>
  [{ title: `${data?.name ?? "Категория клубов"} — Andromeda Campus` }];

export default function ClubCategory() {
  const { slug, name, clubs } = useLoaderData<typeof clientLoader>();
  const { pathname, search } = useLocation();
  const [, description] = clubCategoryCopy(slug);
  const back = `/organizations${search}#campus-catalog`;
  const sectionId = "category-clubs";

  return <main className={catalog.page} id="main-content" tabIndex={-1}>
    <div className={editorial.frame}>
      <Link to={back} viewTransition className={`${campus.link} ${editorial.back}`}>← Все категории</Link>
      <header className={categoryStyles.hero} data-header-background-trigger>
        <div>
          <span className={categoryStyles.count}>{clubCount(clubs.length)}</span>
          <h1>{name}</h1>
          <p>{description}</p>
          {clubs.length > 0 && <a href={`#${sectionId}`} className={editorial.primary}>
            Смотреть клубы <ArrowDown size={18} aria-hidden="true" />
          </a>}
        </div>
        <CategoryArtwork slug={slug} priority />
      </header>
      <section id={sectionId} className={`${editorial.listing} ${categoryStyles.categoryListing}`} aria-labelledby="category-clubs-title">
        <h2 id="category-clubs-title">Клубы направления</h2>
        {clubs.length ? <div className={cards.directoryGrid}>
          {clubs.map(item => <OrganizationCard key={item.slug} item={item} directory returnTo={`${pathname}${search}#${sectionId}`} />)}
        </div> : <div className={campus.notice}>
          <p>{search ? "По этим фильтрам клубов нет." : "В этом направлении пока нет клубов."}</p>
          <Link className={campus.link} to={search ? pathname : back}>{search ? "Сбросить фильтры" : "Смотреть другие категории"}</Link>
        </div>}
      </section>
    </div>
  </main>;
}
