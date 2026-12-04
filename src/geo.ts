import proj4 from 'proj4';

export type XY = [number, number];
export type Ring = XY[];
export type Multi = Ring[][];
export type LngLat = [number, number];

proj4.defs('EPSG:32647', '+proj=utm +zone=47 +datum=WGS84 +units=m +no_defs');

export const toMetric = (p: LngLat): XY => proj4('EPSG:4326', 'EPSG:32647', p) as XY;
export const toLngLat = (p: XY): LngLat => proj4('EPSG:32647', 'EPSG:4326', p) as LngLat;

export function ringArea(ring: Ring): number {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++)
    sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return sum / 2;
}

export function multiArea(multi: Multi): number {
  return multi.reduce((total, polygon) => total + Math.abs(ringArea(polygon[0])) -
    polygon.slice(1).reduce((holes, ring) => holes + Math.abs(ringArea(ring)), 0), 0);
}

export function segmentLength(a: XY, b: XY): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

export function pointSegmentDistance(p: XY, a: XY, b: XY): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

export function roadHeightAt(p: XY, ring: Ring, roadEdges: number[], widthM: number): number {
  if (!roadEdges.length || widthM <= 0) return 0;
  const orientation = ringArea(ring) >= 0 ? 1 : -1;
  let limit = Infinity;
  for (const index of roadEdges) {
    const a = ring[index], b = ring[index + 1];
    if (!a || !b) continue;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const signed = orientation * (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / Math.hypot(dx, dy);
    // Taking the minimum of affine planes keeps triangle interpolation conservative.
    // A plane continued past a finite road edge may understate corner/concave allowances.
    limit = Math.min(limit, 2 * (widthM + signed));
  }
  return Number.isFinite(limit) ? Math.max(0, limit) : 0;
}
