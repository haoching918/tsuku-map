"""Export December 11 outdoor links between stops, entrances and outdoor destinations."""
import csv
import heapq
import json
import math
from collections import defaultdict
from pathlib import Path

import shapefile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "network-data/解析_第三エリア_1211"
graph = json.loads((SOURCE / "area_graph.json").read_text())
assert graph["epsg"] == 6677
nodes = {n["id"]: n for n in graph["nodes"]}
doors = {f"3A_1F_E0{i}" for i in range(1, 6)}
stops = {k for k, n in nodes.items() if n["kind"] == "バス停"}
assert len(stops) == 2

aliases = {
    "3L_追加E01": "3L-S", "3K_追加E02": "3K-S", "第3体育館_追加E01": "GYM3-S",
    "工学系学系M_追加E01": "M-E", "O529": "E-OUT", "PARK_水色01_snap": "F-OUT",
}
terminals = doors | stops | set(aliases)

# Local affine registration against the identical 3A points in both releases.
# The release's projected coordinates are metres; public GeoJSON is longitude/latitude.
base = {p["properties"]["id"]: p["geometry"]["coordinates"]
        for layer in ("places", "nodes")
        for p in json.loads((ROOT / f"public/data/3a/{layer}.geojson").read_text())["features"]}
a, b, c = [nodes[k] for k in ("3A_1F_E01", "3A_1F_E02", "3A_1F_E05")]
u, v, w = [base[n["id"]] for n in (a, b, c)]
bx, by, cx, cy = b["x"]-a["x"], b["y"]-a["y"], c["x"]-a["x"], c["y"]-a["y"]
det = bx*cy-by*cx


def coordinates(x, y):
    dx, dy = x-a["x"], y-a["y"]
    s, t = (dx*cy-dy*cx)/det, (bx*dy-by*dx)/det
    return [round(u[i] + s*(v[i]-u[i]) + t*(w[i]-u[i]), 9) for i in range(2)]


for k, pos in base.items():
    n = nodes[k]
    lon, lat = coordinates(n["x"], n["y"])
    assert math.hypot((lon-pos[0])*90030, (lat-pos[1])*110970) < 0.05, k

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
with shapefile.Reader(str(SOURCE / "area_edges.shp"), encoding="cp932") as reader:
    for record in reader.iterShapeRecords():
        key = tuple(sorted([record.record.A, record.record.B]))
        if key in used:
            geometry[key] = record.shape.points


def uid(k):
    return k if k in doors | stops else aliases.get(k, "1211/" + k)


def feature(shape, coords, **properties):
    return dict(type="Feature", geometry=dict(type=shape, coordinates=coords), properties=properties)


out = dict(places=[], nodes=[], edges=[], vertical=[], rooms=[])
out["portals"] = {uid(k): coordinates(nodes[k]["x"], nodes[k]["y"]) for k in aliases}
# Display the handoff's doorway inventory separately from the routable graph.
# Some doors have no network connection, and nearby plan points may differ.
out["entrances"] = []
with (SOURCE / "area_points_xy.csv").open(encoding="utf-8-sig") as stream:
    for r in csv.DictReader(stream):
        if "出入口" in r["TYPE"]:
            out["entrances"].append(feature("Point", coordinates(float(r["X"]), float(r["Y"])),
                id=r["ID"], name=r["NAME"], floorId="1F", kind="出入口",
                status="12月11日版・屋外側" + ("（経路未接続）" if r["REACH"]=="NG" else "")))

for k in sorted({k for pair in used for k in pair} - doors - set(aliases)):
    n = nodes[k]
    row = feature("Point", coordinates(n["x"], n["y"]), id=uid(k), floorId="1F",
                  buildingId="屋外", kind=n["kind"], name=n["name"] or "屋外通路",
                  sourceConfidence="mid")
    out["places" if k in stops else "nodes"].append(row)
for key in sorted(used):
    e = edges[key]
    first, last = nodes[e["a"]], nodes[e["b"]]
    pts = geometry[key]
    origin = (first["x"], first["y"])
    if math.dist(origin, pts[0]) > math.dist(origin, pts[-1]):
        pts = pts[::-1]
    for pt, n in [(pts[0], first), (pts[-1], last)]:
        assert math.dist(pt, (n["x"], n["y"])) < 0.2, (key, pt, n)
    coords = [coordinates(x, y) for x, y in pts]
    for index, n in [(0, first), (-1, last)]:
        coords[index] = base.get(n["id"], coordinates(n["x"], n["y"]))
    out["edges"].append(feature("LineString", coords, id="1211/"+"~".join(key),
        fromId=uid(e["a"]), toId=uid(e["b"]), floorId="1F", kind=e["kind"],
        sourceConfidence="mid", lengthM=e["len_m"], sourceTimeSeconds=e["sec"]))
(ROOT / "public/data/bus-stops/network.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":"))+"\n")
