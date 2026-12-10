import type { Dataset, Route } from "../data/types";
export interface RouteCatalog {
  ids: Set<string>;
  routes: Map<string, Route[]>;
}
export type RouteLookupResult =
  | { status: "available"; routes: Route[] }
  | {
      status:
        | "same_place"
        | "outside_coverage"
        | "reverse_not_supplied"
        | "not_supplied";
    };
const key = (a: string, b: string) => JSON.stringify([a, b]);
export function buildRouteCatalog(dataset: Dataset): RouteCatalog {
  const routes = new Map<string, Route[]>();
  for (const route of dataset.routes) {
    const k = key(route.originId, route.destinationId);
    routes.set(
      k,
      [...(routes.get(k) || []), route].sort((a, b) => a.rank - b.rank),
    );
  }
  return {
    ids: new Set(dataset.places.features.map((f) => f.properties.id)),
    routes,
  };
}
export function getRouteOptions(
  c: RouteCatalog,
  a: string,
  b: string,
): RouteLookupResult {
  if (!c.ids.has(a) || !c.ids.has(b)) return { status: "outside_coverage" };
  if (a === b) return { status: "same_place" };
  const routes = c.routes.get(key(a, b));
  if (routes) return { status: "available", routes };
  return {
    status: c.routes.has(key(b, a)) ? "reverse_not_supplied" : "not_supplied",
  };
}
export function normalizeSearch(s: string) {
  return s.normalize("NFKC").trim().toLocaleLowerCase("ja");
}
