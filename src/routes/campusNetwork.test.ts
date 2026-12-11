import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { Dataset } from "../data/types";
import { buildCampusNetwork, routeCampus } from "./campusNetwork";

const layer = (name: string) =>
  JSON.parse(readFileSync(`public/data/3a/${name}.geojson`, "utf8"));
const network = buildCampusNetwork(
  {
    places: layer("places"),
    nodes: layer("nodes"),
    rooms: layer("rooms"),
    edges: layer("edges"),
  } as Dataset,
  JSON.parse(readFileSync("public/data/bus-stops/network.json", "utf8")),
);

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
  expect(network.dataset.places.features).toHaveLength(285);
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

it.each([
  ["BUS_第三エリア前_1", 202, 242.4],
  ["BUS_第三エリア前_2", 305, 365.9],
] as const)(
  "reproduces the teammate's walking result for %s",
  (stop, seconds, metres) => {
    for (const [a, b] of [
      ["3A102", stop],
      [stop, "3A102"],
    ]) {
      const result = routeCampus(network, a, b)!;
      expect(Math.round(result.route.sourceTimeSeconds)).toBe(seconds);
      expect(Math.abs(result.route.sourceLengthM - metres)).toBeLessThan(1);
    }
  },
);

it("offers each connected elevator and stair landing in both directions", () => {
  for (const [id, targets] of network.landings) {
    const start = network.points.get(id)!;
    expect(["階段", "エレベーター"]).toContain(start.properties.kind);
    for (const t of targets) {
      expect(
        Math.abs(parseInt(t.floor) - parseInt(start.properties.floorId)),
      ).toBe(1);
      const hop = network.graph
        .get(id)!
        .find((h) => network.points.get(h.to)?.properties.floorId === t.floor)!;
      expect(network.landings.get(hop.to)).toContainEqual({
        floor: start.properties.floorId,
        coordinates: start.geometry.coordinates,
      });
    }
  }
});

it("uses the GIS ground network between 3B, 3L and the gym", () => {
  for (const old of ["area_ne", "area_k", "area_nw", "gym_bike_w"]) {
    expect(network.points.has(old)).toBe(false);
  }
  for (const destination of ["3L-S", "GYM3-S"]) {
    const result = routeCampus(network, "3B107", destination)!;
    expect(result.route.pathIds.some((id) => id.startsWith("1211/"))).toBe(true);
    expect(result.segments.some((s) => s.geometry.type === "LineString" && s.geometry.coordinates.length > 2)).toBe(true);
    expect(result.route.pathIds.at(-1)).toBe(destination);
  }
});
