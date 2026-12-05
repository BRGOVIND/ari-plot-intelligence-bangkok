import clip, { type Polygon } from 'polygon-clipping';
import { multiArea, ringArea, roadHeightAt, segmentLength, toMetric, type Multi, type Ring, type XY } from './geo';
import { classifyBuilding, requiredMR50RoadWidth } from './classification';
import {testRoadsideLine, type RoadsideLine} from './clause53';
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
  if (n < 3) throw Error('Plot needs at least three corners and 4 m² of area.');
  if (n > 100) throw Error('Plot has over 100 corners; simplify it before analysis.');
  for (let i = 0; i < n; i++) {
    if (segmentLength(ring[i], ring[i + 1]) < 0.3) throw Error('Plot has a duplicate or sub-30 cm edge.');
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (intersects(ring[i], ring[i + 1], ring[j], ring[j + 1])) throw Error('Plot edges cross. Move the affected vertex.');
    }
  }
  if (Math.abs(ringArea(ring)) < 4) throw Error('Plot needs at least three corners and 4 m² of area.');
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

function erodeByEdges(ring: Ring, roadEdges: number[], roadWidthM: number, highRise: boolean, extraM = 0, frontSpace = false): Multi {
  const road = new Set(roadEdges);
  const strips: Polygon[] = [];
  for (let i = 0; i < ring.length - 1; i++) {
    // Clause 53's roadside proxy chooses between class clearances and the 52(6) front-space study.
    const roadInset = roadWidthM < 10 ? Math.max(0, 6 - roadWidthM / 2) : roadWidthM <= 20 ? roadWidthM / 10 : 2;
    const classInset = highRise ? 6 : road.has(i) ? roadInset : 3;
    const legal = frontSpace && road.has(i) ? Math.max(12, classInset) : classInset;
    strips.push(capsule(ring[i], ring[i + 1], legal + extraM));
  }
  try {
    const excluded = clip.union(strips[0], ...strips.slice(1));
    return clip.difference([[ring]], excluded) as Multi;
  } catch {
    // Overlapping capsules on thin plots can make the bulk union numerically
    // ambiguous. Subtracting each one retains the same set difference.
    let remaining: Multi = [[ring]];
    for (const strip of strips) {
      if (!remaining.length) break;
      try { remaining = clip.difference(remaining, strip) as Multi; }
      catch { return []; } // Numerically ambiguous inset cannot support a fitting design.
    }
    return remaining;
  }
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

function makeDesign(variant: 'A' | 'B', name: string, ring: Ring, envelope: Multi, roadEdges: number[], roadWidthM: number,
  siteArea: number, fraction: number, desiredFloors: number, largeUnitCount: number | null,
  footprintGeometry: Multi, roadside: RoadsideLine & {alternativeApplied: boolean}): Design | null {
  const podium = largest(envelope);
  const footprint = largest(footprintGeometry);
  if (!footprint.length) return null;
  const towerArea = multiArea(footprint), podiumArea = multiArea(podium);
  if (towerArea < 100 || podiumArea < 100) return null;
  const slope = Math.min(...footprint[0][0].slice(0, -1).map(p => roadHeightAt(p, ring, roadEdges, roadWidthM)));
  const floors = Math.max(0, Math.min(desiredFloors, Math.floor((slope - 0.01) / 3.2)));
  if (floors < 1) return null;
  const heightM = +(floors * 3.2).toFixed(1);
  let basementCount = -1, parkingRequired = 0, parkingIndicative = 0, floorAreaM2 = 0;
  const spacePerDeck = Math.floor((podiumArea + 0.001) / 32); // 32 m²/stall assumed; metric overlay tolerance avoids losing an exact stall.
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
  const classification = classifyBuilding(heightM, floorAreaM2);
  const requiredRoadM = requiredMR50RoadWidth(floorAreaM2);
  const checks: Check[] = [
    { label: 'Zone ย.10-2', status: fraction > 0.999 ? 'pass' : 'review', detail: fraction > 0.999 ? 'Whole drawn plot is in the official zone polygon.' : `${Math.round(fraction * 100)}% of the plot intersects ย.10-2; split-zone law needs review.` },
    classification.subjectToMR50
      ? { label: 'Boundary clearances', status: 'pass', detail: `MR50 clause 7: 6 m class clearance${roadside.alternativeApplied ? '' : ', with a 12 m modelled front-space overlay'}; survey still needed.` }
      : { label: 'Lower-building clearances (UNVERIFIED)', status: 'review', detail: `BMA clause 50 road clearance and 3 m opening-side study${roadside.alternativeApplied ? '' : ', with a 12 m modelled front-space overlay'}. Road status and facade openings need review.` },
    { label: 'BMA roadside line (UNVERIFIED)', status: 'review', detail: `${roadside.frontageM.toFixed(2)} m continuous road-facing exterior line within 20 m of mapped road vs strictly more than ${roadside.requiredM.toFixed(2)} m (1/8 of ${roadside.perimeterM.toFixed(2)} m outer perimeter). ${roadside.alternativeApplied ? 'Clause 53 roadside alternative modelled.' : 'Clause 52(6) 12 m front-space study used; its 1/6 continuity and internal-road requirements remain untested.'} Legal ROW and interpretation UNVERIFIED.` },
    { label: 'Road height plane', status: heightM <= slope ? 'pass' : 'fail', detail: `${heightM.toFixed(1)} m building; lowest sampled plane on footprint ${slope.toFixed(1)} m. Road edge and ROW need survey.` },
    { label: 'Base FAR ≤ 8', status: far <= 8 ? 'pass' : 'fail', detail: `${far.toFixed(2)}:1 counts ${basementCount} parking decks; floor-accounting interpretation needs review.` },
    { label: 'Zoning OSR ≥ 4%', status: osrPercent >= 4 ? 'pass' : 'fail', detail: `${osrPercent.toFixed(1)}% after a conceptual 5% site-area vehicle reserve. Landscape layout unverified.` },
    { label: 'Residential ground open ≥ 30%', status: groundOpen / siteArea >= 0.3 ? 'pass' : 'fail', detail: `${(100 * groundOpen / siteArea).toFixed(1)}% of land outside the podium outline.` },
    classification.subjectToMR50
      ? { label: 'Road width + 12 m frontage', status: roadWidthM >= requiredRoadM && frontage >= 12 ? 'pass' : 'fail', detail: `MR50 clause 5: assumed ROW ${roadWidthM} m vs ${requiredRoadM} m required; mapped frontage ${frontage.toFixed(1)} m vs 12 m. Continuous public-road access is not verified.` }
      : { label: 'Lower-building road access', status: parkingIndicative >= 15 && roadWidthM < 6 ? 'fail' : 'review', detail: `MR50 clause 5 does not apply below both thresholds. BMA clause 90 requires a continuous public road of at least 6 m for a parking facility with at least 15 spaces; entered width ${roadWidthM} m, indicative spaces ${parkingIndicative}. Public-road status and continuity are UNVERIFIED.` },
    { label: 'Garage count', status: parkingIndicative < parkingRequired ? 'fail' : largeUnitCount === null ? 'review' : 'pass',
      detail: `${parkingIndicative} indicative stalls on ${basementCount} decks vs ${parkingRequired} required by area${largeUnitCount === null ? '; ≥60 m² unit count unknown' : ` or ${largeUnitCount} qualifying units`}. Assumes 32 m²/stall.` },
    { label: 'Permeable ground', status: 'review', detail: 'At least half of legally qualifying open ground must be water-permeable planted area. A detailed site plan is needed.' },
    { label: 'EIA threshold', status: 'review', detail: 'Condominium EIA is triggered by ≥80 units or ≥4,000 m² usable area. This model has no verified unit schedule or statutory usable-area ledger.' },
    { label: 'Permits and source gaps', status: 'review', detail: 'FAR exclusions, unit-size parking schedule, garage ramps, continuous public-road width, legal ROW, EIA, fire access, front open space and site survey require review.' },
  ];
  const verdict = checks.some(c => c.status === 'fail') ? 'rejected' : classification.subjectToMR50 ? 'fit' : 'indicative';
  return { variant, verdict, name, classification, roadside, setbackEnvelope: envelope, footprint, podium, floorCount: floors, heightM, basementCount,
    siteCoverage: podiumArea / siteArea, floorAreaM2, far, osrPercent,
    openGroundPercent: 100 * groundOpen / siteArea, parkingRequired, parkingIndicative, checks };
}

type Blocker = { rule: string; change: string };
type SearchResult = { design: Design | null; blocker: Blocker };

function explainBlocker(label: string): Blocker {
  const changes: Record<string, string> = {
    'Road width + 12 m frontage': 'Choose a verified wider public road with enough frontage, or reduce height and counted area below both MR50 thresholds.',
    'Lower-building road access': 'Choose a verified road at least 6 m wide for a parking facility with 15 or more spaces, or revise the parking plan.',
    'Base FAR ≤ 8': 'Reduce floors or footprint until counted floor area is at most eight times plot area.',
    'Zoning OSR ≥ 4%': 'Reduce counted floor area or ground coverage to provide more qualifying open space.',
    'Residential ground open ≥ 30%': 'Shrink the ground footprint to leave at least 30% of the plot open.',
    'Garage count': 'Reduce demand or verify a parking layout and unit schedule that supplies the required spaces.',
    'Road height plane': 'Reduce floors or verify a wider road and its opposite legal boundary.',
  };
  return { rule: label, change: changes[label] || 'Revise the plot or verify the site conditions behind this check.' };
}

function chooseDesign(variant: 'A' | 'B', name: string, ring: Ring, lowerEnvelope: Multi, mr50Envelope: Multi,
  roadEdges: number[], roadWidthM: number, siteArea: number, fraction: number,
  desiredFloors: number, largeUnitCount: number | null): SearchResult {
  let bestRejected: Design | null = null;
  const extraOptions = variant === 'A' ? [0] : [2, 4, 6];
  const insetOptions = [0, 2, 4, 6, 8, 12]; // Search resolution is a modelling choice, not a legal increment.
  for (const mr50 of [true, false]) {
    if (mr50 && (roadWidthM < 10 || frontageM(ring, roadEdges) < 12)) continue;
    const roadsideCache = new Map<number, Multi>([[0, mr50 ? mr50Envelope : lowerEnvelope]]);
    const frontCache = new Map<number, Multi>();
    const lineCache = new Map<number, RoadsideLine>();
    const geometryAt = (inset: number, frontSpace: boolean): Multi => {
      const cache = frontSpace ? frontCache : roadsideCache;
      if (!cache.has(inset)) cache.set(inset, erodeByEdges(ring, roadEdges, roadWidthM, mr50, inset, frontSpace));
      return cache.get(inset)!;
    };
    for (let floors = desiredFloors; floors >= 1; floors--) {
      for (const inset of insetOptions) {
        const roadsideEnvelope = geometryAt(inset, false);
        if (!roadsideEnvelope.length || multiArea(roadsideEnvelope) < 100) continue;
        for (const extra of extraOptions) {
          const roadFootprint = geometryAt(inset + extra, false);
          if (!roadFootprint.length || multiArea(largest(roadFootprint)) < 100) continue;
          if (!lineCache.has(inset + extra))
            lineCache.set(inset + extra, testRoadsideLine(largest(roadFootprint)[0][0], ring, roadEdges));
          const roadside = lineCache.get(inset + extra)!;
          const envelope = roadside.applies ? roadsideEnvelope : geometryAt(inset, true);
          const footprint = roadside.applies ? roadFootprint : geometryAt(inset + extra, true);
          if (!envelope.length || !footprint.length || multiArea(largest(footprint)) < 100) continue;
          const finalLine = roadside.applies ? roadside : testRoadsideLine(largest(footprint)[0][0], ring, roadEdges);
          const candidate = makeDesign(variant, name, ring, envelope, roadEdges, roadWidthM,
            siteArea, fraction, floors, largeUnitCount, footprint, {...finalLine, alternativeApplied: roadside.applies});
          if (!candidate || candidate.floorCount !== floors || candidate.classification.subjectToMR50 !== mr50) continue;
          if (candidate.verdict !== 'rejected') return { design: candidate, blocker: { rule: '', change: '' } };
          const fails = candidate.checks.filter(c => c.status === 'fail');
          if (!bestRejected || fails.length < bestRejected.checks.filter(c => c.status === 'fail').length) bestRejected = candidate;
        }
      }
    }
  }
  if (bestRejected) {
    const priority = ['Road width + 12 m frontage', 'Lower-building road access', 'Residential ground open ≥ 30%',
      'Zoning OSR ≥ 4%', 'Base FAR ≤ 8', 'Garage count', 'Road height plane'];
    const label = priority.find(name => bestRejected!.checks.some(c => c.label === name && c.status === 'fail'))
      || bestRejected.checks.find(c => c.status === 'fail')?.label || 'Setback footprint';
    return { design: null, blocker: explainBlocker(label) };
  }
  return { design: null, blocker: {
    rule: 'Conservative lower-building front space (UNVERIFIED)',
    change: 'Use a wider plot or verify a roadside alternative under BMA clause 53 with a surveyed road and facade line.',
  } };
}

function calculate(revision: number, input: WorkerRequest['input']): GeometryResult {
  if (typeof input.roadWidthM !== 'number' || !Number.isFinite(input.roadWidthM) || input.roadWidthM < 0 || input.roadWidthM > 80)
    throw Error('Road width must be a finite number from 0 to 80 m.');
  const plot = close(input.coordinates.map(toMetric));
  validate(plot);
  const areaM2 = Math.abs(ringArea(plot));
  const roadEdges = input.roadEdges.filter(i => Number.isInteger(i) && i >= 0 && i < plot.length - 1);
  const width = input.roadWidthM;
  const fraction = zoneFraction(plot, input.zonePolygons);
  if ((1 - fraction) * areaM2 > 0.001) throw Error(`This plot is ${Number((fraction * 100).toFixed(1))}% inside ย.10-2. Move or resize it to fit this zone.`);
  const lowerEnvelope = erodeByEdges(plot, roadEdges, width, false);
  const lowerFrontEnvelope = erodeByEdges(plot, roadEdges, width, false, 0, true);
  const mr50Envelope = erodeByEdges(plot, roadEdges, width, true);
  const issues: string[] = [];
  if (!roadEdges.length) issues.push('No road-facing boundary is assigned. Select a road edge before interpreting height and access.');
  if (frontageChains(roadEdges, plot.length - 1) > 1 || bentRoadFrontage(plot, roadEdges))
    issues.push('Corner or bent road frontage: one ROW width and conservative minimum height planes are used; road identity and statutory corner exceptions need separate review.');
  if (width > 0 && width < 6) issues.push('A road under 6 m cannot support the published continuous-road connection for parking facilities with at least 15 spaces.');
  if (fraction < 0.999) issues.push('Plot crosses or leaves ย.10-2. This one-zone prototype cannot certify it.');
  const designs: Design[] = [];
  const omitted: { variant: 'A' | 'B'; rule: string; change: string }[] = [];
  if (roadEdges.length) {
    const units = input.largeUnitCount === null ? null : Math.max(0, Math.floor(input.largeUnitCount));
    for (const [variant, name, cap] of [['A', 'Broad block / up to 10 floors', 10],
      ['B', 'Slender tower / up to 18 floors', 18]] as const) {
      const found = chooseDesign(variant, name, plot, lowerEnvelope, mr50Envelope, roadEdges, width, areaM2, fraction, cap, units);
      if (found.design) designs.push(found.design);
      else omitted.push({ variant, ...found.blocker });
    }
  }
  const fitCount = designs.filter(d => d.verdict === 'fit').length;
  const blocker: Blocker | null = fitCount ? null : !roadEdges.length
    ? { rule: 'Road-facing edge', change: 'Select the plot edge that faces a public road.' }
    : width === 0 ? { rule: 'Road width', change: 'Enter a surveyed positive public-road width.' }
    : designs.some(d => d.verdict === 'indicative')
      ? { rule: 'Lower-building frontage (UNVERIFIED)', change: 'Verify legal roadside status and the BMA clause 53 building-line test; indicative studies do not count as fitting.' }
      : omitted[0] ? { rule: omitted[0].rule, change: omitted[0].change }
      : { rule: 'Setback footprint', change: 'Choose a wider plot or verify the road and plot boundary.' };
  const envelopeBasis = designs[0]?.classification.subjectToMR50 ? 'mr50' : 'lower-unverified';
  const envelope = designs[0]?.setbackEnvelope ?? lowerFrontEnvelope;
  if (envelopeBasis === 'lower-unverified') issues.push('Lower-building frontage remains UNVERIFIED: clause 53 roadside candidates use BMA clause 50 road clearance and a 3 m side study; others use a 12 m front-space study under clause 52(6). Road status, facade openings and legal ROW need review.');
  if (designs.some(d => d.roadside.alternativeApplied)) issues.push('Clause 53 is a geometric proxy using a mapped plot edge, continuous outer facade length, and a 20 m band. The public road boundary and legal interpretation are UNVERIFIED.');
  if (designs.some(d => d.classification.subjectToMR50 !== designs[0].classification.subjectToMR50))
    issues.push(`Concepts use different building classes. The envelope view follows Concept ${designs[0].variant}; each concept has its own setback footprint.`);
  if (!envelope.length || multiArea(envelope) < 100) issues.push('Setbacks leave no usable 100 m² component under the displayed building class.');
  if (envelope.length > 1) issues.push(`Setbacks split the envelope into ${envelope.length} pieces. Concepts use the largest component; disconnected pieces are not merged.`);
  if (input.sourceNote) issues.push(input.sourceNote);
  return { revision, plotId: input.id, plot, areaM2, zoneFraction: fraction,
    envelope, envelopeAreaM2: multiArea(envelope), envelopeBasis, roadEdges, roadWidthM: width,
    designs, blocker, omitted, issues };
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
