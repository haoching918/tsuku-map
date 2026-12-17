"""Export the December 17 final outdoor walking network."""
import json
import math
from collections import defaultdict, deque
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "network-data/建物外ネットワーク解析_WGS84版_v2.0/【Final】建物外1217_WGS84"
graph = json.loads((SOURCE / "area_graph_wgs84.json").read_text())
assert graph["epsg"] == 4326
nodes = {n["id"]: n for n in graph["nodes"]}
doors = {f"3A_1F_E0{i}" for i in range(1, 6)}
stops = {k for k, n in nodes.items() if n["kind"] == "バス停"}
parking = {k for k, n in nodes.items() if n["kind"] == "駐輪場"}

destination_doors = {"筑波大学附属中央図書館_追加E01": "中央図書館 出入口", "理科系_追加E01": "理科系棟 出入口"}
destinations = stops | parking | destination_doors.keys()

aliases = {
    "3L_追加E01": "3L-S", "3K_追加E02": "3K-S", "第3体育館_追加E01": "GYM3-S",
    "工学系学系M_追加E01": "M-E", "O837": "E-OUT", "PARK_水色01_snap": "F-OUT",
}
# Shared first-floor entrances with matching IDs and WGS84 positions in the indoor export.
doors.update({"3L_1F_E01", "3L_1F_E02", "2A_1F_E01", "2H_1F_E01", "3C_1F_E01", "3C_1F_E02", "3C_1F_E03"})
terminals = doors | destinations | set(aliases)

# Use the supplied geographic coordinates throughout, including intermediate bends.
def position(node):
    return [node["lon"], node["lat"]]


adj = defaultdict(list)
edges = {}
for e in graph["edges"]:
    if e["kind"] in {"屋外歩道", "屋外車道", "接続点", "出入口接続", "扉（屋内外）", "上下接続", "屋外階段", "ペデ(上層)"}:
        a_id, b_id = e["a"], e["b"]
        key = tuple(sorted([a_id, b_id]))
        edges[key] = e
        adj[a_id].append(b_id)
        adj[b_id].append(a_id)

connected = {"3A_1F_E01"}
queue = deque(connected)
while queue:
    here = queue.popleft()
    for there in adj[here]:
        if there not in connected:
            connected.add(there)
            queue.append(there)
assert terminals <= connected, terminals - connected
used = {key for key in edges if key[0] in connected}

geometry = {}
for row in json.loads((SOURCE / "area_edges.geojson").read_text())["features"]:
    props = row["properties"]
    key = tuple(sorted([props["A"], props["B"]]))
    if key in used:
        geometry[key] = row["geometry"]["coordinates"]


def uid(k):
    return k if k in doors | destinations else aliases.get(k, "outdoor/" + k)


def feature(shape, coords, **properties):
    return dict(type="Feature", geometry=dict(type=shape, coordinates=coords), properties=properties)


out = dict(places=[], nodes=[], edges=[], vertical=[], rooms=[])
out["portals"] = {uid(k): position(nodes[k]) for k in aliases}
# Display the handoff's doorway inventory separately from the routable graph.
# Some doors have no network connection, and nearby plan points may differ.
out["entrances"] = []
for row in json.loads((SOURCE / "area_points.geojson").read_text())["features"]:
    r = row["properties"]
    if "出入口" in r["TYPE"] and r["ID"] not in destination_doors:
        out["entrances"].append(feature("Point", row["geometry"]["coordinates"],
            id=r["ID"], name=r["NAME"], floorId="1F", kind="出入口",
            status="12月17日最終版・屋外側" + ("（経路未接続）" if r["REACH"]=="NG" else "")))

for k in sorted({k for pair in used for k in pair} - doors - set(aliases)):
    n = nodes[k]
    row = feature("Point", position(n), id=uid(k), floorId="1F",
                  buildingId="屋外", kind=n["kind"], name=destination_doors.get(k) or n["name"] or "屋外通路",
                  sourceConfidence="mid")
    out["places" if k in destinations else "nodes"].append(row)
for key in sorted(used):
    e = edges[key]
    first, last = nodes[e["a"]], nodes[e["b"]]
    if key not in geometry and e["kind"] == "扉（屋内外）" and e["len_m"] <= 0.1:
        # Both 3L thresholds are graph-only links in v2.0.
        geometry[key] = [position(first), position(last)]
    coords = geometry[key]
    origin = position(first)
    if math.dist(origin, coords[0]) > math.dist(origin, coords[-1]):
        coords = coords[::-1]
    for index, node in [(0, first), (-1, last)]:
        lon, lat = position(node)
        dx, dy = coords[index][0] - lon, coords[index][1] - lat
        assert math.hypot(dx * 90030, dy * 110970) < 0.3, key
        coords[index] = position(node)
    out["edges"].append(feature("LineString", coords, id="outdoor/"+"~".join(key),
        fromId=uid(e["a"]), toId=uid(e["b"]), floorId="1F", kind=e["kind"],
        sourceConfidence="mid", lengthM=e["len_m"], sourceTimeSeconds=e["sec"]))
(ROOT / "public/data/bus-stops/network.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":"))+"\n")
