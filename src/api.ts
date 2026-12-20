import type { GeometryResult, PlotInput, WorkerResponse } from './types';

export class AnalysisError extends Error {}

let worker: Worker | undefined;
let nextRevision = 0;
const pending = new Map<number, { resolve: (value: GeometryResult) => void; reject: (reason: Error) => void; requestedRevision: number }>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./geometry.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const message = event.data;
    const call = pending.get(message.revision);
    if (!call) return;
    pending.delete(message.revision);
    if (message.error) call.reject(new Error(message.error));
    else if (message.result) call.resolve({ ...message.result, revision: call.requestedRevision });
    else call.reject(new AnalysisError('Geometry worker returned no result.'));
  };
  worker.onerror = () => {
    for (const call of pending.values()) call.reject(new AnalysisError('Geometry worker failed.'));
    pending.clear();
    worker?.terminate();
    worker = undefined;
  };
  return worker;
}

export function calculate(input: PlotInput, revision: number): Promise<GeometryResult> {
  const transportRevision = ++nextRevision;
  return new Promise((resolve, reject) => {
    pending.set(transportRevision, { resolve, reject, requestedRevision: revision });
    getWorker().postMessage({ revision: transportRevision, input });
  });
}
