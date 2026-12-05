import { readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const { outputFiles } = await build({ entryPoints: ['src/geometry.worker.ts'], bundle: true,
  platform: 'node', format: 'esm', write: false, logLevel: 'silent' });
let response;
globalThis.self = { postMessage: value => { response = value; } };
await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
const plots = JSON.parse(await readFile('public/data/plots.geojson', 'utf8')).features;
const zone = JSON.parse(await readFile('public/data/zones.geojson', 'utf8')).features.find(f => f.properties.OBJECTID === 330);
const run = (revision, input) => {
  response = undefined;
  self.onmessage({ data: { revision, input } });
  return response;
};
const saved = id => {
  const feature = plots.find(f => f.properties.id === id);
  return { id, coordinates: feature.geometry.coordinates[0].slice(0, -1),
    roadEdges: feature.properties.road_edges, roadWidthM: feature.properties.assumed_road_width_m,
    largeUnitCount: null, sourceNote: feature.properties.note, zonePolygons: [zone.geometry.coordinates] };
};
const examples = {
  normal: run(1, saved('noble-around-ari')),
  failing: run(2, saved('sliver')),
  invalid: run(3, { ...saved('noble-around-ari'), id: 'crossing',
    coordinates: [[100.544, 13.778], [100.545, 13.779], [100.544, 13.779], [100.545, 13.778]], roadEdges: [] }),
};
for (const [name, value] of Object.entries(examples))
  await writeFile(`contract-examples/${name}.json`, JSON.stringify(value, null, 2) + '\n');
console.log('Captured current worker replies: normal, no-fit, crossing error.');
