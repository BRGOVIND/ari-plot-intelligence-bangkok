import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: ['src/geometry.worker.ts'], bundle: true, platform: 'node', format: 'esm',
  write: false, logLevel: 'silent',
});
const messages = [];
globalThis.self = { postMessage: message => messages.push(message) };
await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
const plots = JSON.parse(await readFile('public/data/plots.geojson', 'utf8')).features;
const zone = JSON.parse(await readFile('public/data/zones.geojson', 'utf8')).features.find(f => f.properties.OBJECTID === 330);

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

const real = run('noble-around-ari');
assert.equal(real.designs.length, 2);
assert.ok(real.areaM2 > 4800 && real.zoneFraction > .999);
assert.ok(real.designs.every(d => d.far <= 8 && !d.checks.some(c => c.status === 'fail')));
assert.equal(real.designs[0].checks.find(c => c.label === 'Garage count').status, 'review');
assert.equal(run('noble-around-ari', 100).designs[0].checks.find(c => c.label === 'Garage count').status, 'pass');
const narrow = run('narrow-soi');
assert.equal(narrow.zoneFraction, 1);
assert.equal(narrow.designs[0].checks.find(c => c.label === 'Road width + 12 m frontage').status, 'fail');
assert.equal(run('sliver').envelope.length, 0);
assert.ok(run('l-shape').envelopeAreaM2 > 0);
assert.ok(run('corner').issues.some(issue => issue.includes('Corner')));
const straddle = run('zone-straddle');
assert.ok(straddle.zoneFraction > .4 && straddle.zoneFraction < .6);
assert.equal(straddle.designs[0].checks[0].status, 'review');
messages.length = 0;
globalThis.self.onmessage({ data: { revision: 2, input: {
  id: 'invalid', coordinates: [[100.544, 13.778], [100.545, 13.779], [100.544, 13.779], [100.545, 13.778]],
  roadEdges: [], roadWidthM: 0, largeUnitCount: null, sourceNote: '', zonePolygons: [zone.geometry.coordinates],
} } });
assert.match(messages[0].error, /edges cross|corners/);
console.log('Geometry fixtures passed: real, parking, corner, narrow, L-shape, sliver, zone crossing, invalid plot.');
