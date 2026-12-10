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
} from "react-leaflet";
import L from "leaflet";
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
  selectedPlaceId,
  stepId,
}: {
  dataset: Dataset;
  selectedPlaceId: string | null;
  stepId: string | null;
}) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(
      L.latLngBounds(
        dataset.places.features.map((f) => latlng(f.geometry.coordinates)),
      ).pad(0.28),
    );
  }, [map, dataset]);
  useEffect(() => {
    const p = dataset.places.features.find(
      (f) => f.properties.id === selectedPlaceId,
    );
    if (p) map.panTo(latlng(p.geometry.coordinates));
  }, [map, dataset, selectedPlaceId]);
  useEffect(() => {
    const step = dataset.steps.find((s) => s.id === stepId);
    const p = [...dataset.places.features, ...dataset.nodes.features].find(
      (f) => f.properties.id === step?.nodeId,
    );
    if (p) map.panTo(latlng(p.geometry.coordinates));
  }, [map, dataset, stepId]);
  return null;
}
export default function CampusMap({
  dataset,
  floor,
  route,
  selectedPlaceId,
  onPlaceSelect,
  stepId,
}: {
  dataset: Dataset;
  floor: Floor;
  route: Route | undefined;
  selectedPlaceId: string | null;
  onPlaceSelect: (id: string) => void;
  stepId: string | null;
}) {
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
      (f.properties.fromFloor === floor || f.properties.toFloor === floor),
  );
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
        attributionControl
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
        <ViewEffects
          dataset={dataset}
          selectedPlaceId={selectedPlaceId}
          stepId={stepId}
        />
        <Pane name="room-polygons" style={{ zIndex: 410 }}>
          <GeoJSON
            key={"rooms-" + floor}
            data={rooms}
            style={(f) => ({
              color: f?.properties.boundaryCheck ? "#ac7c4b" : "#a8b7a5",
              weight: 1.2,
              fillColor: f?.properties.boundaryCheck ? "#e9d9ba" : "#f8f5e8",
              fillOpacity: 0.83,
              dashArray: f?.properties.boundaryCheck ? "4 4" : undefined,
            })}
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
              color: "#8ba59a",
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
              color: "#b95732",
              weight: 5,
              opacity: 0.95,
              lineCap: "round",
              lineJoin: "round",
            }}
          />
        </Pane>
        {places.map((f) => (
          <CircleMarker
            key={f.properties.id}
            center={latlng(f.geometry.coordinates)}
            radius={selectedPlaceId === f.properties.id ? 7 : 3.5}
            pathOptions={{
              color: "#fffdf7",
              weight: 2,
              fillColor:
                selectedPlaceId === f.properties.id ? "#b95732" : "#34594d",
              fillOpacity: 1,
            }}
            eventHandlers={{ click: () => onPlaceSelect(f.properties.id) }}
          >
            <Tooltip direction="right" permanent className="room-label">
              {f.properties.id}
            </Tooltip>
          </CircleMarker>
        ))}
        {dataset.nodes.features
          .filter(
            (f) =>
              f.properties.floorId === floor &&
              ["出入口", "階段", "エレベーター"].includes(
                f.properties.kind || "",
              ),
          )
          .map((f) => (
            <CircleMarker
              key={f.properties.id}
              center={latlng(f.geometry.coordinates)}
              radius={4}
              pathOptions={{
                color: "#52796b",
                weight: 1,
                fillColor: "#fffdf7",
                fillOpacity: 1,
              }}
            >
              <Tooltip>
                {f.properties.name} · {floor}
              </Tooltip>
            </CircleMarker>
          ))}
        {transitions.map((f) => {
          const p = f.properties;
          const xy =
            p.toFloor === floor
              ? p.arrivalCoordinates
              : f.geometry.type === "Point"
                ? f.geometry.coordinates
                : undefined;
          return xy ? (
            <Marker
              key={p.id + "-" + floor}
              position={latlng(xy)}
              icon={L.divIcon({
                className: "transition-marker",
                html: "↕",
                iconSize: [26, 26],
                iconAnchor: [13, 13],
              })}
            >
              <Tooltip>
                {p.linkKind} {p.fromFloor} → {p.toFloor}
              </Tooltip>
            </Marker>
          ) : null;
        })}
        {endpoints.map((e) => {
          const p = places.find((f) => f.properties.id === e.id);
          return p ? (
            <Marker
              key={e.text + "-" + e.id}
              position={latlng(p.geometry.coordinates)}
              icon={L.divIcon({
                className: "endpoint-marker endpoint-" + e.text,
                html: e.text,
                iconSize: [28, 34],
                iconAnchor: [14, 32],
              })}
            />
          ) : null;
        })}
      </MapContainer>
      <div className="map-stamp">
        <span className="eyebrow">UNIVERSITY OF TSUKUBA</span>
        <strong>
          3A <span>Building</span>
        </strong>
        <small>{floor} FLOOR PLAN · 徒歩ネットワーク</small>
      </div>
      <div className="map-legend">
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
