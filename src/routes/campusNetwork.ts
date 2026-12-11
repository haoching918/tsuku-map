import type { Feature, LineString } from "geojson";
import areaNetwork from "../data/third-area/network.json";
import rawNetwork from "../data/3b/network.json";
import type {
  Dataset,
  Floor,
  Layer,
  Places,
  Route,
  Segment,
  Step,
} from "../data/types";

interface EdgeProps {
  fromId: string;
  toId: string;
  kind: string;
  sourceConfidence: string;
  lengthM: number;
  sourceTimeSeconds: number;
}
type Edge = Feature<LineString, EdgeProps>;
interface Hop {
  to: string;
  edge: Edge;
  reverse: boolean;
}
export type Extension = {
  places: Places["features"];
  nodes: Places["features"];
  rooms: Layer["features"];
  edges: (Edge & Layer["features"][number])[];
  vertical: Edge[];
};

export function buildCampusNetwork(
  base: Dataset,
  bus: Extension & { entrances?: Places["features"] },
) {
  const additions = [rawNetwork, areaNetwork, bus] as unknown as Extension[];
  const extension = {
    places: additions.flatMap((n) => n.places),
    nodes: additions.flatMap((n) => n.nodes),
    rooms: additions.flatMap((n) => n.rooms),
    edges: additions.flatMap((n) => n.edges),
    vertical: additions.flatMap((n) => n.vertical),
  };
  const append = <T>(
    layer: { type: "FeatureCollection"; features: T[] },
    rows: T[],
  ) => ({ ...layer, features: [...layer.features, ...rows] });
  const dataset = {
    ...base,
    places: append(base.places, extension.places),
    nodes: append(base.nodes, extension.nodes),
    rooms: append(base.rooms, extension.rooms),
    edges: append(base.edges, extension.edges),
  };
  const points = new Map(
    [...dataset.places.features, ...dataset.nodes.features].map((f) => [
      f.properties.id,
      f,
    ]),
  );
  const graph = new Map<string, Hop[]>(
    Array.from(points.keys(), (id) => [id, []]),
  );
  for (const e of [
    ...(dataset.edges.features as unknown as Edge[]),
    ...extension.vertical,
  ]) {
    const { fromId, toId } = e.properties;
    graph.get(fromId)!.push({ to: toId, edge: e, reverse: false });
    graph.get(toId)!.push({ to: fromId, edge: e, reverse: true });
  }
  const landings = new Map<string, { floor: Floor; coordinates: number[] }[]>();
  for (const e of extension.vertical) {
    const { fromId, toId } = e.properties;
    for (const [a, b] of [
      [fromId, toId],
      [toId, fromId],
    ]) {
      const target = points.get(b)!;
      landings.set(a, [
        ...(landings.get(a) ?? []),
        {
          floor: target.properties.floorId,
          coordinates: target.geometry.coordinates,
        },
      ]);
    }
  }
  return { dataset, graph, points, landings, entrances: bus.entrances ?? [] };
}

function shortestPath(
  graph: Map<string, Hop[]>,
  origin: string,
  destination: string,
  seconds: (edge: EdgeProps) => number,
) {
  const pending = new Set(graph.keys());
  const distance = new Map([[origin, 0]]);
  const previous = new Map<string, { from: string; hop: Hop }>();
  while (pending.size) {
    let current = "",
      best = Infinity;
    for (const id of pending) {
      const cost = distance.get(id) ?? Infinity;
      if (cost < best) {
        best = cost;
        current = id;
      }
    }
    if (!current || current === destination) break;
    pending.delete(current);
    for (const hop of graph.get(current)!) {
      const cost = best + seconds(hop.edge.properties);
      if (pending.has(hop.to) && cost < (distance.get(hop.to) ?? Infinity)) {
        distance.set(hop.to, cost);
        previous.set(hop.to, { from: current, hop });
      }
    }
  }
  const path: Hop[] = [];
  for (let id = destination; id !== origin; ) {
    const entry = previous.get(id);
    if (!entry) return [];
    path.push(entry.hop);
    id = entry.from;
  }
  return path.reverse();
}

export function routeCampus(
  network: ReturnType<typeof buildCampusNetwork>,
  origin: string,
  destination: string,
) {
  const busTrip = [origin, destination].some(
    (id) => network.points.get(id)?.properties.kind === "バス停",
  );
  // The 12/11 analysis computes horizontal costs before rounding the trip total.
  const seconds = (edge: EdgeProps) =>
    busTrip && edge.lengthM > 0 ? edge.lengthM / 1.2 : edge.sourceTimeSeconds;
  const path = shortestPath(network.graph, origin, destination, seconds);
  if (!path.length) return;
  const route: Route = {
    id: "campus/" + origin + "/" + destination,
    originId: origin,
    destinationId: destination,
    mode: "walk",
    rank: 1,
    assumedSymmetric: true,
    sourceTimeSeconds: 0,
    sourceLengthM: 0,
    pathIds: [origin],
    stepIds: [],
    segmentIds: [],
    floorChanges: 0,
    stairsCount: 0,
    elevatorCount: 0,
    lowConfidenceCount: 0,
  };
  const segments: Segment[] = [];
  const steps: Step[] = [];
  for (const [sequence, hop] of path.entries()) {
    const fromId = route.pathIds.at(-1)!;
    const from = network.points.get(fromId)!,
      to = network.points.get(hop.to)!;
    const fromFloor = from.properties.floorId,
      toFloor = to.properties.floorId;
    const p = hop.edge.properties,
      vertical = fromFloor !== toFloor;
    const id = route.id + "/" + sequence,
      stepId = id + "/step";
    const kind = vertical ? "transition" : "path";
    const props = {
      id,
      routeId: route.id,
      sequence,
      kind,
      fromId,
      toId: hop.to,
      fromFloor,
      toFloor,
      linkKind: p.kind,
      sourceConfidence: p.sourceConfidence,
      arrivalCoordinates: vertical ? to.geometry.coordinates : undefined,
    } as const;
    segments.push({
      type: "Feature",
      properties: props,
      geometry: vertical
        ? from.geometry
        : {
            type: "LineString",
            coordinates: hop.reverse
              ? [...hop.edge.geometry.coordinates].reverse()
              : hop.edge.geometry.coordinates,
          },
    });
    const target =
      (to.properties.kind === "room" ? hop.to + " " : "") + to.properties.name;
    const text = vertical
      ? p.kind + "で" + fromFloor + "から" + toFloor + "へ"
      : p.kind + "を通り、" + target + "へ";
    steps.push({
      id: stepId,
      routeId: route.id,
      sequence,
      kind,
      text,
      fromFloor,
      toFloor,
      segmentIds: [id],
      nodeId: hop.to,
    });
    route.pathIds.push(hop.to);
    route.segmentIds.push(id);
    route.stepIds.push(stepId);
    route.sourceTimeSeconds += seconds(p);
    route.sourceLengthM += p.lengthM;
    if (vertical) {
      route.floorChanges++;
      if (p.kind === "階段") route.stairsCount++;
      else route.elevatorCount++;
    }
    if (p.sourceConfidence === "low") route.lowConfidenceCount++;
  }
  return { route, steps, segments };
}
