import createClient from "openapi-fetch";
import type { components, paths } from "./api-schema";

export const api = createClient<paths>();
export type DTO = components["schemas"];
export const includeDemo = import.meta.env.VITE_CAMPUS_DEMO === "1";

export function value<T>(result: { data?: T | undefined; error?: unknown; response: Response }): T {
  if (result.data !== undefined) return result.data;
  const message = (result.error as DTO["Error"] | undefined)?.message;
  throw new Response(message || "Сервис временно недоступен", { status: result.response.status });
}

export function track(kind: DTO["Activity"]["kind"]) {
  void api.POST("/api/v1/analytics", { body: { kind }, keepalive: true }).catch(() => undefined);
}

export const taxonomy = (signal?: AbortSignal) =>
  api.GET("/api/v1/taxonomies", { signal: signal ?? null }).then(value);

type ClubQuery = NonNullable<paths["/api/v1/organizations"]["get"]["parameters"]["query"]>;

export async function loadAllClubs(query: Omit<ClubQuery, "limit" | "offset">, signal: AbortSignal) {
  const limit = 100;
  const page = (offset: number) => api.GET("/api/v1/organizations", {
    params: { query: { include_demo: includeDemo, ...query, limit, offset } }, signal,
  }).then(value);

  const first = await page(0);
  const items = [...first.items];
  for (let offset = limit; offset < first.total; offset += limit) {
    const next = await page(offset);
    if (!next.items.length) break;
    items.push(...next.items);
  }
  return { items, total: first.total };
}

