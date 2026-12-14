"""Export December 11 outdoor links between stops, entrances and outdoor destinations."""
import heapq
import json
import math
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "network-data/建物外ネットワーク解析_WGS84版"
graph = json.loads((SOURCE / "area_graph_wgs84.json").read_text())
assert graph["epsg"] == 4326
nodes = {n["id"]: n for n in graph["nodes"]}
doors = {f"3A_1F_E0{i}" for i in range(1, 6)}
stops = {k for k, n in nodes.items() if n["kind"] == "バス停"}
assert len(stops) == 2

aliases = {
    "3L_追加E01": "3L-S", "3K_追加E02": "3K-S", "第3体育館_追加E01": "GYM3-S",
    "工学系学系M_追加E01": "M-E", "O529": "E-OUT", "PARK_水色01_snap": "F-OUT",
}
# Shared first-floor entrances with matching IDs and WGS84 positions in the indoor export.
doors.update({"2A_1F_E01", "2H_1F_E01", "3C_1F_E01", "3C_1F_E02", "3C_1F_E03"})
terminals = doors | stops | set(aliases)

# Use the supplied geographic coordinates throughout, including intermediate bends.
def position(node):
    return [node["lon"], node["lat"]]


adj = defaultdict(list)
edges = {}
for e in graph["edges"]:
    if e["kind"] in {"屋外歩道", "屋外車道", "接続点", "出入口接続", "扉（屋内外）"}:
        a_id, b_id = e["a"], e["b"]
        key = tuple(sorted([a_id, b_id]))
        edges[key] = e
        adj[a_id].append((b_id, e["sec"]))
        adj[b_id].append((a_id, e["sec"]))

used = set()
for stop in sorted(terminals):
    costs, previous, queue = {stop: 0}, {}, [(0, stop)]
    while queue:
        cost, here = heapq.heappop(queue)
        if cost != costs[here]:
            continue
        for there, seconds in adj[here]:
            total = cost + seconds
            if total < costs.get(there, math.inf):
                costs[there], previous[there] = total, here
                heapq.heappush(queue, (total, there))
    for target in terminals:
        while target != stop:
            parent = previous[target]
            used.add(tuple(sorted([parent, target])))
            target = parent

geometry = {}
for row in json.loads((SOURCE / "area_edges.geojson").read_text())["features"]:
    props = row["properties"]
    key = tuple(sorted([props["A"], props["B"]]))
    if key in used:
        geometry[key] = row["geometry"]["coordinates"]


def uid(k):
    return k if k in doors | stops else aliases.get(k, "1211/" + k)


def feature(shape, coords, **properties):
    return dict(type="Feature", geometry=dict(type=shape, coordinates=coords), properties=properties)


out = dict(places=[], nodes=[], edges=[], vertical=[], rooms=[])
out["portals"] = {uid(k): position(nodes[k]) for k in aliases}
# Display the handoff's doorway inventory separately from the routable graph.
# Some doors have no network connection, and nearby plan points may differ.
out["entrances"] = []
for row in json.loads((SOURCE / "area_points.geojson").read_text())["features"]:
    r = row["properties"]
    if "出入口" in r["TYPE"]:
        out["entrances"].append(feature("Point", row["geometry"]["coordinates"],
            id=r["ID"], name=r["NAME"], floorId="1F", kind="出入口",
            status="12月11日版・屋外側" + ("（経路未接続）" if r["REACH"]=="NG" else "")))

for k in sorted({k for pair in used for k in pair} - doors - set(aliases)):
    n = nodes[k]
    row = feature("Point", position(n), id=uid(k), floorId="1F",
                  buildingId="屋外", kind=n["kind"], name=n["name"] or "屋外通路",
                  sourceConfidence="mid")
    out["places" if k in stops else "nodes"].append(row)
for key in sorted(used):
    e = edges[key]
    first, last = nodes[e["a"]], nodes[e["b"]]
    coords = geometry[key]
    origin = position(first)
    if math.dist(origin, coords[0]) > math.dist(origin, coords[-1]):
        coords = coords[::-1]
    for index, node in [(0, first), (-1, last)]:
        lon, lat = position(node)
        dx, dy = coords[index][0] - lon, coords[index][1] - lat
        assert math.hypot(dx * 90030, dy * 110970) < 0.2, key
        coords[index] = position(node)
    out["edges"].append(feature("LineString", coords, id="1211/"+"~".join(key),
        fromId=uid(e["a"]), toId=uid(e["b"]), floorId="1F", kind=e["kind"],
        sourceConfidence="mid", lengthM=e["len_m"], sourceTimeSeconds=e["sec"]))
(ROOT / "public/data/bus-stops/network.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":"))+"\n")
