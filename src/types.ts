import type { LngLat, Multi, Ring } from './geo';

export type CheckStatus = 'pass' | 'fail' | 'review';
export type Check = { label: string; status: CheckStatus; detail: string };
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
  name: string;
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
  roadEdges: number[];
  roadWidthM: number;
  designs: Design[];
  issues: string[];
};

export type WorkerRequest = { revision: number; input: PlotInput };
export type WorkerResponse = { revision: number; result?: GeometryResult; error?: string };
