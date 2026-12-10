import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildRouteCatalog, getRouteOptions, normalizeSearch } from "./catalog";
import type { Dataset } from "../data/types";
const load = (file: string) =>
  JSON.parse(readFileSync(`public/data/3a/${file}`, "utf8"));
const dataset = {
  places: load("places.geojson"),
  routes: load("routes.json"),
} as Dataset;
const catalog = buildRouteCatalog(dataset);
describe("provided routes only", () => {
  it("selects supplied routes and preserves times", () =>
    expect(getRouteOptions(catalog, "3A102", "3A201")).toMatchObject({
      status: "available",
      routes: [{ sourceTimeSeconds: 62 }, { sourceTimeSeconds: 76 }],
    }));
  it("uses explicitly assumed symmetric reverse results", () => {
    const result = getRouteOptions(catalog, "3A201", "3A102");
    expect(result).toMatchObject({
      status: "available",
      routes: [
        { sourceTimeSeconds: 62, assumedSymmetric: true },
        { sourceTimeSeconds: 76, assumedSymmetric: true },
      ],
    });
  });
  it("distinguishes same and outside", () => {
    expect(getRouteOptions(catalog, "3A102", "3A102").status).toBe(
      "same_place",
    );
    expect(getRouteOptions(catalog, "unknown", "3A102").status).toBe(
      "outside_coverage",
    );
  });
  it("does not invent alternatives", () => {
    const r = getRouteOptions(catalog, "3A103", "3A113");
    expect(r.status === "available" && r.routes.length).toBe(1);
  });
  it("normalizes fullwidth search", () =>
    expect(normalizeSearch(" ３Ａ２０１ ")).toBe("3a201"));
});
