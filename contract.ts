// Public type entry point for the current UI/worker contract.
// Re-export the implementation's types; do not maintain a parallel schema here.
export type { LngLat, XY, Ring, Multi } from './src/geo';
export type {
  CheckStatus,
  Check,
  PlotInput,
  Design,
  GeometryResult,
  WorkerRequest,
  WorkerResponse,
} from './src/types';
