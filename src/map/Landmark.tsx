import L from "leaflet";
import { Marker, Popup, Tooltip, useMap } from "react-leaflet";
import type { Floor, Places } from "../data/types";
import { floorLabel } from "../ui/labels";

export const doorwayPath = "M4 21V3h12v5m0 8v5H4m4-9h13m-4-4 4 4-4 4";
const symbols = {
  出入口: '<path d="' + doorwayPath + '"/>',
  バス停:
    '<rect x="5" y="3" width="14" height="16" rx="3"/><path d="M5 12h14M8 20v1m8-1v1M8 16h1m6 0h1"/>',
  階段: '<path d="M2 20h5v-5h5v-5h5V5h5M3 11l7-7M4 4h6v6"/>',
  エレベーター:
    '<rect x="3" y="2" width="18" height="20" rx="2"/><path d="M8 16V7m-3 3 3-3 3 3m5-2v9m-3-3 3 3 3-3"/>',
};
export type LandmarkKind = keyof typeof symbols;
export function landmarkIcon(kind: LandmarkKind, active = false) {
  return L.divIcon({
    className:
      "landmark-icon " +
      (kind === "バス停"
        ? "bus-icon"
        : kind === "出入口"
          ? "door-icon"
          : "floor-icon") +
      (active ? " transition-marker" : ""),
    html:
      '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      symbols[kind] +
      "</svg>",
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}
export type Landing = { floor: Floor; coordinates: number[] };
export default function Landmark({
  point,
  destinations,
  onFloorChange,
  onPlaceSelect,
}: {
  point: Places["features"][number];
  destinations: Landing[];
  onFloorChange: (floor: Floor) => void;
  onPlaceSelect?: (id: string) => void;
}) {
  const map = useMap();
  const { id, name, kind, floorId } = point.properties;
  const [lon, lat] = point.geometry.coordinates;
  const bus = kind === "バス停";
  const door = kind === "出入口";
  const selectable = !!onPlaceSelect && (bus || door);
  const label =
    (door &&
    point.properties.buildingId &&
    !name.includes("棟") &&
    !name.includes("体育館")
      ? point.properties.buildingId + "棟 "
      : "") +
    name +
    (bus ? "" : " · " + floorLabel(floorId));
  return (
    <Marker
      position={[lat, lon]}
      icon={landmarkIcon(kind as LandmarkKind)}
      title={label}
      alt={label}
      eventHandlers={
        selectable ? { click: () => onPlaceSelect(id) } : undefined
      }
    >
      <Tooltip>{label}</Tooltip>
      {door && !selectable && (
        <Popup>
          <strong>{label}</strong>
          <div>{point.properties.status ?? "建物出入口"}</div>
        </Popup>
      )}
      {!bus && !door && (
        <Popup>
          <strong>{label}</strong>
          <div className="landing-actions">
            {[...destinations]
              .sort((a, b) => a.floor.localeCompare(b.floor))
              .map((d) => (
                <button
                  key={d.floor}
                  onClick={() => {
                    map.closePopup();
                    onFloorChange(d.floor);
                    map.panTo([d.coordinates[1], d.coordinates[0]]);
                  }}
                >
                  {d.floor > floorId ? "↑" : "↓"} {floorLabel(d.floor)}へ
                </button>
              ))}
          </div>
        </Popup>
      )}
    </Marker>
  );
}
