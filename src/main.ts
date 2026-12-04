import maplibregl, { type GeoJSONSource, type Map } from 'maplibre-gl';
import './style.css';
import './extra.css';
import { EnvelopeLayer } from './envelopeLayer';
import { pointSegmentDistance, toLngLat, toMetric, type LngLat, type Multi, type XY } from './geo';
import type { Design, GeometryResult, PlotInput, WorkerResponse } from './types';

type Feature = { type: 'Feature'; geometry: { type: string; coordinates: any }; properties: Record<string, any> };
type Collection = { type: 'FeatureCollection'; features: Feature[] };
const collection = (features: Feature[] = []): Collection => ({ type: 'FeatureCollection', features });
const $ = (id: string) => document.getElementById(id)!;
const fmt = (value: number) => Math.round(value).toLocaleString('en-US');
const escape = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

let map: Map;
let buildings: Collection, roads: Collection, zones: Collection, plots: Collection;
let current: PlotInput;
let result: GeometryResult | undefined;
let revision = 0;
let view: 0 | 1 | 2 = 0;
let mode: 'normal' | 'draw' | 'edges' = 'normal';
let draggingTimer: number | undefined;
let markers: maplibregl.Marker[] = [];
const envelopeLayer = new EnvelopeLayer();
const worker = new Worker(new URL('./geometry.worker.ts', import.meta.url), { type: 'module' });

const style: any = { version: 8, sources: {}, layers: [{ id: 'canvas', type: 'background', paint: { 'background-color': '#dbe5da' } }] };

function setData(id: string, data: Collection): void {
  (map.getSource(id) as GeoJSONSource | undefined)?.setData(data as any);
}

function polygonFeature(id: string, rings: LngLat[][], properties: Record<string, any> = {}): Feature {
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: rings }, properties: { id, ...properties } };
}

function multiFeatures(multi: Multi, prefix: string, properties: Record<string, any> = {}): Collection {
  return collection(multi.map((poly, i) => polygonFeature(`${prefix}-${i}`, poly.map(ring => ring.map(toLngLat)), properties)));
}

function refreshPlotSource(): void {
  if (!current || !map?.isStyleLoaded()) return;
  const coords = current.coordinates;
  const closed = coords.length > 2 ? [...coords, coords[0]] : coords;
  setData('plot', coords.length > 2 ? collection([polygonFeature('current-plot', [closed])]) : collection());
  setData('sketch', coords.length >= 2 ? collection([{ type: 'Feature', geometry: { type: 'LineString', coordinates: closed }, properties: {} }]) : collection());
  const edgeFeatures: Feature[] = [];
  for (const i of current.roadEdges) if (coords[i] && coords[(i + 1) % coords.length])
    edgeFeatures.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: [coords[i], coords[(i + 1) % coords.length]] }, properties: { index: i } });
  setData('frontage', collection(edgeFeatures));
}

function pointInside(p: XY, ring: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

function ringsIntersect(a: XY[], b: XY[]): boolean {
  if (a.some(p => pointInside(p, b)) || b.some(p => pointInside(p, a))) return true;
  const cross = (p: XY, q: XY, r: XY) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  for (let i = 0; i < a.length - 1; i++) for (let j = 0; j < b.length - 1; j++) {
    const [p, q, r, s] = [a[i], a[i + 1], b[j], b[j + 1]];
    if (cross(p, q, r) * cross(p, q, s) < 0 && cross(r, s, p) * cross(r, s, q) < 0) return true;
  }
  return false;
}

function hideExistingSiteBuildings(): void {
  if (!buildings || !current || !map?.isStyleLoaded()) return;
  const ring = current.coordinates.map(toMetric);
  if (ring.length) ring.push(ring[0]);
  const visible = buildings.features.filter(f => {
    if (f.geometry.type !== 'Polygon') return true;
    const buildingRing: XY[] = f.geometry.coordinates[0].map(toMetric);
    return !ringsIntersect(buildingRing, ring);
  });
  setData('buildings', collection(visible));
}

function requestCalculation(): void {
  if (current.coordinates.length < 3 || mode === 'draw') return;
  revision++;
  worker.postMessage({ revision, input: current });
  $('resultContent').innerHTML = '<div class="loading">Recomputing legal geometry…</div>';
}

function scheduleCalculation(): void {
  window.clearTimeout(draggingTimer);
  draggingTimer = window.setTimeout(requestCalculation, 70);
}

function setupMarkers(): void {
  markers.forEach(m => m.remove()); markers = [];
  if (mode === 'draw') return;
  current.coordinates.forEach((coord, index) => {
    const el = document.createElement('div');
    el.className = 'plot-handle';
    const marker = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(coord).addTo(map);
    marker.on('drag', () => {
      const ll = marker.getLngLat(); current.coordinates[index] = [ll.lng, ll.lat];
      refreshPlotSource(); scheduleCalculation();
    });
    marker.on('dragend', () => { hideExistingSiteBuildings(); requestCalculation(); });
    markers.push(marker);
  });
}

function zoneRings(): LngLat[][][] {
  const selected = zones.features.find(f => f.properties.OBJECTID === 330)!;
  return selected.geometry.type === 'Polygon' ? [selected.geometry.coordinates] : selected.geometry.coordinates;
}

function selectPlot(feature: Feature, fit = true): void {
  const prop = feature.properties;
  current = {
    id: prop.id,
    coordinates: feature.geometry.coordinates[0].slice(0, -1),
    roadEdges: prop.road_edges || [],
    roadWidthM: prop.assumed_road_width_m || 0,
    largeUnitCount: null,
    sourceNote: prop.note || '',
    zonePolygons: zoneRings(),
  };
  mode = 'normal'; updateMode();
  $('roadWidth').setAttribute('value', String(current.roadWidthM));
  ($('roadWidth') as HTMLInputElement).value = String(current.roadWidthM);
  ($('largeUnits') as HTMLInputElement).value = '';
  ($('roadSelect') as HTMLSelectElement).value = prop.id === 'noble-around-ari' ? 'phahon' : 'other';
  $('plotHeading').innerHTML = `${escape(prop.label)} <span>↗</span>`;
  $('plotSubtitle').textContent = prop.source.includes('synthetic') ? 'Synthetic geometry stress case · not a cadastral plot' : 'Verified condo precedent · approximate mapped boundary';
  result = undefined; view = 0; updateTabs(); refreshPlotSource(); setupMarkers(); hideExistingSiteBuildings(); requestCalculation();
  if (fit) fitPlot();
}

function fitPlot(): void {
  const xs = current.coordinates.map(p => p[0]), ys = current.coordinates.map(p => p[1]);
  const expanded = document.querySelector('.workspace')!.classList.contains('map-expanded');
  map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]],
    { padding: { top: 95, right: 160, bottom: expanded ? 95 : 355, left: 75 }, maxZoom: 18.4, duration: 800 });
}

function updateMode(): void {
  $('drawButton').classList.toggle('active', mode === 'draw');
  $('edgeButton').classList.toggle('active', mode === 'edges');
  $('drawButton').textContent = mode === 'draw' ? '✓  Finish plot' : '✎  Draw plot';
  $('modeHint').textContent = mode === 'draw' ? 'Click to add corners. Click Finish plot after at least three.' : mode === 'edges'
    ? 'Click a plot boundary segment to toggle its road frontage role.' : 'Drag a plot vertex to edit it. The analysis updates as you move.';
  map?.getCanvas().style.setProperty('cursor', mode === 'normal' ? '' : 'crosshair');
}

function updateTabs(): void {
  for (const [id, number] of [['envelopeTab', 0], ['designATab', 1], ['designBTab', 2]] as const)
    $(id).classList.toggle('active', view === number);
  envelopeLayer.setVisible(view === 0 && mode !== 'draw' && !!result);
  if (!result) return;
  const design = result.designs[view - 1];
  setData('design', design ? multiFeatures(design.footprint, 'design', { height: design.heightM }) : collection());
  if (map?.isStyleLoaded()) {
    map.setLayoutProperty('design-extrusion', 'visibility', view && design ? 'visible' : 'none');
    map.setLayoutProperty('envelope-ground', 'visibility', view === 0 ? 'visible' : 'none');
  }
  showResult();
}

function showResult(): void {
  if (!result) return;
  $('areaStat').textContent = fmt(result.areaM2);
  $('envelopeStat').textContent = fmt(result.envelopeAreaM2);
  const panel = $('resultContent');
  if (view === 0) {
    const road = result.roadEdges.length ? `${result.roadEdges.length} road-facing edges · assumed ${result.roadWidthM} m ROW` : 'No road edge assigned';
    panel.innerHTML = `<div class="summaryline"><span class="pill">6 M HIGH-RISE EDGE CLEARANCE</span><span class="pill">2× OPPOSITE ROAD RULE</span><span class="pill warning">ROW SURVEY NEEDED</span></div>
      <div class="metricrow"><div class="metric"><span>PLOT AREA</span><strong>${fmt(result.areaM2)} m²</strong></div><div class="metric"><span>BUILDABLE FOOTPRINT</span><strong>${fmt(result.envelopeAreaM2)} m²</strong></div><div class="metric"><span>ZONE COVERAGE</span><strong>${(result.zoneFraction * 100).toFixed(1)}%</strong></div><div class="metric"><span>ENVELOPE PIECES</span><strong>${result.envelope.length}</strong></div><div class="metric"><span>ROAD FACING</span><strong>${result.roadEdges.length} edges</strong></div></div>
      <div class="resultnote">The translucent 3D shell is the setback footprint intersected with the road-height slope. FAR limits how much floor area a design can place inside it; it is not a height plane. ${escape(road)}.</div>
      <div class="issues">${result.issues.map(escape).join(' · ')}</div>`;
    return;
  }
  const d: Design | undefined = result.designs[view - 1];
  if (!d) { panel.innerHTML = '<div class="loading">No usable massing for this plot and road assumption. See the envelope issues.</div>'; return; }
  const verdict = d.checks.some(c => c.status === 'fail') ? 'FAILS A CHECKED RULE' : d.checks.some(c => c.status === 'review') ? 'MODELLED CHECKS PASS · REVIEW OPEN' : 'ALL CHECKS PASS';
  panel.innerHTML = `<div class="summaryline"><span class="pill">${escape(d.name.toUpperCase())}</span><span class="pill warning">${verdict}</span></div>
    <div class="metricrow"><div class="metric"><span>COUNTED FAR</span><strong>${d.far.toFixed(2)} / 8</strong></div><div class="metric"><span>FLOORS + PARKING</span><strong>${d.floorCount} + ${d.basementCount}</strong></div><div class="metric"><span>HEIGHT</span><strong>${d.heightM.toFixed(1)} m</strong></div><div class="metric"><span>ZONING OSR</span><strong>${d.osrPercent.toFixed(1)}%</strong></div><div class="metric"><span>GROUND OPEN</span><strong>${d.openGroundPercent.toFixed(1)}%</strong></div></div>
    <div class="resultnote">${fmt(d.floorAreaM2)} m² counted floor area, including ${d.basementCount} conceptual garage decks. ${d.parkingIndicative} indicative stalls for ${d.parkingRequired} minimum under current unit-count input. Existing buildings inside the plot are removed in this redevelopment scenario.</div>
    <div class="checks">${d.checks.map(c => `<div class="check ${c.status}"><strong>${c.status === 'pass' ? '✓' : c.status === 'fail' ? '×' : '!' } ${escape(c.label)}</strong><small>${escape(c.detail)}</small></div>`).join('')}</div>
    <div class="issues">${result.issues.map(escape).join(' · ')}</div>`;
}

worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
  const msg = event.data;
  if (msg.revision !== revision) return;
  if (msg.error) { $('resultContent').innerHTML = `<div class="issues">${escape(msg.error)}</div>`; return; }
  result = msg.result;
  if (!result) return;
  envelopeLayer.setGeometry(result.envelope, result.plot, result.roadEdges, result.roadWidthM);
  setData('envelope-footprint', multiFeatures(result.envelope, 'envelope'));
  updateTabs();
};

function addLayers(): void {
  map.addSource('zones', { type: 'geojson', data: zones as any });
  map.addSource('roads', { type: 'geojson', data: roads as any });
  map.addSource('buildings', { type: 'geojson', data: buildings as any });
  for (const name of ['plot', 'sketch', 'frontage', 'envelope-footprint', 'design'])
    map.addSource(name, { type: 'geojson', data: collection() as any });
  map.addLayer({ id: 'zone-fill', type: 'fill', source: 'zones', paint: { 'fill-color': ['case', ['==', ['get', 'OBJECTID'], 330], '#d8e6d4', '#efdccc'], 'fill-opacity': 0.6 } });
  map.addLayer({ id: 'zone-border', type: 'line', source: 'zones', paint: { 'line-color': '#91aa91', 'line-width': 1.5, 'line-dasharray': [2, 2] } });
  map.addLayer({ id: 'road-casing', type: 'line', source: 'roads', paint: { 'line-color': '#9daea6', 'line-width': ['case', ['==', ['get', 'highway'], 'primary'], 17, 6], 'line-opacity': 0.72 } });
  map.addLayer({ id: 'road-paving', type: 'line', source: 'roads', paint: { 'line-color': '#f7f8ed', 'line-width': ['case', ['==', ['get', 'highway'], 'primary'], 13, 4] } });
  for (const [id, source, color, opacity] of [
    ['height-official', 'onep-eia-height', '#e5945f', 0.3],
    ['height-tagged', 'osm-height-tag', '#d99e66', 0.3],
    ['height-estimated', 'estimated-from-osm-levels', '#79a8b3', 0.28],
    ['height-unknown', 'unknown-9m-display-placeholder', '#b4c8b8', 0.18],
  ] as const) map.addLayer({ id, type: 'fill-extrusion', source: 'buildings', filter: ['==', ['get', 'height_source'], source], paint: {
    'fill-extrusion-color': color, 'fill-extrusion-height': ['get', 'height_m'], 'fill-extrusion-opacity': opacity } });
  map.addLayer({ id: 'envelope-ground', type: 'fill', source: 'envelope-footprint', paint: { 'fill-color': '#45c7b7', 'fill-opacity': 0.25 } });
  map.addLayer({ id: 'plot-fill', type: 'fill', source: 'plot', paint: { 'fill-color': '#f5ba7a', 'fill-opacity': 0.16 } });
  map.addLayer({ id: 'plot-outline', type: 'line', source: 'plot', paint: { 'line-color': '#da8e4c', 'line-width': 3 } });
  map.addLayer({ id: 'sketch-line', type: 'line', source: 'sketch', paint: { 'line-color': '#ce914e', 'line-width': 2, 'line-dasharray': [2, 1] } });
  map.addLayer({ id: 'frontage-line', type: 'line', source: 'frontage', paint: { 'line-color': '#e34c3c', 'line-width': 6 } });
  map.addLayer({ id: 'design-extrusion', type: 'fill-extrusion', source: 'design', layout: { visibility: 'none' }, paint: {
    'fill-extrusion-color': '#e9aa70', 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-opacity': 0.88 } });
  map.addLayer(envelopeLayer);
}

function bindControls(): void {
  $('plotSelect').addEventListener('change', () => selectPlot(plots.features.find(f => f.properties.id === ($('plotSelect') as HTMLSelectElement).value)!));
  $('roadSelect').addEventListener('change', () => {
    const value = ($('roadSelect') as HTMLSelectElement).value;
    if (value === 'phahon') current.roadWidthM = 30;
    if (value === 'ari7') current.roadWidthM = 12;
    ($('roadWidth') as HTMLInputElement).value = String(current.roadWidthM);
    requestCalculation();
  });
  $('roadWidth').addEventListener('input', () => { current.roadWidthM = Number(($('roadWidth') as HTMLInputElement).value); scheduleCalculation(); });
  $('largeUnits').addEventListener('input', () => {
    const value = ($('largeUnits') as HTMLInputElement).value;
    current.largeUnitCount = value === '' ? null : Number(value);
    scheduleCalculation();
  });
  $('drawButton').addEventListener('click', () => {
    if (mode === 'draw') {
      if (current.coordinates.length < 3) { $('modeHint').textContent = 'Add at least three corners first.'; return; }
      mode = 'normal'; updateMode(); setupMarkers(); hideExistingSiteBuildings(); requestCalculation();
      $('plotHeading').innerHTML = 'New drawn plot <span>↗</span>'; $('plotSubtitle').textContent = 'User-drawn study site · boundary needs survey';
    } else {
      mode = 'draw'; current = { id: 'drawn', coordinates: [], roadEdges: [], roadWidthM: Number(($('roadWidth') as HTMLInputElement).value), largeUnitCount: ($('largeUnits') as HTMLInputElement).value === '' ? null : Number(($('largeUnits') as HTMLInputElement).value), sourceNote: 'User-drawn plot and selected road boundary have not been surveyed.', zonePolygons: zoneRings() };
      markers.forEach(m => m.remove()); markers = []; result = undefined; view = 0; updateTabs(); refreshPlotSource(); updateMode();
      setData('envelope-footprint', collection()); setData('design', collection()); setData('buildings', buildings);
      $('resultContent').innerHTML = '<div class="loading">Add at least three corners to study a new plot.</div>';
    }
  });
  $('edgeButton').addEventListener('click', () => { mode = mode === 'edges' ? 'normal' : 'edges'; updateMode(); });
  for (const [id, number] of [['envelopeTab', 0], ['designATab', 1], ['designBTab', 2]] as const)
    $(id).addEventListener('click', () => { view = number as 0 | 1 | 2; updateTabs(); });
  $('rotateLeft').addEventListener('click', () => map.easeTo({ bearing: map.getBearing() - 30, duration: 450 }));
  $('rotateRight').addEventListener('click', () => map.easeTo({ bearing: map.getBearing() + 30, duration: 450 }));
  $('northUp').addEventListener('click', () => map.easeTo({ bearing: 0, duration: 450 }));
  $('zoomIn').addEventListener('click', () => map.zoomIn()); $('zoomOut').addEventListener('click', () => map.zoomOut());
  $('expandMap').addEventListener('click', () => {
    const expanded = document.querySelector('.workspace')!.classList.toggle('map-expanded');
    $('expandMap').textContent = expanded ? '↓ DETAILS' : '↑ MAP';
    fitPlot();
  });
  map.on('click', event => {
    if (mode === 'draw') {
      current.coordinates.push([event.lngLat.lng, event.lngLat.lat]); refreshPlotSource();
      $('modeHint').textContent = `${current.coordinates.length} corners placed. ${current.coordinates.length >= 3 ? 'Click Finish plot.' : 'Continue clicking.'}`;
    } else if (mode === 'edges' && current.coordinates.length > 2) {
      const p = toMetric([event.lngLat.lng, event.lngLat.lat]);
      const metric = current.coordinates.map(toMetric);
      const distances = metric.map((a, i) => pointSegmentDistance(p, a, metric[(i + 1) % metric.length]));
      const nearest = distances.indexOf(Math.min(...distances));
      if (distances[nearest] <= 25) {
        current.roadEdges = current.roadEdges.includes(nearest) ? current.roadEdges.filter(i => i !== nearest) : [...current.roadEdges, nearest];
        refreshPlotSource(); requestCalculation();
      }
    }
  });
}

async function start(): Promise<void> {
  const [b, r, z, p] = await Promise.all(['buildings', 'roads', 'zones', 'plots'].map(async name => {
    const response = await fetch(`/data/${name}.geojson`); if (!response.ok) throw Error(`${name} snapshot is unavailable`);
    return response.json() as Promise<Collection>;
  }));
  buildings = b; roads = r; zones = z; plots = p;
  for (const f of plots.features) {
    const option = document.createElement('option'); option.value = f.properties.id; option.textContent = `${f.properties.label}${f.properties.source.includes('synthetic') ? ' · test' : ' · real'}`;
    ($('plotSelect') as HTMLSelectElement).appendChild(option);
  }
  for (const [source, id] of [['onep-eia-height', 'officialCount'], ['osm-height-tag', 'taggedCount'], ['estimated-from-osm-levels', 'estimatedCount'], ['unknown-9m-display-placeholder', 'unknownCount']])
    $(id).textContent = String(buildings.features.filter(f => f.properties.height_source === source).length);
  map = new maplibregl.Map({ container: 'map', style, center: [100.5446, 13.778], zoom: 16.4, pitch: 43, bearing: 25,
    canvasContextAttributes: { antialias: true }, attributionControl: false, maxZoom: 20, minZoom: 14,
    maxBounds: [[100.5395, 13.7745], [100.549, 13.7815]] });
  map.doubleClickZoom.disable();
  map.on('load', () => { addLayers(); bindControls(); selectPlot(plots.features[0]); });
}

start().catch(error => { $('resultContent').innerHTML = `<div class="issues">Map data failed to load: ${escape(String(error))}</div>`; });
