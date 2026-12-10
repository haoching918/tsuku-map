import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { Dataset } from "../data/types";
import { buildCampusNetwork, routeCampus } from "./campusNetwork";

const layer = (name: string) =>
  JSON.parse(readFileSync(`public/data/3a/${name}.geojson`, "utf8"));
const network = buildCampusNetwork({
  places: layer("places"),
  nodes: layer("nodes"),
  rooms: layer("rooms"),
  edges: layer("edges"),
} as Dataset);

it("routes every mapped 3A/3B pair in both directions with equal cost", () => {
  const ids = network.dataset.places.features.map((f) => f.properties.id);
  for (const a of ids.filter(
    (id) => network.points.get(id)?.properties.buildingId === "3A",
  )) {
    for (const b of ids.filter((id) => id.startsWith("3B"))) {
      const forward = routeCampus(network, a, b)!,
        reverse = routeCampus(network, b, a)!;
      expect(forward.route.sourceTimeSeconds).toBeCloseTo(
        reverse.route.sourceTimeSeconds,
        6,
      );
      expect(forward.route.pathIds.at(-1)).toBe(b);
      expect(reverse.route.pathIds.at(-1)).toBe(a);
      expect(
        forward.segments.some(
          (s) =>
            s.properties.linkKind === "屋外" ||
            s.properties.linkKind === "棟間連絡通路",
        ),
      ).toBe(true);
    }
  }
}, 30000);

it.each([
  ["3A102", "3B101", "屋外"],
  ["3A301", "3B302", "棟間連絡通路"],
  ["3A402", "3B401", "棟間連絡通路"],
])("uses the same-floor crossing from %s to %s", (a, b, kind) => {
  const result = routeCampus(network, a, b)!;
  expect(result.route.floorChanges).toBe(0);
  expect(result.segments.map((s) => s.properties.linkKind)).toContain(kind);
});

it("connects every Third Area destination to the same bidirectional graph", () => {
  const seen = new Set(["3A102"]);
  for (const id of seen) {
    for (const hop of network.graph.get(id)!) {
      expect(hop.edge.properties.sourceTimeSeconds).toBeGreaterThanOrEqual(0);
      expect(
        network.graph
          .get(hop.to)
          ?.some((h) => h.to === id && h.edge === hop.edge),
      ).toBe(true);
      seen.add(hop.to);
    }
  }
  expect(seen.size).toBe(network.points.size);
  expect(network.dataset.places.features).toHaveLength(283);
});

it.each([
  ["3C402", "3A402", "棟間連絡通路"],
  ["3D301", "3C301", "棟間連絡通路"],
  ["3K404", "GYM3-COURT", "階段"],
  ["3L504", "3B101", "階段"],
  ["3C101", "F-OUT", "屋外"],
])("returns continuous directions from %s to %s", (a, b, kind) => {
  const result = routeCampus(network, a, b)!;
  expect(result.route.pathIds[0]).toBe(a);
  expect(result.route.pathIds.at(-1)).toBe(b);
  expect(result.segments.some((s) => s.properties.linkKind === kind)).toBe(
    true,
  );
  expect(result.steps).toHaveLength(result.route.pathIds.length - 1);
});
