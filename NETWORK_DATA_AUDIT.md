# 3A network delivery audit

Date: 2026-12-10. Read-only source inspection; source files were not modified.

## Verdict

Ready for a provisional, five-floor 3A indoor walking route viewer. This is not a complete campus walking/cycling network. Use the coordinate-converted Shapefiles plus the packaged route and vertical-link tables. No web routing engine is necessary to display the supplied results.

## Selected sources

| Source | Geometry / count | Web use |
|---|---|---|
| `network-data/3A座標変換済み/3A_nodes/3A_nodes.shp` | 83 points, floors 1F–5F | Junctions, entrances, stairs, elevator |
| `network-data/3A座標変換済み/3A_rooms/3A_rooms.shp` | 46 points | Searchable room/location markers |
| `network-data/3A座標変換済み/3A_room_polygons/3A_room_polygons.shp` | 46 polygons | Room footprints, floor filtering |
| `network-data/3A座標変換済み/3A_edge全体/3A_edge全体.shp` | 125 polylines | Same-floor routes, doors, limited exterior connection |
| `network-data/deliverables_3A/deliverables_3A/tables/routes_3A.csv` | 2,053 rows | 1,035 rank-1 and 1,018 rank-2 route results |
| `network-data/deliverables_3A/deliverables_3A/tables/3A_vertical_links.csv` | 14 connections | 10 stair and 4 elevator transitions |
| `network-data/deliverables_3A/deliverables_3A/tables/3A_graph.json` | 129 nodes, 139 edges | Reference topology and higher-precision costs; not WGS84 geometry |
| `network-data/deliverables_3A/deliverables_3A/README.txt` | Delivery notes | Cost assumptions, coverage and limitations |

All four selected Shapefiles declare WGS84 and have plausible geographic geometry bounds around longitude 140.1003–140.1010, latitude 36.1100–36.1109. However, the point DBF attributes `X`/`Y` still contain the old projected metre coordinates. Convert using SHP geometry, not those attributes.

The teammate's message repeats `3A_room_polygons` for entrances. The actual polygons are room areas. Six entrance points are included in `3A_nodes` under `TYPE=出入口`, including a 2F deck entrance.

## Other folders

- `network-data/3A/`: five-floor input CSVs, floor-plan images, alignment/cost configuration, generated projected Shapefiles, graph, diagnostic report and previews. Useful provenance, not the preferred geographic display layers.
- `network-data/deliverables_3A/deliverables_3A/`: assembled delivery. Its shapes and shortest-route lines remain EPSG:6677 projected coordinates; tables and README are useful for integration.
- `network-data/教室ネットワーク/`: older single-floor generator inputs/outputs and control-point correction material. Do not merge indiscriminately with the newer five-floor delivery.
- `network-data/教室ポイント修正/` (folder name may use decomposed Unicode): 40 PointZ records with a name field; separate correction material, not a substitute for the selected 129-point graph.
- `network-data/出入口/`: 40 projected entrance points spanning multiple buildings. Not an outdoor route network. Its 3A entrances should not be merged with the selected nodes solely by proximity.
- `.shp/.shx/.dbf/.prj` are geometry/index/attributes/coordinate-system components; `.sbn/.sbx` are spatial indexes; `.shp.xml` is metadata; `.lock` files are ArcGIS lock artifacts and are not browser data.
- PNGs are source plans, annotations and previews. They do not supply routable topology or automatic geographic image alignment.

## Verified consistency and limitations

1. Converted nodes and rooms contain 129 unique IDs. Every converted edge reference resolves.
2. Every path ID and consecutive path step in all 2,053 route rows resolves using the 125 edges plus 14 vertical connections. Route endpoints match the declared origin/destination IDs.
3. There are 46 room/location endpoints and 1,035 unordered pairs, exactly 46×45/2. Reverse-direction rows are not supplied. The graph is represented by endpoint pairs `a`/`b`; reversing paths for the PoC requires explicit acceptance of bidirectional access and symmetric time costs. Otherwise report reverse results as unavailable.
4. Independently evaluated rank-1 costs with Dijkstra on the supplied graph interpreted as undirected: all 1,035 match, allowing 0.501 seconds for rounding. This establishes internal model consistency, not field accuracy or ArcGIS solver provenance. Rank-2 global second-best optimality was not independently established.
5. `routes_3A(in).csv` and the packaged CSV have identical IDs, ranks, path sequences and seconds. Numeric lengths/minutes differ only in formatting. All standalone `path_names` rows contain question marks; the packaged CSV has intact labels. Prefer the latter. Normalize UTF-8 BOM and DBF encoding during conversion.
6. Four polygon records have a CHECK status: `3A201`, `LNG2F`, `3A301`, `3A302`. Delivery notes warn of shared areas due to incomplete walls. Shade/flag these rather than present them as verified room boundaries.
7. 49 of 125 planar edges, 9 of 83 nodes and 7 of 46 room points have low confidence. Confidence is not a verified-access flag.
8. README assumptions: walking 1.2 m/s, stairs 25 seconds per floor, elevator 40 seconds per floor including waiting. Door operation and crowding are excluded. Present times as model estimates.
9. Delivery notes say upper-floor alignment has not been checked by GIS overlay, 5F covers only the northern portion, and outdoor-network integration is unfinished. The generated report gives 3.1 m alignment RMS. These statements have not been superseded by a field-verification record in this delivery.
10. No complete bicycle restrictions, outdoor campus network, parking inventory, live availability or ready-made turn-by-turn directions were supplied.

## Implementation sequence

1. Preserve original files; convert the four WGS84 Shapefiles to UTF-8 GeoJSON. Retain IDs, names, floors, TYPE/VLINK, CONF, STATUS, SEC and LEN_M. Parse numeric DBF strings explicitly. Build lookup keys from endpoint IDs; source edges do not provide a dedicated stable edge ID.
2. Normalize the packaged route table into JSON with origin/destination IDs, rank, seconds, metres, ordered path IDs and summary counts. Build names from the corrected point lookup instead of splitting translated strings.
3. For each consecutive path pair, retrieve the matching planar edge and orient its geometry to the travel direction. For vertical pairs, use the vertical table and both nodes' floors. Do not infer a floor transition from a zero-length flat line.
4. Create floor-aware route segments; retain full route totals when switching the visible floor. Missing alternate routes should remain absent, not be synthesized.
5. Build React + TypeScript + Vite + Leaflet viewer: floor control, room search, origin/destination selectors, best/alternative result cards, route highlighting, transition labels and data-quality legend. No editor, backend or new solver is required for this slice.
6. Use GSI pale tiles as context with native tiles up to zoom 18 and overzoom when needed for indoor detail. The campus geometry is the overlay, not part of the basemap.
7. Compare the web output against a teammate's GIS screenshot for a same-floor route, cross-floor stair route and elevator-containing route. Validate reversed paths only if the symmetry assumption is accepted. Check an OD with no rank-2 result and all four CHECK polygons.

## Background map

Tile URL: `https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png`

Visible attribution: `地理院タイル（国土地理院）`, linked to https://maps.gsi.go.jp/development/ichiran.html .

Official references: https://maps.gsi.go.jp/development/ichiran.html and https://maps.gsi.go.jp/help/use.html .

## Remaining confirmations for the team

- Confirm these converted shapes and the packaged route table are the intended matching release.
- Confirm all graph links are bidirectional with symmetric time costs before reversing results.
- Confirm the intended source/solver and cost model; these files do not independently prove that ArcGIS produced the route table.
- Clarify public access to rooms/doors and treatment of low-confidence links; do not assume all graph-reachable spaces are open to users.
- Confirm permission to publish room layouts and names. Fix polygon CHECK records and geographic alignment progressively; they need not block a clearly labelled internal PoC.

Recheck method: inspect SHP geometry type and PRJ, compare DBF IDs with path IDs, verify every adjacent pair against edges and vertical links, sum graph seconds, and compare representative rendered routes with ArcGIS and real access conditions.
