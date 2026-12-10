import type { Feature, FeatureCollection, Point, Geometry } from "geojson";
export type Floor = "1F" | "2F" | "3F" | "4F" | "5F";
export interface Props {
  buildingId?: string;
  id: string;
  name: string;
  floorId: Floor;
  sourceConfidence?: string;
  kind?: string;
  boundaryCheck?: boolean;
  status?: string;
}
export type Places = FeatureCollection<Point, Props>;
export type Layer = FeatureCollection<Geometry, Props>;
export interface Route {
  id: string;
  originId: string;
  destinationId: string;
  mode: "walk";
  rank: number;
  assumedSymmetric: boolean;
  sourceTimeSeconds: number;
  sourceLengthM: number;
  pathIds: string[];
  segmentIds: string[];
  stepIds: string[];
  lowConfidenceCount: number;
  floorChanges: number;
  stairsCount: number;
  elevatorCount: number;
}
export interface SegmentProps {
  id: string;
  routeId: string;
  sequence: number;
  kind: "path" | "transition";
  fromId: string;
  toId: string;
  fromFloor: Floor;
  toFloor: Floor;
  sourceConfidence: string;
  linkKind: string;
  arrivalCoordinates?: number[];
}
export type Segment = Feature<Geometry, SegmentProps>;
export interface Step {
  id: string;
  routeId: string;
  sequence: number;
  kind: "path" | "transition";
  text: string;
  fromFloor: Floor;
  toFloor: Floor;
  segmentIds: string[];
  nodeId: string;
}
export interface Manifest {
  schemaVersion: number;
  datasetId: string;
  datasetVersion: string;
  generatedAt: string;
  verifiedAt: null | string;
  reversePolicy: "assumed_symmetric";
  files: Record<string, string>;
  coverage: { floors: Floor[]; partialFloors: Floor[] };
  counts: {
    routeCount: number;
    pointCount: number;
    edgeCount: number;
    verticalCount: number;
  };
  costModel: {
    walkSpeedMps: number;
    stairsSecondsPerFloor: number;
    elevatorSecondsPerFloor: number;
  };
}
export interface Dataset {
  manifest: Manifest;
  places: Places;
  nodes: Places;
  rooms: Layer;
  edges: Layer;
  routes: Route[];
  segments: FeatureCollection<Geometry, SegmentProps>;
  steps: Step[];
}
