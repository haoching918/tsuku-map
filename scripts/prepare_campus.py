"""Export the teammate's indoor network and retain the separately mapped gym and outdoor places."""
import json
import math
import re
from pathlib import Path

import shapefile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "network-data/deliverables_all"
graph = json.loads((SOURCE / "campus_out/campus_graph.json").read_text())
old = json.loads((ROOT / "src/data/third-area/network.json").read_text())
out = {key: [] for key in ("places", "nodes", "edges", "vertical", "rooms")}


def feature(shape, coordinates, **properties):
    return dict(type="Feature", geometry=dict(type=shape, coordinates=coordinates), properties=properties)


def position(node):
    return [node["lon"], node["lat"]]


nodes = {n["id"]: n for n in graph["nodes"]}
assert len(nodes) == len(graph["nodes"])
for n in nodes.values():
    # The existing 3A release also supplies the ranked routes and their exact geometry.
    if n["bldg"] == "3A":
        continue
    props = dict(id=n["id"], name=n["name"] or n["id"], buildingId=n["bldg"],
                 kind=n["kind"], floorId=n["floor"])
    layer = "places" if n["kind"] in {"room", "出入口"} else "nodes"
    out[layer].append(feature("Point", position(n), **props))

for file in sorted(SOURCE.glob("deliverables_*/polygons/*.shp")):
    if file.name.startswith("3A_"):
        continue
    with shapefile.Reader(str(file), encoding="cp932", encodingErrors="ignore") as rows:
        for row in rows.iterShapeRecords():
            r = row.record
            # An open wall can let the room trace fill the surrounding plan.
            if r.STATUS.startswith("CHECK:広すぎる"):
                continue
            n = nodes[r.ID]
            geom = row.shape.__geo_interface__
            out["rooms"].append(feature(geom["type"], geom["coordinates"], id=r.ID,
                name=r.NAME, floorId=r.FLOOR, buildingId=n["bldg"], kind="room",
                status=r.STATUS, boundaryCheck=r.STATUS != "OK"))

# Keep the kit's flagged wall crossings visible in the route confidence summary.
flagged = set()
for report in (ROOT / "network-data/campus_network_kit").glob("*/out/report.txt"):
    for a, b in re.findall(r"^  - \S+ (\S+) - (\S+) .* crosses \d+", report.read_text(), re.M):
        flagged.add(frozenset((a, b)))

for e in graph["edges"]:
    a, b = nodes[e["a"]], nodes[e["b"]]
    vertical = a["floor"] != b["floor"]
    if e["bldg"] == "3A" and not vertical:
        continue
    out["vertical" if vertical else "edges"].append(feature("LineString",
        [position(a), position(b)], id=a["id"]+"~"+b["id"], fromId=a["id"], toId=b["id"],
        floorId=a["floor"], toFloor=b["floor"], kind=e["kind"], sourceConfidence="low" if frozenset((e["a"], e["b"])) in flagged else e["conf"],
        lengthM=e["len_m"], sourceTimeSeconds=e["sec"]))

# Retain the gym and outdoor destinations absent from the indoor handoff.
retained = set()
for p in old["places"]:
    r = p["properties"]
    if r["buildingId"] in {"体育館", "屋外"} or r["id"] in {"3K-S", "3L-S"}:
        out["places"].append(p)
        retained.add(r["id"])
for e in old["edges"]:
    r = e["properties"]
    if {r["fromId"], r["toId"]} <= retained:
        out["edges"].append(e)

# The indoor and outdoor releases digitized these entrances separately.
for portal, door in [("3K-S", "3K_1F_E01"), ("3L-S", "3L_1F_E01")]:
    start = next(p["geometry"]["coordinates"] for p in out["places"] if p["properties"]["id"] == portal)
    end = position(nodes[door])
    length = round(math.hypot((end[0]-start[0])*90030, (end[1]-start[1])*110970), 1)
    out["edges"].append(feature("LineString", [start, end], id=portal+"~"+door,
        fromId=portal, toId=door, floorId="1F", toFloor="1F", kind="出入口接続（推定）",
        sourceConfidence="low", lengthM=length, sourceTimeSeconds=round(length/1.2, 1)))

(ROOT / "public/data/campus/network.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":"))+"\n")
