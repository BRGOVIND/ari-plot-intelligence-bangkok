import maplibregl, { type Map } from 'maplibre-gl';
import type { LngLat } from './geo';

export const buildingLayers = ['height-official', 'height-tagged', 'height-estimated', 'height-unknown'];

export function addContext(map: Map) {
  map.addLayer({
    id: 'road-centre', type: 'line', source: 'roads', minzoom: 16,
    filter: ['==', ['get', 'highway'], 'primary'],
    paint: { 'line-color': '#c19f62', 'line-width': 1.5, 'line-dasharray': [5, 4] }
  }, 'height-official');
  map.addLayer({
    id: 'building-base', type: 'fill', source: 'buildings',
    paint: { 'fill-color': '#899e99', 'fill-opacity': 0.22, 'fill-outline-color': '#718882' }
  }, 'height-official');
  // With no glyph URL, MapLibre draws the labels locally.
  map.addLayer({
    id: 'place-labels', type: 'symbol', source: 'buildings', minzoom: 16.6,
    filter: ['!=', ['get', 'label'], ''],
    layout: {
      'text-field': ['get', 'label'], 'text-font': ['Arial'], 'text-size': 12,
      'text-max-width': 11, 'text-padding': 12, 'text-anchor': 'center'
    },
    paint: { 'text-halo-width': 1.6 }
  });
  map.addLayer({
    id: 'street-labels', type: 'symbol', source: 'roads',
    filter: ['!=', ['get', 'name'], ''],
    layout: {
      'symbol-placement': 'line', 'symbol-spacing': 340, 'text-field': ['get', 'name'],
      'text-font': ['Arial Bold'], 'text-size': ['case', ['==', ['get', 'highway'], 'primary'], 14, 12],
      'text-pitch-alignment': 'viewport', 'text-padding': 8, 'text-letter-spacing': 0.04
    },
    paint: { 'text-halo-width': 2 }
  });
}

export function setMapPalette(map: Map, dark: boolean) {
  map.setPaintProperty('canvas', 'background-color', dark ? '#1c282c' : '#edf1ed');
  map.setPaintProperty('zone-fill', 'fill-color', [
    'case', ['==', ['get', 'OBJECTID'], 330],
    dark ? '#233a37' : '#dfeade', dark ? '#48362f' : '#f3dfc7'
  ]);
  map.setPaintProperty('zone-border', 'line-color', dark ? '#d4b582' : '#926735');
  map.setPaintProperty('road-casing', 'line-color', dark ? '#64767a' : '#a1aca9');
  map.setPaintProperty('road-paving', 'line-color', dark ? '#374954' : '#fffef8');
  for (const layer of ['place-labels', 'street-labels']) {
    map.setPaintProperty(layer, 'text-color', dark ? '#f2f8f7' : '#263b40');
    map.setPaintProperty(layer, 'text-halo-color', dark ? '#1b2a31' : '#f9fcf8');
  }
}

export function inspectFeature(map: Map, point: LngLat) {
  const [feature] = map.queryRenderedFeatures(map.project(point), {
    layers: ['street-labels', 'place-labels', 'road-paving', 'building-base', ...buildingLayers]
  });
  if (!feature) return;
  const p = feature.properties;
  const road = feature.source === 'roads';
  const title = document.createElement('strong');
  title.textContent = p.name || (road ? 'Unnamed road' : 'Unnamed building');
  const detail = document.createElement('p');
  if (road) {
    detail.textContent = [p.highway?.replaceAll('_', ' '), p.surface, 'Width unverified'].filter(Boolean).join(' · ');
  } else {
    const height = Number(p.height_m).toLocaleString('en-US');
    switch (p.height_source) {
      case 'onep-eia-height': detail.textContent = height + ' m · ONEP environmental record'; break;
      case 'osm-height-tag': detail.textContent = height + ' m · OpenStreetMap height tag'; break;
      case 'estimated-from-osm-levels': detail.textContent = height + ' m estimated from ' + p.levels + ' mapped floors'; break;
      default: detail.textContent = 'Height unknown · shown at 9 m for context';
    }
  }
  const content = document.createElement('div');
  content.append(title, detail);
  return new maplibregl.Popup({ offset: 10, maxWidth: '210px', focusAfterOpen: false, closeOnClick: false })
    .setLngLat(point).setDOMContent(content).addTo(map);
}
