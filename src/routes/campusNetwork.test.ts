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
  JSON.parse(readFileSync("public/data/campus/network.json", "utf8")),
  JSON.parse(readFileSync("public/data/bus-stops/network.json", "utf8")),
);

it("connects every published point and preserves unique search IDs", () => {
  const { dataset, graph, points } = network;
  expect(points.size).toBe(dataset.places.features.length + dataset.nodes.features.length);
  const seen = new Set(["3A102"]);
  for (const id of seen) {
    for (const hop of graph.get(id)!) seen.add(hop.to);
  }
  expect(seen.size).toBe(points.size);
  expect(dataset.places.features).toHaveLength(492);
});

it.each([
  ["3B101", "3A102"], ["3C402", "3D301"], ["3K404", "GYM3-COURT"],
  ["3L504", "3B101"], ["2A103", "BUS_第三エリア前_1"], ["2H101", "3A102"],
  ["3A102", "筑波大学附属中央図書館_追加E01"], ["3A102", "理科系_追加E01"],
])("routes %s to %s in both directions", (a, b) => {
  const forward = routeCampus(network, a, b)!;
  const reverse = routeCampus(network, b, a)!;
  expect(forward.route.pathIds.at(-1)).toBe(b);
  expect(reverse.route.pathIds.at(-1)).toBe(a);
  expect(forward.route.sourceTimeSeconds).toBeCloseTo(reverse.route.sourceTimeSeconds);
});

it.each([
  ["BUS_筑波大学中央_1", 327, 392.0],
  ["BUS_筑波大学中央_2", 338, 406.2],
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

it("uses a supplied 3L doorway on the route to the central bus stop", () => {
  const result = routeCampus(network, "3L103", "BUS_筑波大学中央_1")!;
  expect(result.route.pathIds).toContainEqual(expect.stringMatching(/^3L_1F_E0[12]$/));
  expect(Math.round(result.route.sourceTimeSeconds)).toBe(447);
});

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
    expect(result.route.pathIds.some((id) => id.startsWith("outdoor/"))).toBe(true);
    expect(result.segments.some((s) => s.geometry.type === "LineString" && s.geometry.coordinates.length > 2)).toBe(true);
    expect(result.route.pathIds.at(-1)).toBe(destination);
  }
});
