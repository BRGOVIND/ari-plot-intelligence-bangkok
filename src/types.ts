import type { LngLat, Multi, Ring } from './geo';
import type { classifyBuilding } from './classification';
import type { RoadsideLine } from './clause53';

export type CheckStatus = 'pass' | 'fail' | 'review';
export type Check = { label: string; status: CheckStatus; detail: string };
export type BuildingClass = ReturnType<typeof classifyBuilding>;
export type PlotInput = {
  id: string;
  coordinates: LngLat[];
  roadEdges: number[];
  roadWidthM: number;
  largeUnitCount: number | null;
  sourceNote: string;
  zonePolygons: LngLat[][][];
};
export type Design = {
  variant: 'A' | 'B';
  verdict: 'fit' | 'indicative' | 'rejected';
  name: string;
  classification: BuildingClass;
  roadside: RoadsideLine & {alternativeApplied: boolean};
  setbackEnvelope: Multi;
  footprint: Multi;
  podium: Multi;
  floorCount: number;
  heightM: number;
  basementCount: number;
  siteCoverage: number;
  floorAreaM2: number;
  far: number;
  osrPercent: number;
  openGroundPercent: number;
  parkingRequired: number;
  parkingIndicative: number;
  checks: Check[];
};
export type GeometryResult = {
  revision: number;
  plotId: string;
  plot: Ring;
  areaM2: number;
  zoneFraction: number;
  envelope: Multi;
  envelopeAreaM2: number;
  envelopeBasis: 'mr50' | 'lower-unverified';
  roadEdges: number[];
  roadWidthM: number;
  designs: Design[];
  blocker: { rule: string; change: string } | null;
  omitted: { variant: 'A' | 'B'; rule: string; change: string }[];
  issues: string[];
};

export type WorkerRequest = { revision: number; input: PlotInput };
export type WorkerResponse = { revision: number; result?: GeometryResult; error?: string };
