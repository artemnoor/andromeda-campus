import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { AnimatePresence, motion, useInView, useIsPresent, useReducedMotion } from "motion/react";
import { Search } from "@/ui/campus-icons";
import { loadAllClubs, track, type DTO } from "@/api";
import { clubLogoSource } from "./club-logo";
import { categoryArtworkSource } from "./club-groups";
import home from "@/styles/home-page.module.css";
import gallery from "./club-gallery-data.json";
import styles from "./home-clubs.module.css";

type Club = DTO["Organization"];
type Result = { key: string; data?: DTO["Organizations"] };
type Preview = { query: string; category: string };

const photos: Record<string, { file: string }[]> = gallery;
// Profile images from the climbing federation and the official ISCRA channel.
const profileLogos: Record<string, string> = {
  "bauman-climbing-club": "/assets/club-marquee/bauman-climbing-club.webp", // alpfederation.ru/club/324/
  "infosec-club-ra": "/assets/club-marquee/infosec-club-ra.webp", // t.me/iscrainfo
};

const pageSize = 8;
const rows = [[0, 1, 2, 3], [4, 5, 6, 7]];

function clubPhoto(club: Club) {
  const file = photos[club.slug]?.[0]?.file;
  return file ? "/assets/club-gallery/" + file : club.image_url;
}

function words(text: string) {
  return text.toLocaleLowerCase("ru").replace(/ё/g, "е").match(/[\p{L}\p{N}]+/gu) ?? [];
}

function matchClubs(clubs: Club[], text: string) {
  const query = words(text);
  if (!query.length) return clubs;

  const prefix = query.join(" ");
  const beginning: Club[] = [];
  const within: Club[] = [];
  for (const club of clubs) {
    const name = words(club.name);
    if (name.join(" ").startsWith(prefix)) beginning.push(club);
    else if (query.every(term => name.some(word => word.startsWith(term)))) within.push(club);
  }
  return [...beginning, ...within];
}

const previewSteps: (Partial<Preview> & { wait: number })[] = [
  { query: "клуб", wait: 1950 }, { query: "", wait: 500 },
  { category: "arts", wait: 2450 }, { category: "", query: "бауман", wait: 2050 },
  { query: "", wait: 1100 },
];

function useClubPreview(active: boolean) {
  const [preview, setPreview] = useState<Preview>();
  useEffect(() => {
    if (!active) return;

    let frame: Preview = { query: "", category: "" };
    let timer: number | undefined;
    function showStep(index: number) {
      const { wait, query = frame.query, ...changes } = previewSteps[index]!;
      frame = { ...frame, ...changes };
      function type() {
        if (frame.query !== query) {
          const append = query.startsWith(frame.query);
          const length = frame.query.length;
          frame = { ...frame, query: append ? query.slice(0, length + 1) : frame.query.slice(0, -1) };
          setPreview(frame);
          timer = window.setTimeout(type, append ? 380 : 230);
          return;
        }
        setPreview(frame);
        timer = window.setTimeout(() => showStep((index + 1) % previewSteps.length), wait);
      }
      type();
    }
    timer = window.setTimeout(() => showStep(0), 550);
    return () => window.clearTimeout(timer);
  }, [active]);
  return active ? preview : undefined;
}

function ClubCircle({ club, returnTo, reduced }: { club: Club; returnTo: string; reduced: boolean }) {
  const present = useIsPresent();
  const photo = clubPhoto(club);
  const logo = clubLogoSource(club.slug, club.logo_url);
  const profile = profileLogos[club.slug];
  const artwork = categoryArtworkSource(club.categories[0]?.slug ?? "");
  return <motion.div className={styles.clubLayer} inert={!present}
    initial={{ opacity: 0 }}
    animate={{ opacity: 1, transition: { duration: reduced ? 0 : .72, ease: "easeInOut" } }}
    exit={{ opacity: 0, transition: { duration: reduced ? 0 : .8, ease: "easeInOut" } }}>
    <Link className={styles.clubLink} title={club.name} viewTransition to={"/organizations/" + club.slug} state={{ returnTo }}>
      <span className={styles.portrait} aria-hidden="true">
        <img className={styles.categoryArtwork} src={artwork} alt="" width={144} height={144} loading="lazy"
          decoding="async" onError={event => { event.currentTarget.hidden = true; }} />
        {profile && <img className={styles.profileLogo} src={profile} alt="" width={144} height={144}
          decoding="async" onError={event => { event.currentTarget.hidden = true; }} />}
        {logo && <img className={styles.logo} src={logo} alt="" decoding="async" loading="lazy"
          onError={event => { event.currentTarget.hidden = true; }} />}
        {photo && <img className={styles.photo} src={photo} alt="" width={144} height={144} decoding="async"
          onLoad={event => { event.currentTarget.dataset.ready = ""; }}
          onError={event => { event.currentTarget.hidden = true; }} />}
      </span>
      <span className={styles.clubName}>{club.name}</span>
    </Link>
  </motion.div>;
}

export function HomeClubs({ initial, terms }: { initial: DTO["Organizations"]; terms: DTO["Taxonomies"] }) {
  const [text, setText] = useState("");
  const [selectedDirection, setSelectedDirection] = useState("");
  const [result, setResult] = useState<Result>();
  const [retry, setRetry] = useState(0);
  const [submitted, setSubmitted] = useState("");
  const [previewStopped, setPreviewStopped] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const visible = useInView(formRef, { amount: .35 });
  const reduced = Boolean(useReducedMotion());
  const preview = useClubPreview(visible && !reduced && !previewStopped);
  const featured = useMemo(() => [...initial.items].sort((a, b) =>
    Number(Boolean(clubPhoto(b))) - Number(Boolean(clubPhoto(a)))), [initial.items]);

  const filterParams = new URLSearchParams();
  if (selectedDirection) filterParams.set("category", selectedDirection);
  const filterKey = filterParams.toString();
  const params = new URLSearchParams(filterParams);
  if (text.trim()) params.set("q", text.trim());
  const searchKey = params.toString();
  const fullSearch = Boolean(text.trim() && submitted === searchKey);
  const requestKey = fullSearch ? searchKey : filterKey;
  const catalogUrl = "/organizations" + (searchKey ? "?" + searchKey : "") + "#campus-catalog";

  useEffect(() => {
    if (window.location.hash === "#club-search") document.getElementById("club-search")?.scrollIntoView();
  }, []);

  useEffect(() => {
    if (!requestKey) return;
    const controller = new AbortController();
    const params = new URLSearchParams(requestKey);
    const query = Object.fromEntries(params);
    void loadAllClubs(query, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ key: requestKey, data });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key: requestKey });
    });
    return () => controller.abort();
  }, [requestKey, retry]);

  const loading = Boolean(requestKey && result?.key !== requestKey);
  const failed = Boolean(requestKey && result?.key === requestKey && !result.data);
  const data = requestKey ? (result?.key === requestKey ? result.data : undefined) : initial;
  const matches = data ? (fullSearch ? data.items : matchClubs(data.items, text)) : [];
  const previewSource = preview?.category
    ? featured.filter(club => club.categories.some(term => term.slug === preview.category)) : featured;
  const clubs = preview ? matchClubs(previewSource, preview.query) : searchKey ? matches : featured;
  const category = preview?.category || selectedDirection;

  function stopPreview() {
    setPreviewStopped(true);
  }

  function updateDirection(next: string) {
    stopPreview();
    setSubmitted("");
    setSelectedDirection(next);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    stopPreview();
    if (text.trim()) {
      if (!matches.length) setSubmitted(searchKey);
      track("search");
    }
    if (filterParams.size) track("filter");
  }

  return <section className={styles.block} id="club-search" aria-labelledby="home-clubs-title">
    <div className={styles.intro}>
      <h2 className={home.sectionTitle} id="home-clubs-title">Найди свой клуб</h2>
      <p>Начни вводить название или выбери направление.</p>
    </div>

    <div className={styles.stage}>
      <form ref={formRef} className={styles.form} role="search" aria-label="Поиск клубов"
        action="/organizations#campus-catalog" method="get" onFocusCapture={stopPreview} onSubmit={submit}>
        <div className={styles.searchBox}>
          <Search size={20} aria-hidden="true" />
          <div className={styles.query} data-preview={Boolean(preview?.query) || undefined}>
            <input aria-label="Название клуба" placeholder="Поиск клуба" type="search"
              name="q" maxLength={160} value={text} onChange={event => {
                stopPreview();
                setSubmitted("");
                setText(event.currentTarget.value);
              }} />
            {preview?.query && <span className={styles.previewQuery} aria-hidden="true">{preview.query}</span>}
          </div>
          <button type="submit" className={styles.submit}>Найти</button>
        </div>
        <fieldset className={styles.directions} aria-label="Направление клуба">
          <div className={styles.chips}>
            <button type="button" className={styles.chip} aria-pressed={!category}
              onClick={() => updateDirection("")}>Все направления</button>
            {terms.categories.map(({ slug, name }) => <button key={slug} type="button" className={styles.chip}
              aria-pressed={category === slug}
              onClick={() => updateDirection(selectedDirection === slug ? "" : slug)}>{name}</button>)}
          </div>
        </fieldset>
        <input type="hidden" name="category" value={selectedDirection} />
        <div className={styles.resultBar}>
          <div className={styles.resultMeta}>
            <p role="status">{failed ? "Не удалось загрузить клубы." : loading ? "Ищем клубы…" :
              searchKey && !matches.length ? "Клубы не найдены." : searchKey ? "Найдено: " + matches.length : ""}</p>
          </div>
          {failed ? <button className={styles.clear} type="button" onClick={() => {
            setResult(undefined);
            setRetry(count => count + 1);
          }}>Повторить поиск</button> : searchKey && !loading && !matches.length ?
            <button className={styles.clear} type="button" onClick={() => { setText(""); updateDirection(""); }}>Сбросить поиск</button> : null}
        </div>
      </form>

      {rows.map((row, index) =>
        <ul className={index ? styles.orbitBottom : styles.orbitTop} key={index}
          aria-label={index ? "Ещё клубы" : "Клубы"} aria-busy={loading}>
          {row.map(position => {
            const club = clubs[position];
            return <li className={styles.club} key={position} aria-hidden={!club || undefined}>
              <AnimatePresence initial={false}>
                {club && <ClubCircle key={club.slug} club={club} returnTo={catalogUrl} reduced={reduced} />}
              </AnimatePresence>
            </li>;
          })}
        </ul>)}
      {!preview && searchKey && clubs.length > pageSize && <div className={styles.moreResults}>
        <ul aria-label="Дополнительные результаты">
          {clubs.slice(pageSize).map(club => <li className={styles.club} key={club.slug}>
            <ClubCircle club={club} returnTo={catalogUrl} reduced={reduced} />
          </li>)}
        </ul>
      </div>}
    </div>
  </section>;
}
