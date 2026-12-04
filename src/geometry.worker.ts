import clip, { type Polygon } from 'polygon-clipping';
import { multiArea, ringArea, roadHeightAt, segmentLength, toMetric, type Multi, type Ring, type XY } from './geo';
import type { Check, Design, GeometryResult, WorkerRequest, WorkerResponse } from './types';

const close = (ring: Ring): Ring => {
  const copy = ring.slice();
  if (copy.length && (copy[0][0] !== copy.at(-1)![0] || copy[0][1] !== copy.at(-1)![1])) copy.push(copy[0]);
  return copy;
};

function orientation(a: XY, b: XY, c: XY): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function intersects(a: XY, b: XY, c: XY, d: XY): boolean {
  const s1 = orientation(a, b, c), s2 = orientation(a, b, d);
  const s3 = orientation(c, d, a), s4 = orientation(c, d, b);
  return s1 * s2 < -1e-8 && s3 * s4 < -1e-8;
}

function validate(ring: Ring): void {
  const n = ring.length - 1;
  if (n < 3 || Math.abs(ringArea(ring)) < 4) throw Error('Plot needs at least three corners and 4 m² of area.');
  if (n > 100) throw Error('Plot has over 100 corners; simplify it before analysis.');
  for (let i = 0; i < n; i++) {
    if (segmentLength(ring[i], ring[i + 1]) < 0.3) throw Error('Plot has a duplicate or sub-30 cm edge.');
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (intersects(ring[i], ring[i + 1], ring[j], ring[j + 1])) throw Error('Plot edges cross. Move the affected vertex.');
    }
  }
}

function hull(points: XY[]): Ring {
  const sorted = points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const build = (array: XY[]): XY[] => {
    const stack: XY[] = [];
    for (const p of array) {
      while (stack.length >= 2 && orientation(stack.at(-2)!, stack.at(-1)!, p) <= 0) stack.pop();
      stack.push(p);
    }
    return stack;
  };
  const lower = build(sorted), upper = build(sorted.slice().reverse());
  return close(lower.slice(0, -1).concat(upper.slice(0, -1)));
}

function capsule(a: XY, b: XY, radius: number): Polygon {
  const points: XY[] = [];
  for (const center of [a, b])
    for (let j = 0; j < 32; j++) {
      const angle = 2 * Math.PI * j / 32;
      points.push([center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)]);
    }
  return [hull(points)];
}

function erodeByEdges(ring: Ring, roadEdges: number[], roadWidthM: number, highRise: boolean, extraM = 0): Multi {
  const road = new Set(roadEdges);
  const strips: Polygon[] = [];
  for (let i = 0; i < ring.length - 1; i++) {
    // The 6 m high-rise boundary clearance is independent of facade openings.
    const legal = highRise ? 6 : road.has(i)
      ? roadWidthM < 10 ? Math.max(0, 6 - roadWidthM / 2) : roadWidthM <= 20 ? roadWidthM / 10 : 2
      : 3;
    strips.push(capsule(ring[i], ring[i + 1], legal + extraM));
  }
  const excluded = clip.union(strips[0], ...strips.slice(1));
  return clip.difference([[ring]], excluded) as Multi;
}

function largest(multi: Multi): Multi {
  if (!multi.length) return [];
  return [multi.reduce((best, polygon) => multiArea([polygon]) > multiArea([best]) ? polygon : best)];
}

function frontageM(ring: Ring, roadEdges: number[]): number {
  const set = new Set(roadEdges);
  const n = ring.length - 1;
  if (!set.size) return 0;
  let longest = 0;
  for (let start = 0; start < n; start++) {
    if (!set.has(start) || set.has((start + n - 1) % n)) continue;
    let length = 0;
    for (let i = start; set.has(i % n) && i < start + n; i++) length += segmentLength(ring[i % n], ring[i % n + 1]);
    longest = Math.max(longest, length);
  }
  return longest || roadEdges.reduce((sum, i) => sum + (ring[i + 1] ? segmentLength(ring[i], ring[i + 1]) : 0), 0);
}

function frontageChains(roadEdges: number[], edgeCount: number): number {
  const set = new Set(roadEdges);
  return roadEdges.filter(i => !set.has((i + edgeCount - 1) % edgeCount)).length;
}

function bentRoadFrontage(ring: Ring, roadEdges: number[]): boolean {
  const selected = new Set(roadEdges);
  const n = ring.length - 1;
  for (const i of roadEdges) {
    const next = (i + 1) % n;
    if (!selected.has(next)) continue;
    const a = ring[i], b = ring[i + 1], c = ring[(i + 2) % n];
    const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
    const cosine = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy));
    if (cosine < Math.cos(Math.PI / 6)) return true;
  }
  return false;
}

function zoneFraction(plot: Ring, zones: Ring[][]): number {
  if (!zones.length) return 0;
  const zoneMulti = zones.map(poly => poly.map(r => close(r.map(toMetric))));
  const overlap = clip.intersection([[plot]], zoneMulti as Multi) as Multi;
  return Math.min(1, multiArea(overlap) / Math.abs(ringArea(plot)));
}

function makeDesign(name: string, ring: Ring, envelope: Multi, roadEdges: number[], roadWidthM: number,
  siteArea: number, fraction: number, extraM: number, desiredFloors: number, largeUnitCount: number | null): Design | null {
  const podium = largest(envelope);
  const footprint = largest(extraM ? erodeByEdges(ring, roadEdges, roadWidthM, true, extraM) : podium);
  if (!footprint.length) return null;
  const towerArea = multiArea(footprint), podiumArea = multiArea(podium);
  if (towerArea < 100 || podiumArea < 100) return null;
  const slope = Math.min(...footprint[0][0].slice(0, -1).map(p => roadHeightAt(p, ring, roadEdges, roadWidthM)));
  const floors = Math.max(0, Math.min(desiredFloors, Math.floor((slope - 0.01) / 3.2)));
  if (floors < 1) return null;
  const heightM = +(floors * 3.2).toFixed(1);
  let basementCount = -1, parkingRequired = 0, parkingIndicative = 0, floorAreaM2 = 0;
  const spacePerDeck = Math.floor(podiumArea / 32); // Assumed gross garage area per stall.
  for (let decks = 0; decks <= 8; decks++) {
    const gross = towerArea * floors + podiumArea * decks;
    const required = Math.max(Math.ceil(gross / 120), largeUnitCount ?? 0);
    if (spacePerDeck * decks >= required && gross <= 8 * siteArea) {
      basementCount = decks;
      floorAreaM2 = gross;
      parkingRequired = required;
      parkingIndicative = spacePerDeck * decks;
      break;
    }
  }
  if (basementCount < 0) {
    basementCount = 8;
    floorAreaM2 = towerArea * floors + podiumArea * 8;
    parkingRequired = Math.max(Math.ceil(floorAreaM2 / 120), largeUnitCount ?? 0);
    parkingIndicative = spacePerDeck * 8;
  }
  const far = floorAreaM2 / siteArea;
  const groundOpen = Math.max(0, siteArea - podiumArea);
  const zoningOpen = Math.max(0, groundOpen - siteArea * 0.05); // Explicit conceptual 5% vehicle circulation reserve.
  const osrPercent = 100 * zoningOpen / floorAreaM2;
  const frontage = frontageM(ring, roadEdges);
  const requiredRoadM = floorAreaM2 > 30000 ? 18 : 10;
  const checks: Check[] = [
    { label: 'Zone ย.10-2', status: fraction > 0.999 ? 'pass' : 'review', detail: fraction > 0.999 ? 'Whole drawn plot is in the official zone polygon.' : `${Math.round(fraction * 100)}% of the plot intersects ย.10-2; split-zone law needs review.` },
    { label: 'Boundary clearances', status: 'pass', detail: '6 m finite-segment clearance for this high-rise or extra-large building, including concave edges.' },
    { label: 'Road height plane', status: heightM <= slope ? 'pass' : 'fail', detail: `${heightM.toFixed(1)} m building; lowest sampled plane on footprint ${slope.toFixed(1)} m. Road edge and ROW need survey.` },
    { label: 'Base FAR ≤ 8', status: far <= 8 ? 'pass' : 'fail', detail: `${far.toFixed(2)}:1 counts ${basementCount} parking decks; floor-accounting interpretation needs review.` },
    { label: 'Zoning OSR ≥ 4%', status: osrPercent >= 4 ? 'pass' : 'fail', detail: `${osrPercent.toFixed(1)}% after a conceptual 5% site-area vehicle reserve. Landscape layout unverified.` },
    { label: 'Residential ground open ≥ 30%', status: groundOpen / siteArea >= 0.3 ? 'pass' : 'fail', detail: `${(100 * groundOpen / siteArea).toFixed(1)}% of land outside the podium outline.` },
    { label: 'Road width + 12 m frontage', status: roadWidthM >= requiredRoadM && frontage >= 12 ? 'pass' : 'fail', detail: `Assumed ROW ${roadWidthM} m vs ${requiredRoadM} m required; mapped frontage ${frontage.toFixed(1)} m vs 12 m.` },
    { label: 'Garage count', status: parkingIndicative < parkingRequired ? 'fail' : largeUnitCount === null ? 'review' : 'pass',
      detail: `${parkingIndicative} indicative stalls on ${basementCount} decks vs ${parkingRequired} required by area${largeUnitCount === null ? '; ≥60 m² unit count unknown' : ` or ${largeUnitCount} qualifying units`}. Assumes 32 m²/stall.` },
    { label: 'Permeable ground', status: 'review', detail: 'At least half of legally qualifying open ground must be water-permeable planted area. A detailed site plan is needed.' },
    { label: 'EIA threshold', status: 'review', detail: 'Condominium EIA is triggered by ≥80 units or ≥4,000 m² usable area. This model has no verified unit schedule or statutory usable-area ledger.' },
    { label: 'Permits and source gaps', status: 'review', detail: 'FAR exclusions, unit-size parking schedule, garage ramps, continuous public-road width, legal ROW, EIA, fire access and site survey require review.' },
  ];
  return { name, footprint, podium, floorCount: floors, heightM, basementCount,
    siteCoverage: podiumArea / siteArea, floorAreaM2, far, osrPercent,
    openGroundPercent: 100 * groundOpen / siteArea, parkingRequired, parkingIndicative, checks };
}

function calculate(revision: number, input: WorkerRequest['input']): GeometryResult {
  const plot = close(input.coordinates.map(toMetric));
  validate(plot);
  const areaM2 = Math.abs(ringArea(plot));
  const roadEdges = input.roadEdges.filter(i => Number.isInteger(i) && i >= 0 && i < plot.length - 1);
  const width = Math.max(0, Math.min(80, input.roadWidthM));
  const fraction = zoneFraction(plot, input.zonePolygons);
  const envelope = erodeByEdges(plot, roadEdges, width, true);
  const issues: string[] = [];
  if (!roadEdges.length) issues.push('No road-facing boundary is assigned. Select a road edge before interpreting height and access.');
  if (frontageChains(roadEdges, plot.length - 1) > 1 || bentRoadFrontage(plot, roadEdges))
    issues.push('Corner or bent road frontage: one ROW width and conservative minimum height planes are used; road identity and statutory corner exceptions need separate review.');
  if (width > 0 && width < 6) issues.push('A road under 6 m cannot support the published continuous-road connection for parking facilities with at least 15 spaces.');
  if (fraction < 0.999) issues.push('Plot crosses or leaves ย.10-2. This one-zone prototype cannot certify it.');
  if (!envelope.length || multiArea(envelope) < 100) issues.push('6 m high-rise clearances leave no usable 100 m² component.');
  if (envelope.length > 1) issues.push(`Setbacks split the envelope into ${envelope.length} pieces. Concepts use the largest component; disconnected pieces are not merged.`);
  if (input.sourceNote) issues.push(input.sourceNote);
  const designs: Design[] = [];
  if (roadEdges.length && envelope.length) {
    const units = input.largeUnitCount === null ? null : Math.max(0, Math.floor(input.largeUnitCount));
    const a = makeDesign('Broad block / 10 floors', plot, envelope, roadEdges, width, areaM2, fraction, 0, 10, units);
    const b = makeDesign('Slender tower / 18 floors', plot, envelope, roadEdges, width, areaM2, fraction, 2, 18, units);
    if (a) designs.push(a);
    if (b) designs.push(b);
  }
  return { revision, plotId: input.id, plot, areaM2, zoneFraction: fraction,
    envelope, envelopeAreaM2: multiArea(envelope), roadEdges, roadWidthM: width, designs, issues };
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { revision, input } = event.data;
  try {
    const result = calculate(revision, input);
    self.postMessage({ revision, result } satisfies WorkerResponse);
  } catch (error) {
    self.postMessage({ revision, error: error instanceof Error ? error.message : String(error) } satisfies WorkerResponse);
  }
};
