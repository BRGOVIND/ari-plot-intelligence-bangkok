import type { LngLat } from './geo';
import type { PlotInput } from './types';

export type Feature = { type: 'Feature'; geometry: { type: string; coordinates: any }; properties: Record<string, any> };
export type Collection = { type: 'FeatureCollection'; features: Feature[] };
export type SiteData = { buildings: Collection; roads: Collection; zones: Collection; plots: Collection };

export async function loadSiteData(): Promise<SiteData> {
  const names = ['buildings', 'roads', 'zones', 'plots'] as const;
  const values = await Promise.all(names.map(async name => {
    const response = await fetch(`/data/${name}.geojson`);
    if (!response.ok) throw new Error(`${name} snapshot is unavailable`);
    return response.json() as Promise<Collection>;
  }));
  return { buildings: values[0], roads: values[1], zones: values[2], plots: values[3] };
}

export function inputFromFeature(feature: Feature, zones: Collection): PlotInput {
  const selected = zones.features.find(f => Number(f.properties.OBJECTID) === 330);
  if (!selected) throw new Error('Ari ย.10-2 zone snapshot is unavailable.');
  const zonePolygons: LngLat[][][] = selected.geometry.type === 'Polygon' ? [selected.geometry.coordinates] : selected.geometry.coordinates;
  const ring: LngLat[] = feature.geometry.coordinates[0];
  return {
    id: String(feature.properties.id),
    coordinates: ring.slice(0, -1),
    roadEdges: feature.properties.road_edges || [],
    roadWidthM: Number(feature.properties.assumed_road_width_m || 0),
    largeUnitCount: null,
    sourceNote: String(feature.properties.note || ''),
    zonePolygons,
  };
}
