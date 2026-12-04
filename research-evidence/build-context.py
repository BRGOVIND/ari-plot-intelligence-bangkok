"""Turn the frozen OSM XML into a small, attributed local map package."""
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

from pyproj import Transformer
from shapely.geometry import LineString, Polygon, mapping
from shapely.ops import transform

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "public" / "data"
OUT.mkdir(parents=True, exist_ok=True)
root = ET.parse(HERE / "Ari-demo.osm").getroot()
nodes = {n.attrib["id"]: (float(n.attrib["lon"]), float(n.attrib["lat"])) for n in root.findall("node")}
fwd = Transformer.from_crs(4326, 32647, always_xy=True).transform
buildings, roads = [], []


def tags_for(way):
    return {tag.attrib["k"]: tag.attrib["v"] for tag in way.findall("tag")}


def tagged_height(tags):
    raw = tags.get("height")
    if raw:
        m = re.match(r"^\s*([0-9]+(?:\.[0-9]+)?)\s*(?:m|metres)?\s*$", raw)
        if m and 2 <= float(m.group(1)) <= 500:
            return round(float(m.group(1)), 1), "osm-height-tag"
    raw = tags.get("building:levels")
    if raw:
        m = re.match(r"^\s*([0-9]+(?:\.[0-9]+)?)\s*$", raw)
        if m and 1 <= float(m.group(1)) <= 150:
            return round(3.2 * float(m.group(1)), 1), "estimated-from-osm-levels"
    return 9, "unknown-9m-display-placeholder"


for way in root.findall("way"):
    tags = tags_for(way)
    refs = [nodes[nd.attrib["ref"]] for nd in way.findall("nd") if nd.attrib["ref"] in nodes]
    if tags.get("building") and tags.get("building") != "no" and len(refs) >= 4 and refs[0] == refs[-1]:
        poly = Polygon(refs)
        if not poly.is_valid or poly.is_empty or transform(fwd, poly).area < 10:
            continue
        h, source = tagged_height(tags)
        # ONEP approval 9276 reports Building X to roof deck 2 and Building Y separately.
        if way.attrib["id"] == "1250752798":
            h, source = 149.85, "onep-eia-height"
        elif way.attrib["id"] == "1250752800":
            h, source = 22.9, "onep-eia-height"
        buildings.append({"type": "Feature", "geometry": mapping(poly), "properties": {
            "osm_id": way.attrib["id"], "name": tags.get("name:en", tags.get("name", "")),
            "height_m": h, "height_source": source,
            "levels": tags.get("building:levels"), "building": tags["building"]}})
    if tags.get("highway") and len(refs) >= 2:
        line = LineString(refs)
        if line.is_empty:
            continue
        roads.append({"type": "Feature", "geometry": mapping(line), "properties": {
            "osm_id": way.attrib["id"], "name": tags.get("name:en", tags.get("name", "")),
            "highway": tags["highway"], "surface": tags.get("surface", ""),
            "legal_row_m": None}})

for name, features in (("buildings", buildings), ("roads", roads)):
    (OUT / f"{name}.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8")

(OUT / "zones.geojson").write_bytes((HERE / "ari-zones.geojson").read_bytes())
(OUT / "plots.geojson").write_bytes((HERE / "ari-plots.geojson").read_bytes())
print("buildings", len(buildings), "roads", len(roads))
print("heights", {s: sum(b["properties"]["height_source"] == s for b in buildings)
                  for s in ("onep-eia-height", "osm-height-tag", "estimated-from-osm-levels", "unknown-9m-display-placeholder")})
