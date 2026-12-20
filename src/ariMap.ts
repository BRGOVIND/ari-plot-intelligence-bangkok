import maplibregl, { type GeoJSONSource, type Map } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { EnvelopeLayer } from './envelopeLayer';
import { pointSegmentDistance, segmentLength, toLngLat, toMetric, type LngLat, type Multi, type XY } from './geo';
import { addContext, buildingLayers, inspectFeature, setMapPalette } from './mapContext';
import type { GeometryResult, PlotInput } from './types';
import type { Feature, Collection, SiteData } from './siteData';

export type MapMode = 'normal' | 'draw' | 'edges';
export type MapView = 0 | 1 | 2;
const collection = (features: Feature[] = []): Collection => ({ type: 'FeatureCollection', features });
const style: any = { version: 8, sources: {}, layers: [{ id: 'canvas', type: 'background', paint: { 'background-color': '#dbe5da' } }] };

function polygon(id: string, rings: LngLat[][], properties: Record<string, any> = {}): Feature {
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: rings }, properties: { id, ...properties } };
}
function multiFeatures(multi: Multi, prefix: string, properties: Record<string, any> = {}): Collection {
  return collection(multi.map((poly, i) => polygon(`${prefix}-${i}`, poly.map(ring => ring.map(toLngLat)), properties)));
}
function pointInside(p: XY, ring: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function intersects(a: XY[], b: XY[]): boolean {
  if (a.some(p => pointInside(p, b)) || b.some(p => pointInside(p, a))) return true;
  const cross = (p: XY, q: XY, r: XY) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  for (let i = 0; i < a.length - 1; i++) for (let j = 0; j < b.length - 1; j++) {
    const [p, q, r, s] = [a[i], a[i + 1], b[j], b[j + 1]];
    if (cross(p, q, r) * cross(p, q, s) < 0 && cross(r, s, p) * cross(r, s, q) < 0) return true;
  }
  return false;
}

export class AriMap {
  private map: Map;
  private envelope = new EnvelopeLayer();
  private markers: maplibregl.Marker[] = [];
  private input?: PlotInput;
  private result?: GeometryResult;
  private view: MapView = 0;
  private showSetback = true;
  private showHeightPlane = true;
  private mode: MapMode = 'normal';
  private ready = false;
  private onEdit: (input: PlotInput, phase?: 'start' | 'move' | 'pause' | 'end') => void;
  private dragTimer?: number;
  private dragPreview?: SVGSVGElement;
  private dragPath?: SVGPathElement;
  private popup?: maplibregl.Popup;
  private previousPitch = 43;
  private themeObserver = new MutationObserver(() => this.updatePalette());
  private projectedBuildings: {feature: Feature; ring?: XY[]}[];

  constructor(container: HTMLElement, private data: SiteData, onEdit: (input: PlotInput, phase?: 'start' | 'move' | 'pause' | 'end') => void, onReady: () => void, onFailure: () => void, private onFinishDraw: (input: PlotInput) => void, onPitch: (flat: boolean) => void) {
    this.onEdit = onEdit;
    this.projectedBuildings = data.buildings.features.map(feature => {
      const name = feature.properties.name || '';
      // Keep long names and Thai combining marks in the browser-shaped popup.
      const label = name.length <= 30 && !/[ก-๙]/u.test(name) ? name : '';
      return {
        feature: { ...feature, properties: { ...feature.properties, label } },
        ring: feature.geometry.type === 'Polygon' ? feature.geometry.coordinates[0].map(toMetric) : undefined
      };
    });
    const phone = matchMedia('(max-width: 820px), (max-height: 500px) and (orientation: landscape)').matches;
    this.map = new maplibregl.Map({ container, style, center: [100.5446, 13.778], zoom: 16.4, pitch: 43, bearing: 25,
      canvasContextAttributes: { antialias: !phone }, pixelRatio: Math.min(devicePixelRatio || 1, 1.5),
      attributionControl: false, maxZoom: 20, minZoom: 14,
      maxBounds: [[100.5395, 13.7745], [100.549, 13.7815]] });
    this.map.on('error', () => { if (!this.ready) onFailure(); });
    this.map.getCanvas().addEventListener('webglcontextlost', event => { event.preventDefault(); onFailure(); }, { once: true });
    this.map.doubleClickZoom.disable();
    this.map.on('pitchend', () => {
      onPitch(this.map.getPitch() <= 1);
      this.syncBuildings();
    });
    this.map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    this.map.addControl(new maplibregl.ScaleControl({ maxWidth: 88, unit: 'metric' }), 'bottom-left');
    this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    this.map.on('click', event => this.handleClick([event.lngLat.lng, event.lngLat.lat]));
    this.map.on('dblclick', event => {
      if (this.mode !== 'draw' || !this.input) return;
      event.preventDefault();
      const points = this.input.coordinates;
      // Undo followed by tapping the same spot can also fire a browser double-click.
      if (points.length < 4) return;
      const a = this.map.project(points[points.length - 1]), b = this.map.project(points[points.length - 2]);
      if (Math.hypot(a.x - b.x, a.y - b.y) >= 18) return;
      this.input = { ...this.input, coordinates: points.slice(0, -1) };
      this.finishDrawing();
    });
    this.map.on('load', () => {
      this.addLayers();
      this.ready = true;
      this.updatePalette();
      this.refreshAll();
      this.fitPlot();
      onReady();
    });
  }

  private updatePalette() {
    if (this.ready) setMapPalette(this.map, document.documentElement.dataset.theme === 'dark');
  }

  private setData(id: string, data: Collection): void {
    (this.map.getSource(id) as GeoJSONSource | undefined)?.setData(data as any);
  }
  private addLayers(): void {
    const m = this.map;
    m.addSource('zones', { type: 'geojson', data: this.data.zones as any });
    m.addSource('roads', { type: 'geojson', data: this.data.roads as any });
    m.addSource('buildings', { type: 'geojson', data: collection() as any });
    for (const id of ['plot', 'sketch', 'frontage', 'envelope-footprint', 'design', 'corners', 'lengths']) m.addSource(id, { type: 'geojson', data: collection() as any });
    m.addLayer({ id: 'zone-fill', type: 'fill', source: 'zones', paint: { 'fill-color': ['case', ['==', ['get', 'OBJECTID'], 330], '#d8e6d4', '#efdccc'], 'fill-opacity': 0.6 } });
    m.addLayer({ id: 'zone-border', type: 'line', source: 'zones', paint: { 'line-color': '#91aa91', 'line-width': 1.5, 'line-dasharray': [2, 2] } });
    for (const [id, extra] of [['road-casing', 2], ['road-paving', 0]] as const) {
      m.addLayer({ id, type: 'line', source: 'roads', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-width': ['interpolate', ['linear'], ['zoom'],
          14, ['case', ['==', ['get', 'highway'], 'primary'], 5 + extra, 1 + extra],
          18, ['case', ['==', ['get', 'highway'], 'primary'], 25 + extra, 8 + extra],
          20, ['case', ['==', ['get', 'highway'], 'primary'], 56 + extra, 22 + extra]
        ] }
      });
    }
    for (const [id, source, color, opacity] of [
      ['height-official', 'onep-eia-height', '#e5945f', 0.3],
      ['height-tagged', 'osm-height-tag', '#d99e66', 0.3],
      ['height-estimated', 'estimated-from-osm-levels', '#79a8b3', 0.28],
      ['height-unknown', 'unknown-9m-display-placeholder', '#b4c8b8', 0.18],
    ] as const) m.addLayer({ id, type: 'fill-extrusion', source: 'buildings', filter: ['==', ['get', 'height_source'], source], paint: {
      'fill-extrusion-color': color, 'fill-extrusion-height': ['get', 'height_m'], 'fill-extrusion-opacity': opacity } });
    m.addLayer({ id: 'envelope-ground', type: 'fill', source: 'envelope-footprint', paint: { 'fill-color': '#45c7b7', 'fill-opacity': 0.25 } });
    m.addLayer({ id: 'envelope-outline', type: 'line', source: 'envelope-footprint', paint: { 'line-color': '#2bc8b5', 'line-width': 3 } });
    m.addLayer({ id: 'plot-fill', type: 'fill', source: 'plot', paint: { 'fill-color': '#f5ba7a', 'fill-opacity': 0.16 } });
    m.addLayer({ id: 'plot-outline', type: 'line', source: 'plot', paint: { 'line-color': '#da8e4c', 'line-width': 3 } });
    m.addLayer({ id: 'sketch-line', type: 'line', source: 'sketch', paint: { 'line-color': '#ce914e', 'line-width': 2, 'line-dasharray': [2, 1] } });
    m.addLayer({ id: 'frontage-line', type: 'line', source: 'frontage', paint: { 'line-color': '#e34c3c', 'line-width': 6 } });
    m.addLayer({ id: 'design-extrusion', type: 'fill-extrusion', source: 'design', layout: { visibility: 'none' }, paint: {
      'fill-extrusion-color': '#e9aa70', 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-opacity': 0.88 } });
    addContext(m);
    m.addLayer({
      id: 'measurements', type: 'symbol', source: 'lengths',
      layout: {
        'symbol-placement': 'line-center', 'text-field': ['get', 'length'],
        'text-font': ['Arial Bold'], 'text-size': 13, 'text-offset': [0, -0.9], 'text-padding': 6
      },
      paint: { 'text-color': '#182927', 'text-halo-color': '#fff9e7', 'text-halo-width': 2 }
    });
    m.addLayer({
      id: 'sketch-corners', type: 'circle', source: 'corners',
      paint: { 'circle-color': ['case', ['get', 'first'], '#087d57', '#d94833'],
        'circle-radius': ['case', ['get', 'first'], 8, 5], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 }
    });
    m.addLayer(this.envelope);
  }

  private refreshPlot(): void {
    if (!this.ready || !this.input) return;
    const coords = this.input.coordinates;
    const closed = coords.length > 2 ? [...coords, coords[0]] : coords;
    const points = this.mode === 'draw' ? coords : [];
    this.setData('corners', collection(points.map((p, i) => ({
      type: 'Feature', geometry: { type: 'Point', coordinates: p }, properties: { first: i === 0 }
    }))));
    const line = this.mode === 'normal' ? [] : closed;
    const metric = line.map(toMetric);
    this.setData('lengths', collection(line.slice(1).map((end, i) => ({
      type: 'Feature', geometry: { type: 'LineString', coordinates: [line[i], end] },
      properties: { length: segmentLength(metric[i], metric[i + 1]).toFixed(1) + ' m' }
    }))));
    this.setData('plot', coords.length > 2 ? collection([polygon('current-plot', [closed])]) : collection());
    this.setData('sketch', coords.length >= 2 ? collection([{ type: 'Feature', geometry: { type: 'LineString', coordinates: closed }, properties: {} }]) : collection());
    this.setData('frontage', collection(this.input.roadEdges.filter(i => coords[i] && coords[(i + 1) % coords.length]).map(i => ({
      type: 'Feature', geometry: { type: 'LineString', coordinates: [coords[i], coords[(i + 1) % coords.length]] }, properties: { index: i },
    }))));
  }
  private refreshBuildings(): void {
    if (!this.ready || !this.input) return;
    if (this.input.coordinates.length < 3) {
      this.setData('buildings', collection(this.projectedBuildings.map(building => building.feature)));
      return;
    }
    const ring = this.input.coordinates.map(toMetric); ring.push(ring[0]);
    this.setData('buildings', collection(this.projectedBuildings
      .filter(building => !building.ring || !intersects(building.ring, ring))
      .map(building => building.feature)));
  }
  private refreshResult(): void {
    if (!this.ready) return;
    const r = this.result;
    if (r) this.envelope.setGeometry(r.envelope, r.plot, r.roadEdges, r.roadWidthM);
    this.setData('envelope-footprint', r ? multiFeatures(r.envelope, 'envelope') : collection());
    this.refreshView();
  }
  private refreshView(): void {
    if (!this.ready) return;
    const r = this.mode === 'normal' ? this.result : undefined;
    this.envelope.setVisible(this.view === 0 && this.showHeightPlane && !!r);
    const d = this.view === 0 ? undefined : r?.designs.find(design => design.variant === (this.view === 1 ? 'A' : 'B'));
    this.setData('design', d ? multiFeatures(d.footprint, 'design', { height: d.heightM }) : collection());
    this.map.setLayoutProperty('design-extrusion', 'visibility', this.view !== 0 && d ? 'visible' : 'none');
    const setbackVisible = this.view === 0 && this.showSetback && !!r;
    this.map.setLayoutProperty('envelope-ground', 'visibility', setbackVisible ? 'visible' : 'none');
    this.map.setLayoutProperty('envelope-outline', 'visibility', setbackVisible ? 'visible' : 'none');
  }
  private refreshAll(): void { this.refreshPlot(); this.refreshBuildings(); this.refreshResult(); this.setupMarkers(); }
  private showDragPreview(): void {
    if (!this.dragPreview) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('data-drag-preview', '');
      Object.assign(svg.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', zIndex: '4', pointerEvents: 'none' });
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('fill', 'rgba(245,186,122,.16)');
      path.setAttribute('stroke', '#da8e4c');
      path.setAttribute('stroke-width', '3');
      svg.append(path); this.map.getContainer().append(svg);
      this.dragPreview = svg; this.dragPath = path;
    }
    const canvas = this.map.getCanvas();
    this.dragPreview.setAttribute('viewBox', `0 0 ${canvas.clientWidth} ${canvas.clientHeight}`);
    this.dragPreview.style.display = 'block';
    for (const id of ['plot-fill', 'plot-outline', 'sketch-line', 'frontage-line'])
      this.map.setLayoutProperty(id, 'visibility', 'none');
  }
  private moveDragPreview(): void {
    const coords = this.input?.coordinates;
    if (!coords?.length || !this.dragPath) return;
    this.dragPath.setAttribute('d', coords.map((point, i) => {
      const p = this.map.project(point);
      return `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }).join(' ') + (coords.length > 2 ? ' Z' : ''));
  }
  private endDragPreview(): void {
    if (this.dragTimer) window.clearTimeout(this.dragTimer);
    this.dragTimer = undefined;
    if (this.dragPreview) this.dragPreview.style.display = 'none';
    for (const id of ['plot-fill', 'plot-outline', 'sketch-line', 'frontage-line'])
      this.map.setLayoutProperty(id, 'visibility', 'visible');
  }
  private setupMarkers(): void {
    this.markers.forEach(marker => marker.remove()); this.markers = [];
    if (!this.ready || !this.input || this.mode !== 'normal') return;
    this.input.coordinates.forEach((coord, i) => {
      const el = document.createElement('div'); el.className = 'plot-handle';
      const marker = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(coord).addTo(this.map);
      marker.on('dragstart', () => {
        if (!this.input) return;
        this.showDragPreview(); this.moveDragPreview(); this.onEdit(this.input, 'start');
      });
      marker.on('drag', () => {
        if (!this.input) return;
        const ll = marker.getLngLat();
        this.input = { ...this.input, coordinates: this.input.coordinates.map((p, j) => j === i ? [ll.lng, ll.lat] : p) };
        this.moveDragPreview(); this.onEdit(this.input, 'move');
        if (this.dragTimer) window.clearTimeout(this.dragTimer);
        this.dragTimer = window.setTimeout(() => {
          this.dragTimer = undefined;
          if (this.input) { this.refreshPlot(); this.onEdit(this.input, 'pause'); }
        }, 140);
      });
      marker.on('dragend', () => {
        this.endDragPreview(); this.refreshPlot(); this.refreshBuildings();
        if (this.input) this.onEdit(this.input, 'end');
      });
      this.markers.push(marker);
    });
  }
  private handleClick(coord: LngLat): void {
    if (!this.input) return;
    if (this.mode === 'draw') {
      if (this.input.coordinates.length >= 3) {
        const a = this.map.project(this.input.coordinates[0]), b = this.map.project(coord);
        if (Math.hypot(a.x - b.x, a.y - b.y) <= 22) { this.finishDrawing(); return; }
      }
      this.input = { ...this.input, coordinates: [...this.input.coordinates, coord] };
      this.refreshPlot(); this.onEdit(this.input);
    } else if (this.mode === 'edges' && this.input.coordinates.length > 2) {
      const p = toMetric(coord), metric = this.input.coordinates.map(toMetric);
      const distances = metric.map((a, i) => pointSegmentDistance(p, a, metric[(i + 1) % metric.length]));
      const nearest = distances.indexOf(Math.min(...distances));
      if (distances[nearest] <= 25) {
        const edges = this.input.roadEdges.includes(nearest) ? this.input.roadEdges.filter(i => i !== nearest) : [...this.input.roadEdges, nearest];
        this.input = { ...this.input, roadEdges: edges };
        this.refreshPlot(); this.onEdit(this.input);
      }
    } else if (this.ready) {
      this.popup?.remove();
      this.popup = inspectFeature(this.map, coord);
    }
  }
  finishDrawing(): void {
    if (!this.input || this.mode !== 'draw' || this.input.coordinates.length < 3) return;
    this.setMode('edges');
    this.onFinishDraw(this.input);
  }
  setInput(input: PlotInput, fit = false): void {
    this.popup?.remove();
    this.input = input; this.refreshAll(); if (fit) this.fitPlot();
  }
  updateInput(input: PlotInput): void { this.input = input; this.refreshPlot(); }
  setResult(result?: GeometryResult): void { this.result = result; this.refreshResult(); }
  setView(view: MapView): void { this.view = view; this.refreshView(); }
  setEnvelopeLayers(setback: boolean, heightPlane: boolean): void {
    this.showSetback = setback; this.showHeightPlane = heightPlane; this.refreshView();
  }
  setMode(mode: MapMode): void {
    if (mode === this.mode) return;
    this.popup?.remove();
    if (this.mode === 'normal') {
      this.previousPitch = this.map.getPitch();
      this.map.stop().jumpTo({ pitch: 0 });
    }
    this.mode = mode;
    const editing = mode !== 'normal';
    if (!editing) this.map.jumpTo({ pitch: this.previousPitch });
    this.map.getCanvas().style.cursor = editing ? 'crosshair' : '';
    if (!this.ready) return;
    this.syncBuildings();
    this.refreshPlot();
    if (mode !== 'draw') this.refreshBuildings();
    this.setupMarkers();
    this.refreshView();
  }
  private syncBuildings() {
    if (!this.ready) return;
    const show = this.mode === 'normal' && this.map.getPitch() > 1;
    for (const id of buildingLayers) this.map.setLayoutProperty(id, 'visibility', show ? 'visible' : 'none');
  }
  togglePitch() {
    this.map.easeTo({ pitch: this.map.getPitch() > 1 ? 0 : 43, duration: 350 });
  }
  setNames(visible: boolean) {
    for (const id of ['street-labels', 'place-labels']) this.map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
  }
  fitPlot(): void {
    if (!this.ready || !this.input || this.input.coordinates.length < 3) return;
    const xs = this.input.coordinates.map(p => p[0]), ys = this.input.coordinates.map(p => p[1]);
    const shortLandscape = matchMedia('(max-height: 500px) and (orientation: landscape)').matches;
    this.map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]],
      { padding: shortLandscape ? { top: 48, right: 64, bottom: 36, left: 48 } : { top: 128, right: 64, bottom: 48, left: 48 },
        maxZoom: shortLandscape ? 16.6 : this.map.getPitch() > 1 ? 17.05 : 18.2, duration: 500 });
  }
  resize(): void { this.map.resize(); }
  destroy(): void {
    this.themeObserver.disconnect();
    this.popup?.remove();
    if (this.dragTimer) window.clearTimeout(this.dragTimer);
    this.markers.forEach(m => m.remove());
    this.map.remove();
  }
}
