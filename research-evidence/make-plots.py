"""Recreate source-backed and synthetic Bangkok stress plots from saved snapshots."""
import json
import xml.etree.ElementTree as ET
from pathlib import Path

from pyproj import Transformer
from shapely.geometry import Polygon, box, mapping, shape
from shapely.ops import nearest_points, transform

HERE = Path(__file__).resolve().parent
fwd = Transformer.from_crs(4326, 32647, always_xy=True).transform
inv = Transformer.from_crs(32647, 4326, always_xy=True).transform
root = ET.parse(HERE / "Ari.osm").getroot()
nodes = {
    n.attrib["id"]: (float(n.attrib["lon"]), float(n.attrib["lat"]))
    for n in root.findall("node")
}
site_way = next(w for w in root.findall("way") if w.attrib["id"] == "1250752799")
site = transform(
    fwd, Polygon([nodes[nd.attrib["ref"]] for nd in site_way.findall("nd")])
)
assert site.is_valid and 4800 < site.area < 4900

zones = json.loads((HERE / "ari-zones.geojson").read_text(encoding="utf-8"))
z10 = transform(fwd, shape(next(f["geometry"] for f in zones["features"] if f["properties"]["OBJECTID"] == 330)))
z9 = transform(fwd, shape(next(f["geometry"] for f in zones["features"] if f["properties"]["OBJECTID"] == 362)))
assert z10.covers(site)

features = []


def add(name, geom, source, road_edges=None, road_width_m=None, note=""):
    assert geom.is_valid and not geom.is_empty
    features.append({
        "type": "Feature",
        "geometry": mapping(transform(inv, geom)),
        "properties": {
            "id": name,
            "label": name.replace("-", " ").title(),
            "source": source,
            "area_m2_epsg32647": round(geom.area, 1),
            "road_edges": road_edges or [],
            "assumed_road_width_m": road_width_m,
            "note": note,
        },
    })


add(
    "noble-around-ari", site, "OpenStreetMap way 1250752799; ONEP EIA approval 9276",
    [0, 15, 16], 30,
    "Real approved condo plot in Y.10-2. OSM outline is approximate. Northwest Phahonyothin frontage edges are inferred from nearby OSM centre-lines, not a legal ROW survey; possible east Soi 4 frontage needs review. 30m ROW is the BMA published corridor width class lower bound. Developer reports 4,892 m2; mapped polygon is 4,842 m2. Existing FAR 8.34 used a water-retention bonus; base-FAR concepts must stay at or below 8.",
)

cx, cy = site.centroid.coords[0]

# Stress geometry is deliberately synthetic and anchored near the observed site.
add("corner", box(cx + 170, cy + 20, cx + 230, cy + 85), "synthetic stress plot", [0, 3], 12,
    "Two road edges; test corner-road exception and intersection entrance clearance. Road width is an input assumption.")
add("narrow-soi", box(cx + 94, cy + 92, cx + 134, cy + 162), "synthetic stress plot", [0], 4.5,
    "4.5m soi; test high-rise access, parking connection and frontage failure. Road width is an input assumption.")
add("l-shape", Polygon([(cx+100,cy-105),(cx+165,cy-105),(cx+165,cy-78),
                         (cx+124,cy-78),(cx+124,cy-30),(cx+100,cy-30)]),
    "synthetic stress plot", [0, 5], 10,
    "Concave polygon with unequal road and private-edge setbacks. Road width is an input assumption.")
add("sliver", box(cx + 258, cy + 107, cx + 269, cy + 187), "synthetic stress plot", [0], 8,
    "11m width; test setback collapse or unusable remaining width. Road width is an input assumption.")

boundary = z10.boundary.intersection(z9.boundary)
if boundary.is_empty:
    boundary = z9.boundary
pt = nearest_points(site.centroid, boundary)[1]
zx, zy = pt.coords[0]
straddle = box(zx - 25, zy - 25, zx + 25, zy + 25)
assert straddle.intersection(z10).area > 100 and straddle.intersection(z9).area > 100
add("zone-straddle", straddle, "synthetic stress plot across official BMA zone boundary", [0], 10,
    "Intentionally intersects both Y.10-2 and Y.9; must be NEEDS REVIEW, never silently assigned a single zone.")

out = {"type": "FeatureCollection", "name": "ari-plot-fixtures", "crs_for_area_and_geometry": "EPSG:32647", "features": features}
(HERE / "ari-plots.geojson").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
for f in features:
    print(f["properties"]["id"], f["properties"]["area_m2_epsg32647"])
