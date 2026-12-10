import type { Dataset, Manifest } from "./types";
const files = [
  "places.geojson",
  "nodes.geojson",
  "rooms.geojson",
  "edges.geojson",
  "routes.json",
  "route-segments.geojson",
  "directions.json",
];
const fail = (message: string): never => {
  throw new Error(`データ整合エラー：${message}`);
};
const finite = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;
const floors = new Set(["1F", "2F", "3F", "4F", "5F"]);
function coordinate(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    value.every((v) => typeof v === "number" && Number.isFinite(v)) &&
    Math.abs(value[0]) <= 180 &&
    Math.abs(value[1]) <= 90
  );
}
export function validateDataset(d: Dataset): void {
  if (d.manifest.schemaVersion !== 1 || !d.manifest.datasetVersion)
    fail("対応していない版");
  const points = new Map<string, Dataset["places"]["features"][number]>();
  for (const layer of [d.places, d.nodes]) {
    if (layer.type !== "FeatureCollection" || !Array.isArray(layer.features))
      fail("地点形式");
    for (const f of layer.features) {
      const p = f.properties;
      if (
        !p?.id ||
        points.has(p.id) ||
        typeof p.name !== "string" ||
        !floors.has(p.floorId) ||
        f.geometry?.type !== "Point" ||
        !coordinate(f.geometry.coordinates)
      )
        fail("地点・座標・階");
      points.set(p.id, f);
    }
  }
  for (const layer of [d.rooms, d.edges])
    if (layer.type !== "FeatureCollection" || !Array.isArray(layer.features))
      fail("形状形式");
  if (
    d.segments.type !== "FeatureCollection" ||
    !Array.isArray(d.segments.features) ||
    !Array.isArray(d.steps) ||
    !Array.isArray(d.routes)
  )
    fail("経路形式");
  const segments = new Map<string, Dataset["segments"]["features"][number]>();
  for (const f of d.segments.features) {
    const p = f.properties;
    if (
      !p?.id ||
      segments.has(p.id) ||
      !points.has(p.fromId) ||
      !points.has(p.toId) ||
      !floors.has(p.fromFloor) ||
      !floors.has(p.toFloor)
    )
      fail("区間参照");
    if (
      points.get(p.fromId)!.properties.floorId !== p.fromFloor ||
      points.get(p.toId)!.properties.floorId !== p.toFloor
    )
      fail("区間の階参照");
    if (p.kind === "path") {
      if (
        f.geometry?.type !== "LineString" ||
        f.geometry.coordinates.length < 2 ||
        !f.geometry.coordinates.every(coordinate) ||
        p.fromFloor !== p.toFloor
      )
        fail("区間形状");
    } else if (p.kind === "transition") {
      if (
        f.geometry?.type !== "Point" ||
        !coordinate(f.geometry.coordinates) ||
        !coordinate(p.arrivalCoordinates) ||
        p.fromFloor === p.toFloor
      )
        fail("階移動の座標");
    } else fail("区間種別");
    segments.set(p.id, f);
  }
  const steps = new Map<string, Dataset["steps"][number]>();
  for (const s of d.steps) {
    if (
      !s.id ||
      steps.has(s.id) ||
      !points.has(s.nodeId) ||
      typeof s.text !== "string" ||
      !Array.isArray(s.segmentIds) ||
      !s.segmentIds.every((id) => segments.has(id))
    )
      fail("案内参照");
    steps.set(s.id, s);
  }
  const routeIds = new Set<string>();
  const placeIds = new Set(d.places.features.map((f) => f.properties.id));
  for (const r of d.routes) {
    if (
      !r.id ||
      routeIds.has(r.id) ||
      !placeIds.has(r.originId) ||
      !placeIds.has(r.destinationId) ||
      r.mode !== "walk" ||
      ![1, 2].includes(r.rank) ||
      !finite(r.sourceTimeSeconds) ||
      !finite(r.sourceLengthM)
    )
      fail("経路形式");
    if (
      !Array.isArray(r.pathIds) ||
      r.pathIds[0] !== r.originId ||
      r.pathIds.at(-1) !== r.destinationId ||
      !r.pathIds.every((id) => points.has(id)) ||
      !Array.isArray(r.segmentIds) ||
      !Array.isArray(r.stepIds) ||
      r.segmentIds.length !== r.pathIds.length - 1 ||
      r.stepIds.length !== r.segmentIds.length
    )
      fail("経路参照");
    r.segmentIds.forEach((id, i) => {
      const segment = segments.get(id),
        step = steps.get(r.stepIds[i]);
      const p = segment?.properties;
      if (
        !p ||
        p.routeId !== r.id ||
        p.sequence !== i ||
        p.fromId !== r.pathIds[i] ||
        p.toId !== r.pathIds[i + 1] ||
        !step ||
        step.routeId !== r.id ||
        step.sequence !== i ||
        step.nodeId !== p.toId ||
        step.fromFloor !== p.fromFloor ||
        step.toFloor !== p.toFloor ||
        step.kind !== p.kind ||
        step.segmentIds.length !== 1 ||
        step.segmentIds[0] !== id
      )
        fail("経路の順序・所有参照");
    });
    routeIds.add(r.id);
  }
  if (
    d.segments.features.some((f) => !routeIds.has(f.properties.routeId)) ||
    d.steps.some((s) => !routeIds.has(s.routeId))
  )
    fail("経路の参照");
  if (d.routes.length !== d.manifest.counts.routeCount) fail("件数");
}
export async function loadDataset(
  baseUrl: string,
  fetcher: typeof fetch = fetch,
): Promise<Dataset> {
  async function read(name: string) {
    const response = await fetcher(`${baseUrl}${name}`);
    if (!response.ok)
      throw new Error(`データ読込に失敗しました（${response.status}）`);
    return response.text();
  }
  const manifest = JSON.parse(await read("manifest.json")) as Manifest;
  if (manifest.schemaVersion !== 1 || typeof manifest.files !== "object")
    fail("manifest");
  const parsed = await Promise.all(
    files.map(async (name) => {
      const raw = await read(name);
      const hash = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(raw),
      );
      const hex = Array.from(new Uint8Array(hash), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      if (hex !== manifest.files[name]) fail(`${name}の版が一致しません`);
      return JSON.parse(raw);
    }),
  );
  const [places, nodes, rooms, edges, routes, segments, steps] = parsed;
  const dataset = {
    manifest,
    places,
    nodes,
    rooms,
    edges,
    routes,
    segments,
    steps,
  } as Dataset;
  validateDataset(dataset);
  return dataset;
}
