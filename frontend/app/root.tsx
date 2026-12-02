import { useEffect, type ReactNode } from "react";
import { Link, Links, Meta, Outlet, Scripts, ScrollRestoration, isRouteErrorResponse,
  useLocation, useNavigation, useRouteError, useRouteLoaderData } from "react-router";
import { AndromedaHeader } from "@/ui/andromeda-header";
import { HomeFooter } from "@/ui/home-footer";
import { ScreenLoader } from "@/ui/screen-loader";
import "@/assets/fonts/campus-fonts.css";
import type { clientLoader as homeLoader } from "./home";
import styles from "./root.module.css";

export function Layout({ children }: { children: ReactNode }) {
  return <html lang="ru"><head>
    <meta charSet="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#0A0A0A" />
    <link rel="icon" href="/favicon.ico" /><Meta /><Links />
  </head><body id="top">
    <a className={styles.skipLink} href="#main-content">К содержимому</a>
    {children}<div className={styles.noise} aria-hidden="true" />
    <ScrollRestoration /><Scripts />
  </body></html>;
}

export function meta() {
  return [{ title: "Andromeda Campus — студенческая жизнь Бауманки" }];
}

export default function App() {
  const { pathname } = useLocation();
  const navigation = useNavigation();
  const homeData = useRouteLoaderData<typeof homeLoader>("home");
  useEffect(() => {
    document.getElementById("main-content")?.focus({ preventScroll: true });
  }, [pathname]);
  return <><AndromedaHeader /><div className={styles.routeScene} data-navigating={navigation.state !== "idle"}>
    <Outlet />
    {navigation.state !== "idle" && <ScreenLoader overlay />}
    </div><HomeFooter clubLogos={homeData?.clubLogos} /></>;
}

export function HydrateFallback() {
  return <><AndromedaHeader /><main id="main-content" className={styles.error}><ScreenLoader /></main></>;
}

export function ErrorBoundary() {
  const error = useRouteError();
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return <><AndromedaHeader /><main className={styles.error} id="main-content" role="alert">
    <h1>{missing ? "Страница не найдена" : "Страница временно недоступна"}</h1>
    <p>{missing ? "Проверьте адрес или вернитесь к каталогу." : "Попробуйте обновить страницу."}</p>
    {!missing && <button onClick={() => location.reload()}>Повторить</button>}{" "}
    <Link to="/organizations">К клубам</Link>
  </main></>;
}


