import { useLoaderData } from "react-router";
import { Catalog, organizationsLoader } from "@/features/catalog";
export const clientLoader = ({ request }: { request: Request }) => organizationsLoader({ request });
export const meta = () => [{ title: "Клубы — Andromeda Campus" }];
export default function Organizations() {
  return <Catalog {...useLoaderData<typeof clientLoader>()} />;
}

