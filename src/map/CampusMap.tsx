import { useEffect, useMemo, useState } from "react";
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  Pane,
  CircleMarker,
  Tooltip,
  Marker,
  useMap,
  ZoomControl,
  AttributionControl,
} from "react-leaflet";
import Landmark, { doorwayPath, landmarkIcon, type Landing } from "./Landmark";
import L from "leaflet";
import { floorLabel, japaneseLabel } from "../ui/labels";
import type { Dataset, Floor, Route } from "../data/types";
import type { Feature, Geometry, Polygon, MultiPolygon } from "geojson";
function containsRing(x: number, y: number, ring: number[][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i],
      [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside;
}
function contains(g: Geometry, x: number, y: number) {
  if (g.type !== "Polygon" && g.type !== "MultiPolygon") return false;
  const polys =
    g.type === "Polygon"
      ? [(g as Polygon).coordinates]
      : (g as MultiPolygon).coordinates;
  return polys.some(
    (poly) =>
      containsRing(x, y, poly[0]) &&
      !poly.slice(1).some((r) => containsRing(x, y, r)),
  );
}
const latlng = (p: number[]): L.LatLngTuple => [p[1], p[0]];
function ViewEffects({
  dataset,
  route,
  selectedPlaceId,
  stepId,
  floor,
}: {
  dataset: Dataset;
  route: Route | undefined;
  selectedPlaceId: string | null;
  stepId: string | null;
  floor: Floor;
}) {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  useEffect(() => {
    const path = new Set(route?.pathIds);
    const points = [...dataset.places.features, ...dataset.nodes.features];
    const visible = path.size
      ? points.filter((f) => path.has(f.properties.id))
      : points;
    map.fitBounds(
      L.latLngBounds(visible.map((f) => latlng(f.geometry.coordinates))).pad(
        0.25,
      ),
      { maxZoom: 20 },
    );
  }, [map, dataset.places, dataset.nodes, route]);
  useEffect(() => {
    const p = dataset.places.features.find(
      (f) => f.properties.id === selectedPlaceId,
    );
    if (p) map.panTo(latlng(p.geometry.coordinates));
  }, [map, dataset, selectedPlaceId]);
  useEffect(() => {
    const step = dataset.steps.find((s) => s.id === stepId);
    const segments = dataset.segments.features.filter((f) =>
      step?.segmentIds.includes(f.properties.id),
    );
    const coordinates = segments.flatMap((f) => {
      if (f.geometry.type === "LineString" && f.properties.fromFloor === floor)
        return f.geometry.coordinates;
      if (f.geometry.type === "Point") {
        if (f.properties.toFloor === floor)
          return f.properties.arrivalCoordinates
            ? [f.properties.arrivalCoordinates]
            : [];
        if (f.properties.fromFloor === floor) return [f.geometry.coordinates];
      }
      return [];
    });
    if (coordinates.length > 1)
      map.fitBounds(L.latLngBounds(coordinates.map(latlng)).pad(0.5), {
        maxZoom: 21,
      });
    else if (coordinates.length) map.panTo(latlng(coordinates[0]));
  }, [map, dataset, stepId, floor]);
  return null;
}
export default function CampusMap({
  dataset,
  entrances,
  landings,
  onFloorChange,
  floor,
  route,
  selectedPlaceId,
  onPlaceSelect,
  stepId,
  onStepSelect,
}: {
  dataset: Dataset;
  entrances: Dataset["places"]["features"];
  landings: Map<string, Landing[]>;
  onFloorChange: (floor: Floor) => void;
  floor: Floor;
  route: Route | undefined;
  selectedPlaceId: string | null;
  onPlaceSelect: (id: string) => void;
  stepId: string | null;
  onStepSelect: (id: string, floor?: Floor) => void;
}) {
  const [legendOpen, setLegendOpen] = useState(false);
  const [tileError, setTileError] = useState(false);
  const [candidates, setCandidates] = useState<string[]>([]);
  const rooms = useMemo(
    () => ({
      ...dataset.rooms,
      features: dataset.rooms.features.filter(
        (f) => f.properties.floorId === floor,
      ),
    }),
    [dataset, floor],
  );
  const edges = useMemo(
    () => ({
      ...dataset.edges,
      features: dataset.edges.features.filter(
        (f) => f.properties.floorId === floor,
      ),
    }),
    [dataset, floor],
  );
  const routeIds = useMemo(() => new Set(route?.segmentIds || []), [route]);
  const active = useMemo(
    () => ({
      ...dataset.segments,
      features: dataset.segments.features.filter(
        (f) =>
          routeIds.has(f.properties.id) &&
          f.properties.kind === "path" &&
          f.properties.fromFloor === floor,
      ),
    }),
    [dataset, routeIds, floor],
  );
  const transitions = dataset.segments.features.filter(
    (f) =>
      routeIds.has(f.properties.id) &&
      f.properties.kind === "transition" &&
      f.properties.fromFloor === floor,
  );
  // Only forward transitions are actionable; stop at the final route floor.
  const transitionMarkers = new Map<string, (typeof transitions)[number]>();
  for (const segment of transitions) {
    const p = segment.properties;
    const xy =
      p.fromFloor === floor && segment.geometry.type === "Point"
        ? segment.geometry.coordinates
        : p.arrivalCoordinates;
    if (!xy) continue;
    const key = xy.join(",");
    if (!transitionMarkers.has(key) || p.fromFloor === floor)
      transitionMarkers.set(key, segment);
  }
  const selectedStep = dataset.steps.find(
    (s) => s.id === stepId && route?.stepIds.includes(s.id),
  );
  const selectedSegments = {
    ...active,
    features: active.features.filter((f) =>
      selectedStep?.segmentIds.includes(f.properties.id),
    ),
  };
  const selectedSegment = dataset.segments.features.find((f) =>
    selectedStep?.segmentIds.includes(f.properties.id),
  );
  const selectedCoordinates =
    selectedSegment?.properties.toFloor === floor
      ? selectedSegment.geometry.type === "LineString"
        ? selectedSegment.geometry.coordinates.at(-1)
        : selectedSegment.properties.arrivalCoordinates
      : selectedSegment?.properties.fromFloor === floor &&
          selectedSegment.geometry.type === "Point"
        ? selectedSegment.geometry.coordinates
        : undefined;
  const places = dataset.places.features.filter(
    (f) => f.properties.floorId === floor,
  );
  const endpoints = [
    { id: route?.originId, text: "A" },
    { id: route?.destinationId, text: "B" },
  ];
  return (
    <div className="map-shell">
      <MapContainer
        className="campus-map"
        center={[36.1105, 140.1006]}
        zoom={20}
        maxZoom={22}
        zoomControl={false}
        attributionControl={false}
      >
        <TileLayer
          url="https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png"
          maxNativeZoom={18}
          maxZoom={22}
          attribution={
            '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener noreferrer">地理院タイル（国土地理院）</a>'
          }
          eventHandlers={{ tileerror: () => setTileError(true) }}
        />
        <ZoomControl position="bottomright" />
        <AttributionControl prefix={false} />
        <ViewEffects
          route={route}
          dataset={dataset}
          selectedPlaceId={selectedPlaceId}
          stepId={stepId}
          floor={floor}
        />
        <Pane name="room-polygons" style={{ zIndex: 410 }}>
          <GeoJSON
            key={"rooms-" + floor}
            data={rooms}
            style={{
              color: "#b5abc3",
              weight: 1.2,
              fillColor: "#f5f2fa",
              fillOpacity: 0.83,
            }}
            onEachFeature={(f: Feature, layer: L.Layer) => {
              layer.on("click", (e: L.LeafletMouseEvent) => {
                const hits = rooms.features.filter((r) =>
                  contains(r.geometry, e.latlng.lng, e.latlng.lat),
                );
                setCandidates(hits.map((r) => r.properties.id));
                if (hits.length === 1) onPlaceSelect(String(f.properties?.id));
              });
            }}
          />
        </Pane>
        <Pane name="network" style={{ zIndex: 420 }}>
          <GeoJSON
            key={"edges-" + floor}
            data={edges}
            interactive={false}
            style={{
              color: "#b7aac9",
              weight: 2,
              dashArray: "3 6",
              opacity: 0.65,
            }}
          />
        </Pane>
        <Pane name="active-route" style={{ zIndex: 430 }}>
          <GeoJSON
            key={"route-" + floor + "-" + route?.id}
            data={active}
            interactive={false}
            style={{
              color: "#47216d",
              weight: 5,
              opacity: 0.95,
              lineCap: "round",
              lineJoin: "round",
            }}
          />
        </Pane>
        <Pane name="selected-step" style={{ zIndex: 440 }}>
          <GeoJSON
            key={"selected-" + stepId + "-" + floor}
            data={selectedSegments}
            interactive={false}
            style={{
              color: "#d47c16",
              weight: 8,
              opacity: 1,
              className: "selected-step-path",
            }}
          />
        </Pane>
        {selectedCoordinates && selectedStep && (
          <Marker
            position={latlng(selectedCoordinates)}
            zIndexOffset={1000}
            interactive={false}
            title="選択した地点"
            alt="選択した地点"
            icon={L.divIcon({
              className: "selected-step-marker",
              html: "●",
              iconSize: [24, 24],
              iconAnchor: [12, 12],
            })}
          />
        )}
        {places
          .filter((f) => ["バス停", "出入口"].includes(f.properties.kind ?? ""))
          .map((f) => (
            <Landmark
              key={f.properties.id}
              point={f}
              destinations={[]}
              onFloorChange={onFloorChange}
              onPlaceSelect={onPlaceSelect}
            />
          ))}
        {dataset.nodes.features
          .filter(
            (f) =>
              f.properties.floorId === floor &&
              (f.properties.kind === "階段" ||
                f.properties.kind === "エレベーター"),
          )
          .map((f) => (
            <Landmark
              key={f.properties.id}
              point={f}
              destinations={landings.get(f.properties.id) ?? []}
              onFloorChange={onFloorChange}
              onPlaceSelect={onPlaceSelect}
            />
          ))}
        {places
          .filter(
            (f) => !["バス停", "出入口"].includes(f.properties.kind ?? ""),
          )
          .map((f) => (
            <CircleMarker
              key={f.properties.id}
              center={latlng(f.geometry.coordinates)}
              radius={selectedPlaceId === f.properties.id ? 7 : 3.5}
              pathOptions={{
                color: "#ffffff",
                weight: 2,
                fillColor:
                  selectedPlaceId === f.properties.id ? "#47216d" : "#6a438c",
                fillOpacity: 1,
              }}
              eventHandlers={{ click: () => onPlaceSelect(f.properties.id) }}
            >
              <Tooltip direction="right" permanent className="room-label">
                {f.properties.id}
              </Tooltip>
            </CircleMarker>
          ))}
        {[...entrances, ...dataset.nodes.features]
          .filter(
            (f) =>
              f.properties.floorId === floor &&
              f.properties.kind === "出入口" &&
              !f.properties.id.startsWith("outdoor/"), // exterior attachment for the same 3A doorway
          )
          .map((f) => (
            <Landmark
              key={f.properties.id}
              point={f}
              destinations={[]}
              onFloorChange={onFloorChange}
            />
          ))}
        {[...transitionMarkers.values()].map((f) => {
          const p = f.properties;
          const xy =
            p.toFloor === floor
              ? p.arrivalCoordinates
              : f.geometry.type === "Point"
                ? f.geometry.coordinates
                : undefined;
          const targetFloor = p.fromFloor === floor ? p.toFloor : p.fromFloor;
          const label =
            "地図：" +
            japaneseLabel(p.linkKind) +
            "で" +
            floorLabel(targetFloor) +
            "へ移動";
          return xy ? (
            <Marker
              key={p.id + "-" + floor}
              position={latlng(xy)}
              alt={label}
              title={label}
              eventHandlers={{
                click: () => {
                  const step = dataset.steps.find(
                    (s) =>
                      route?.stepIds.includes(s.id) &&
                      s.segmentIds.includes(p.id),
                  );
                  if (step) onStepSelect(step.id, targetFloor);
                },
                keydown: (event) => {
                  const key = (event.originalEvent as KeyboardEvent).key;
                  if (key === "Enter" || key === " ") {
                    L.DomEvent.preventDefault(event.originalEvent);
                    const step = dataset.steps.find(
                      (s) =>
                        route?.stepIds.includes(s.id) &&
                        s.segmentIds.includes(p.id),
                    );
                    if (step) onStepSelect(step.id, targetFloor);
                  }
                },
              }}
              zIndexOffset={700}
              icon={landmarkIcon(
                p.linkKind === "階段" ? "階段" : "エレベーター",
                true,
              )}
            >
              <Tooltip>
                {japaneseLabel(p.linkKind)} {floorLabel(p.fromFloor)} →{" "}
                {floorLabel(p.toFloor)}
              </Tooltip>
            </Marker>
          ) : null;
        })}
        {endpoints.map((e) => {
          const p = places.find((f) => f.properties.id === e.id);
          return p ? (
            <Marker
              key={e.text + "-" + e.id}
              interactive={false}
              position={latlng(p.geometry.coordinates)}
              alt={e.text === "A" ? "出発地" : "目的地"}
              icon={L.divIcon({
                className: "endpoint-marker endpoint-" + e.text,
                html: e.text === "A" ? "出" : "着",
                iconSize: [28, 34],
                iconAnchor: [14, 32],
              })}
            />
          ) : null;
        })}
      </MapContainer>
      <div className="map-stamp">
        <span className="eyebrow">筑波大学 第3エリア</span>
        <strong>第二・第三エリア</strong>
        <small>{floorLabel(floor)} · 徒歩経路</small>
      </div>
      <button className="legend-toggle" aria-expanded={legendOpen} aria-controls="map-legend"
        onClick={() => setLegendOpen(!legendOpen)}>凡例</button>
      <div id="map-legend" className={"map-legend" + (legendOpen ? " open" : "")}>
        <span>
          <svg className="door-key" aria-hidden="true" viewBox="0 0 24 24">
            <path d={doorwayPath} />
          </svg>
          建物出入口
        </span>
        <span>
          <i className="legend-route" />
          選択した経路
        </span>
        <span>
          <i className="legend-network" />
          収録経路
        </span>
        <span>
          <i className="legend-room" />
          部屋
        </span>
      </div>
      {tileError && (
        <div className="tile-notice" role="status">
          背景地図を取得できません。
          <span>建物・経路データは表示できます。</span>
        </div>
      )}
      {candidates.length > 1 && (
        <div className="candidate-popup">
          <strong>重なる部屋の候補</strong>
          {candidates.map((id) => (
            <button
              key={id}
              onClick={() => {
                onPlaceSelect(id);
                setCandidates([]);
              }}
            >
              {id}
            </button>
          ))}
          <button onClick={() => setCandidates([])}>閉じる</button>
        </div>
      )}
    </div>
  );
}
