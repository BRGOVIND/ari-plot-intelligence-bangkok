// Runs the deployed worker in the open public browser session. No application code is modified.
import proj4 from 'proj4';

const wsUrl = process.env.ARI_CDP_URL;
if (!wsUrl) throw Error('ARI_CDP_URL is required');
proj4.defs('EPSG:32647', '+proj=utm +zone=47 +datum=WGS84 +units=m +no_defs');
const center = proj4('EPSG:4326', 'EPSG:32647', [100.5446, 13.778]);
const ll = p => proj4('EPSG:32647', 'EPSG:4326', [center[0] + p[0], center[1] + p[1]]);
const rect = [[0, 0], [80, 0], [80, 60], [0, 60]];
const circle = n => Array.from({ length: n }, (_, i) => [55 * Math.cos(i * 2 * Math.PI / n), 55 * Math.sin(i * 2 * Math.PI / n)]);
const shapes = [
  ['bow-tie', [[0,0],[80,60],[0,60],[80,0]]],
  ['triangle', [[0,0],[90,0],[45,85]]],
  ['U', [[0,0],[100,0],[100,90],[70,90],[70,30],[30,30],[30,90],[0,90]]],
  ['48 vertices', circle(48)],
  ['clockwise', rect], ['counterclockwise', [...rect].reverse()],
  ['near-duplicate vertex', [[0,0],[.1,0],[80,0],[80,60],[0,60]]],
  ['101 vertices', circle(101)],
  ['small low-rise legal regime', [[0,0],[35,0],[35,30],[0,30]], 4.5],
  ['tiny 64 m2', [[0,0],[8,0],[8,8],[0,8]]],
  ['huge 40000 m2', [[0,0],[200,0],[200,200],[0,200]]],
  ['outside zone', [[3000,3000],[3100,3000],[3100,3100],[3000,3100]]],
  ['no road', rect, 12, []], ['width 0', rect, 0], ['width 80', rect, 80],
  ['width negative', rect, -1], ['width NaN', rect, null], ['4 m soi', rect, 4],
  ['width 100 capped', rect, 100],
  ['duplicate dragged vertex', [[0,0],[80,0],[80,0],[0,60]]],
].map(([name, points, roadWidthM = 12, roadEdges = [0]]) => ({ name, coordinates: points.map(ll), roadWidthM, roadEdges }));

const ws = new WebSocket(wsUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let nextId = 0;
const pending = new Map();
ws.onmessage = event => {
  const response = JSON.parse(event.data);
  if (!response.id || !pending.has(response.id)) return;
  const { resolve, reject } = pending.get(response.id);
  pending.delete(response.id);
  response.error ? reject(Error(response.error.message)) : resolve(response.result);
};
function send(method, params = {}, sessionId) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
}
const { targetInfos } = await send('Target.getTargets');
const target = targetInfos.find(t => t.type === 'page' && t.url.startsWith('https://ari-plot-intelligence-brgovind-2026.lifedesignkerala.chatgpt.site/tool'));
if (!target) throw Error('Public tool page missing');
const { sessionId } = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true });
const expression = `(${async function(shapes) {
  const root = location.origin;
  const [plots, zones] = await Promise.all(['plots', 'zones'].map(async name => {
    const r = await fetch(root + '/data/' + name + '.geojson', { cache: 'no-store' });
    if (!r.ok) throw Error(name + ' ' + r.status);
    return r.json();
  }));
  const zone = zones.features.find(f => Number(f.properties.OBJECTID) === 330);
  const zonePolygons = zone.geometry.type === 'Polygon' ? [zone.geometry.coordinates] : zone.geometry.coordinates;
  const workerUrl = performance.getEntriesByType('resource').find(x => x.name.includes('geometry.worker-'))?.name;
  if (!workerUrl) throw Error('Live worker URL missing');
  const worker = new Worker(workerUrl, { type: 'module' });
  const saved = plots.features.map(f => ({ name: f.properties.id, input: { id: f.properties.id, coordinates: f.geometry.coordinates[0].slice(0, -1), roadEdges: f.properties.road_edges, roadWidthM: f.properties.assumed_road_width_m, largeUnitCount: null, sourceNote: '', zonePolygons } }));
  const sample = shapes.map(s => ({ name: s.name, input: { id: s.name, coordinates: s.coordinates, roadEdges: s.roadEdges, roadWidthM: s.name === 'width NaN' ? NaN : s.roadWidthM, largeUnitCount: null, sourceNote: '', zonePolygons } }));
  const noble = saved.find(x => x.name === 'noble-around-ari');
  for (const n of [79, 80, 81]) sample.push({ name: 'large unit count ' + n, input: { ...noble.input, largeUnitCount: n } });
  const ringArea = ring => Math.abs(ring.slice(0, -1).reduce((sum, p, i) => sum + p[0] * ring[i+1][1] - ring[i+1][0] * p[1], 0) / 2);
  const multiArea = multi => multi.reduce((sum, poly) => sum + ringArea(poly[0]) - poly.slice(1).reduce((holes, ring) => holes + ringArea(ring), 0), 0);
  let revision = 0;
  async function run(item) {
    const id = ++revision;
    const message = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('worker timeout')), 15000);
      const onMessage = event => { if (event.data.revision !== id) return; clearTimeout(timeout); worker.removeEventListener('message', onMessage); resolve(event.data); };
      worker.addEventListener('message', onMessage);
      worker.postMessage({ revision: id, input: item.input });
    });
    const r = message.result;
    return { name: item.name, error: message.error ?? null, areaM2: r?.areaM2 ?? null, zoneFraction: r?.zoneFraction ?? null, envelopeAreaM2: r?.envelopeAreaM2 ?? null, blocker: r?.blocker ?? null, designs: r?.designs.map(d => {
      const footprintM2 = multiArea(d.footprint), podiumM2 = multiArea(d.podium);
      const independentGfaM2 = footprintM2 * d.floorCount + podiumM2 * d.basementCount;
      const independentFar = independentGfaM2 / r.areaM2;
      const independentOpen = 100 * Math.max(0, r.areaM2 - podiumM2) / r.areaM2;
      const independentOsr = 100 * Math.max(0, r.areaM2 - podiumM2 - .05 * r.areaM2) / independentGfaM2;
      return { variant: d.variant, verdict: d.verdict, floors: d.floorCount, decks: d.basementCount, heightM: d.heightM, footprintM2, podiumM2, reportedGfaM2: d.floorAreaM2, independentGfaM2, gfaDeltaM2: independentGfaM2 - d.floorAreaM2, farDelta: independentFar - d.far, osrDeltaPct: independentOsr - d.osrPercent, openDeltaPct: independentOpen - d.openGroundPercent, failures: d.checks.filter(c => c.status === 'fail').map(c => c.label), reviews: d.checks.filter(c => c.status === 'review').map(c => c.label) };
    }) ?? [] };
  }
  const results = [];
  for (const item of [...saved, ...sample]) results.push(await run(item));
  worker.terminate();
  return { origin: root, workerUrl, count: results.length, results };
}})(${JSON.stringify(shapes)})`;
const answer = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
if (answer.exceptionDetails) throw Error(answer.exceptionDetails.text);
const data = answer.result.value;
if (!data || data.count !== 29) throw Error('Expected 29 live worker cases');
for (const result of data.results) console.log(JSON.stringify(result));
ws.close();
