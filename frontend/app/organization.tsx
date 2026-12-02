import { Link, useLoaderData } from "react-router";
import { ClubGallery } from "@/features/club-gallery";
import { api, value } from "@/api";
import { Detail, External, Facts, Sources, Viewed } from "@/ui/detail";
import { EventCard, Favorite, formats, OrganizationCard, recruitment } from "@/ui/catalog-cards";
import detail from "@/styles/program-detail.module.css";
import catalog from "@/styles/programs.module.css";
import styles from "@/ui/campus.module.css";
import editorial from "@/ui/campus-editorial.module.css";

export async function clientLoader({ request, params }: { request: Request; params: { slug?: string } }) {
  if (!params.slug) throw new Response(null, { status: 404 });
  return api.GET("/api/v1/organizations/{slug}", { params: { path: { slug: params.slug } }, signal: request.signal }).then(value);
}

export default function Organization() {
  const item = useLoaderData<typeof clientLoader>();
  const join = item.links.find(link => link.kind === "join");
  const contact = item.links.find(link => link.kind === "contact");
  const community = item.links.find(link => link.kind === "social" || link.kind === "website");
  const canJoin = item.recruitment === "open" || item.recruitment === "unknown";
  return <Detail title={item.name} summary={item.summary} parent="/organizations" demo={item.demo}
    image={item.image_url || "/assets/bmstu-main-building-day.webp"} contain={Boolean(item.image_url)}
    actions={<>
      <div className={editorial.buttonPair}>
        {canJoin && join
          ? <External href={join.url} action="organizer_click" variant="primary">{join.label}</External>
          : contact
            ? <External href={contact.url} action="organizer_click" variant="primary">{contact.label}</External>
            : community
              ? <External href={community.url} action="organizer_click" variant="primary">{community.label}</External>
              : <a className={editorial.primary} href="#organization-contacts">Как присоединиться</a>}
        {(contact || community || (canJoin && join)) && <a className={editorial.secondary} href="#organization-contacts">
          Как присоединиться
        </a>}
      </div>
      <Favorite slug={item.slug} name={item.name} />
      {item.categories.map(term => <Link className={catalog.programCode} to={`/organizations?category=${term.slug}`} key={term.slug}>{term.name}</Link>)}
    </>}>
    <Viewed kind="organization_view" slug={item.slug} />
    <section className={detail.section} id="organization-contacts"><div className={detail.sectionHeading}><h2>Как присоединиться</h2></div>
      <p className={styles.copy}><strong>{recruitment[item.recruitment]}</strong></p>
      {item.join_conditions && <p className={styles.copy}>{item.join_conditions}</p>}
      {item.links.length ? <ul className={styles.stack}>{item.links.map(link =>
        <li key={link.url}><External href={link.url} action="organizer_click">{link.label}</External></li>)}</ul>
        : <p className={styles.copy}>Ищем подтверждённый контакт клуба.</p>}
      <Link className={styles.link} to={`/feedback?organization=${item.slug}&intent=club-update`}>
        Предложить обновление карточки
      </Link>
    </section>
    <section className={detail.section}><div className={detail.sectionHeading}><h2>О клубе</h2></div>
      {item.description && item.description !== item.summary && <p className={styles.copy}>{item.description}</p>}
      <Facts items={[
        ["Направления деятельности", item.activities], ["Для кого", item.audience], ["Необходимые навыки", item.skills],
        ["Формат", item.format ? formats[item.format] : null], ["Место", item.location],
        ["Интересы", item.interests.map(term => term.name).join(", ") || null],
      ]} />
    </section>
    <ClubGallery slug={item.slug} />
    <section className={detail.section}><div className={detail.sectionHeading}><h2>Предстоящие мероприятия</h2></div>
      {item.upcoming.length ? <div className={catalog.grid}>{item.upcoming.map(event => <EventCard item={event} key={event.slug} />)}</div>
        : <p className={styles.copy}>Предстоящих мероприятий в каталоге нет.</p>}</section>
    {item.similar.length > 0 && <section className={detail.section}><div className={detail.sectionHeading}><h2>Похожие клубы</h2></div>
      <div className={catalog.grid}>{item.similar.map(org => <OrganizationCard item={org} key={org.slug} />)}</div></section>}
    <Sources items={item.sources} checked={item.verified_at} />
    <Link className={styles.link} to={`/feedback?organization=${item.slug}`}>Сообщить об ошибке</Link>
  </Detail>;
}

