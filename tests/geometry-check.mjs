import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import proj4 from 'proj4';

const { outputFiles } = await build({
  entryPoints: ['src/geometry.worker.ts'], bundle: true, platform: 'node', format: 'esm',
  write: false, logLevel: 'silent',
});
const classificationBundle = await build({ entryPoints: ['src/classification.ts'], bundle: true,
  platform: 'node', format: 'esm', write: false, logLevel: 'silent' });
const clause53Bundle = await build({ entryPoints: ['src/clause53.ts'], bundle: true,
  platform: 'node', format: 'esm', write: false, logLevel: 'silent' });
const {testRoadsideLine} = await import(
  `data:text/javascript;base64,${Buffer.from(clause53Bundle.outputFiles[0].contents).toString('base64')}`);
const { classifyBuilding, requiredMR50RoadWidth } = await import(
  `data:text/javascript;base64,${Buffer.from(classificationBundle.outputFiles[0].contents).toString('base64')}`);
for (const [height, area, expected] of [
  [22.99, 9999.99, false], [23.00, 9999.99, true], [23.01, 9999.99, true],
  [22.99, 10000, true], [22.99, 10000.01, true],
]) assert.equal(classifyBuilding(height, area).subjectToMR50, expected, `${height} m / ${area} m²`);
assert.equal(requiredMR50RoadWidth(30000), 10);
assert.equal(requiredMR50RoadWidth(30000.01), 18);
const messages = [];
globalThis.self = { postMessage: message => messages.push(message) };
await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
const plots = JSON.parse(await readFile('public/data/plots.geojson', 'utf8')).features;
const buildings = JSON.parse(await readFile('public/data/buildings.geojson', 'utf8')).features;
const zone = JSON.parse(await readFile('public/data/zones.geojson', 'utf8')).features.find(f => f.properties.OBJECTID === 330);
proj4.defs('EPSG:32647', '+proj=utm +zone=47 +datum=WGS84 +units=m +no_defs');
const projected = ring => ring.map(p => proj4('EPSG:4326', 'EPSG:32647', p));
const noblePlot = plots.find(f => f.properties.id === 'noble-around-ari');
for (const [name, expectedLine, expectedLimit] of [['Building X',21.08,18.50],['Building Y',16.43,14.67]]) {
  const footprint = buildings.find(f => f.properties.name === name && f.properties.height_source === 'onep-eia-height');
  assert.ok(footprint, name);
  const line = testRoadsideLine(projected(footprint.geometry.coordinates[0]),
    projected(noblePlot.geometry.coordinates[0]), noblePlot.properties.road_edges);
  assert.equal(line.applies, true, `${name} mapped roadside calibration`);
  assert.ok(Math.abs(line.frontageM-expectedLine)<.05 && Math.abs(line.requiredM-expectedLimit)<.05, name);
  assert.equal(line.roadEdge, 0);
}
const testPlot = [[0,0],[10,0],[10,45],[0,45],[0,0]];
const equalFootprint = [[0,5],[10,5],[10,35],[0,35],[0,5]];
assert.equal(testRoadsideLine(equalFootprint,testPlot,[0]).applies,false,'strictly more than 1/8');
assert.equal(testRoadsideLine([...equalFootprint].reverse(),testPlot,[0]).applies,false,'winding invariant');
assert.equal(testRoadsideLine(equalFootprint.map(([x,y])=>[x,y+20]),testPlot,[0]).applies,false,'line beyond 20 m');

function run(id, largeUnitCount = null) {
  const f = plots.find(f => f.properties.id === id);
  assert.ok(f, id);
  const input = {
    id, coordinates: f.geometry.coordinates[0].slice(0, -1),
    roadEdges: f.properties.road_edges,
    roadWidthM: f.properties.assumed_road_width_m,
    largeUnitCount, sourceNote: f.properties.note,
    zonePolygons: [zone.geometry.coordinates],
  };
  messages.length = 0;
  globalThis.self.onmessage({ data: { revision: 1, input } });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].error, undefined, messages[0].error);
  return messages[0].result;
}
function errorFor(id, patch = {}) {
  const f = plots.find(f => f.properties.id === id);
  const input = { id, coordinates: f.geometry.coordinates[0].slice(0, -1), roadEdges: f.properties.road_edges,
    roadWidthM: f.properties.assumed_road_width_m, largeUnitCount: null, sourceNote: '', zonePolygons: [zone.geometry.coordinates], ...patch };
  messages.length = 0;
  globalThis.self.onmessage({ data: { revision: 1, input } });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].result, undefined);
  return messages[0].error;
}

const real = run('noble-around-ari');
assert.equal(real.designs.length, 2);
assert.ok(real.areaM2 > 4800 && real.zoneFraction > .999);
assert.ok(real.designs.every(d => d.verdict === 'fit' && d.far <= 8 && !d.checks.some(c => c.status === 'fail')));
assert.equal(real.designs[0].checks.find(c => c.label === 'Garage count').status, 'review');
assert.equal(run('noble-around-ari', 100).designs[0].checks.find(c => c.label === 'Garage count').status, 'pass');
const narrow = run('narrow-soi');
assert.equal(narrow.zoneFraction, 1);
assert.ok(narrow.designs.every(d => d.verdict === 'indicative' && !d.checks.some(c => c.status === 'fail')));
assert.match(narrow.blocker.rule, /UNVERIFIED/);
const sliver = run('sliver');
assert.equal(sliver.envelopeBasis, 'lower-unverified');
assert.equal(sliver.designs.length, 2);
assert.ok(sliver.designs.every(d=>d.verdict==='indicative'&&d.roadside.alternativeApplied));
assert.match(sliver.blocker.rule, /UNVERIFIED/);
assert.ok(run('l-shape').envelopeAreaM2 > 0);
assert.ok(run('corner').issues.some(issue => issue.includes('Corner')));
assert.match(errorFor('zone-straddle'), /50% inside ย\.10-2/);
assert.match(errorFor('noble-around-ari', { roadWidthM: -1 }), /Road width must/);
assert.match(errorFor('noble-around-ari', { roadWidthM: 'text' }), /Road width must/);
assert.match(errorFor('noble-around-ari', { roadWidthM: NaN }), /Road width must/);
const origin = proj4('EPSG:4326', 'EPSG:32647', [100.5446, 13.778]);
const rectangle = [[0,0],[80,0],[80,60],[0,60]].map(([x,y]) => proj4('EPSG:32647', 'EPSG:4326', [origin[0]+x, origin[1]+y]));
messages.length = 0;
globalThis.self.onmessage({ data: { revision: 1, input: { id:'hand-rectangle', coordinates:rectangle,
  roadEdges:[0], roadWidthM:12, largeUnitCount:null, sourceNote:'', zonePolygons:[zone.geometry.coordinates] } } });
const hand = messages[0].result;
assert.ok(hand, messages[0].error);
assert.ok(Math.abs(hand.envelopeAreaM2 - 2016) < .02);
assert.deepEqual(hand.designs.map(d => d.heightM), [32, 57.6]);
assert.deepEqual(hand.designs.map(d => Math.round(d.floorAreaM2)), [28224, 27072]);
const shortFrontage = [[0,0],[12,0],[80,0],[80,60],[0,60]].map(([x,y]) =>
  proj4('EPSG:32647', 'EPSG:4326', [origin[0]+x, origin[1]+y]));
messages.length = 0;
globalThis.self.onmessage({data:{revision:1,input:{id:'short-frontage',coordinates:shortFrontage,
  roadEdges:[0],roadWidthM:12,largeUnitCount:null,sourceNote:'',zonePolygons:[zone.geometry.coordinates]}}});
const fallback = messages[0].result;
assert.ok(fallback,messages[0].error);
assert.ok(fallback.designs.length>0 && fallback.designs.every(d=>!d.roadside.alternativeApplied),
  '12 m front-space branch applies when no continuous clause 53 line qualifies');
assert.match(hand.designs[0].checks.find(c => c.label === 'Road height plane').detail, /48\.0 m/);
assert.ok(hand.designs.every(d => d.classification.extraLarge && d.classification.highRise));
assert.ok(hand.designs.every(d => d.verdict === 'fit' && d.checks.some(c => c.label === 'Road width + 12 m frontage' && c.status === 'pass')));
const smallRectangle = [[0,0],[35,0],[35,30],[0,30]].map(([x,y]) =>
  proj4('EPSG:32647', 'EPSG:4326', [origin[0]+x, origin[1]+y]));
messages.length = 0;
globalThis.self.onmessage({ data: { revision: 1, input: { id:'lower-regime', coordinates:smallRectangle,
  roadEdges:[0], roadWidthM:4.5, largeUnitCount:null, sourceNote:'', zonePolygons:[zone.geometry.coordinates] } } });
const smaller = messages[0].result;
assert.ok(smaller, messages[0].error);
assert.equal(smaller.envelopeBasis, 'lower-unverified');
assert.ok(smaller.designs.every(d => d.verdict === 'indicative' && d.heightM < 23 && d.floorAreaM2 < 10000));
assert.ok(smaller.designs.every(d => !d.checks.some(c => c.label === 'Road width + 12 m frontage')));
assert.ok(smaller.designs.every(d => !d.checks.some(c => c.status === 'fail')));
const oneConcept = [[0,0],[15,0],[15,25],[0,25]].map(([x,y]) =>
  proj4('EPSG:32647', 'EPSG:4326', [origin[0]+x, origin[1]+y]));
messages.length = 0;
globalThis.self.onmessage({ data: { revision: 1, input: { id:'one-concept', coordinates:oneConcept,
  roadEdges:[0], roadWidthM:12, largeUnitCount:null, sourceNote:'', zonePolygons:[zone.geometry.coordinates] } } });
const partial = messages[0].result;
assert.ok(partial, messages[0].error);
assert.deepEqual(partial.designs.map(d => d.variant), ['A']);
assert.equal(partial.designs[0].verdict, 'indicative');
assert.deepEqual(partial.omitted.map(item => item.variant), ['B']);
messages.length = 0;
globalThis.self.onmessage({ data: { revision: 2, input: {
  id: 'invalid', coordinates: [[100.544, 13.778], [100.545, 13.779], [100.544, 13.779], [100.545, 13.778]],
  roadEdges: [], roadWidthM: 0, largeUnitCount: null, sourceNote: '', zonePolygons: [zone.geometry.coordinates],
} } });
assert.match(messages[0].error, /Plot edges cross/);
console.log('Geometry fixtures passed: threshold equality, real, parking, corner, narrow, L-shape, sliver, zone refusal, width rejection, bow-tie, hand rectangle, lower regime.');
