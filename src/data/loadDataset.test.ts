import { expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { loadDataset, validateDataset } from "./loadDataset";
const names = [
  "manifest.json",
  "places.geojson",
  "nodes.geojson",
  "rooms.geojson",
  "edges.geojson",
  "routes.json",
  "route-segments.geojson",
  "directions.json",
];
const files = Object.fromEntries(
  names.map((n) => [n, readFileSync(`public/data/3a/${n}`, "utf8")]),
);
function mockFetch() {
  return vi.fn(async (input: RequestInfo | URL) => {
    const n = String(input).split("/").pop()!;
    return new Response(files[n], { status: files[n] ? 200 : 404 });
  });
}
it("loads and verifies actual release from subpath", async () => {
  const fetcher = mockFetch();
  const d = await loadDataset("/tsuku-map/data/3a/", fetcher);
  expect(d.routes).toHaveLength(2053);
  expect(
    fetcher.mock.calls.every(([url]) => String(url).startsWith("/tsuku-map/")),
  ).toBe(true);
});
it("rejects hash mismatch", async () => {
  const fetcher = mockFetch();
  fetcher.mockImplementation(async (input) => {
    const n = String(input).split("/").pop()!;
    return new Response(n === "routes.json" ? "[]" : files[n]);
  });
  await expect(loadDataset("/data/3a/", fetcher)).rejects.toThrow(/整合/);
});
it("distinguishes failed fetch", async () => {
  await expect(
    loadDataset("/data/3a/", async () => new Response("", { status: 503 })),
  ).rejects.toThrow(/読込/);
});
it("rejects unresolved route IDs after parsing", async () => {
  const d = await loadDataset("/data/3a/", mockFetch());
  d.routes[0].pathIds.push("missing");
  expect(() => validateDataset(d)).toThrow(/参照/);
});
it("rejects segment and step references borrowed from another route", async () => {
  const d = await loadDataset("/data/3a/", mockFetch());
  d.routes[0].segmentIds = d.routes[1].segmentIds;
  d.routes[0].stepIds = d.routes[1].stepIds;
  expect(() => validateDataset(d)).toThrow(/参照|経路/);
});
it("rejects transition with missing arrival coordinates", async () => {
  const d = await loadDataset("/data/3a/", mockFetch());
  const s = d.segments.features.find(
    (f) => f.properties.kind === "transition",
  )!;
  delete s.properties.arrivalCoordinates;
  expect(() => validateDataset(d)).toThrow(/階移動|座標/);
});
it("rejects geometry inconsistent with a path segment", async () => {
  const d = await loadDataset("/data/3a/", mockFetch());
  const s = d.segments.features.find((f) => f.properties.kind === "path")!;
  s.geometry = { type: "Point", coordinates: [140.1, 36.1] };
  expect(() => validateDataset(d)).toThrow(/形状|区間/);
});
