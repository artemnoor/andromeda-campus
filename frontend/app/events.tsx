import { useLoaderData } from "react-router";
import { Catalog, eventsLoader } from "@/features/catalog";
export const clientLoader = eventsLoader;
export const meta = () => [{ title: "Мероприятия — Andromeda Campus" }];
export default function Events() {
  return <Catalog {...useLoaderData<typeof clientLoader>()} events />;
}
