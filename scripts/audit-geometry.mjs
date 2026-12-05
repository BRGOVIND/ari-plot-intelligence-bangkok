import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import proj4 from 'proj4';
proj4.defs('EPSG:32647','+proj=utm +zone=47 +datum=WGS84 +units=m +no_defs');
const {outputFiles}=await build({entryPoints:['src/geometry.worker.ts'],bundle:true,platform:'node',format:'esm',write:false,logLevel:'silent'});
let reply;
globalThis.self={postMessage:x=>reply=x};
await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const plots=JSON.parse(await readFile('public/data/plots.geojson','utf8')).features;
const zone=JSON.parse(await readFile('public/data/zones.geojson','utf8')).features.find(f=>f.properties.OBJECTID===330);
const zonePolygons=[zone.geometry.coordinates];
const center=proj4('EPSG:4326','EPSG:32647',[100.5446,13.778]);
const ll=p=>proj4('EPSG:32647','EPSG:4326',[center[0]+p[0],center[1]+p[1]]);
function input(id){const f=plots.find(x=>x.properties.id===id);return {id,coordinates:f.geometry.coordinates[0].slice(0,-1),roadEdges:f.properties.road_edges,roadWidthM:f.properties.assumed_road_width_m,largeUnitCount:null,sourceNote:'',zonePolygons};}
function run(name,x){reply=undefined;self.onmessage({data:{revision:1,input:x}});const r=reply.result;const out={name,error:reply.error,plotArea:r&&Math.round(r.areaM2),zone:r&&+r.zoneFraction.toFixed(3),envelope:r&&Math.round(r.envelopeAreaM2),designs:r?.designs.length,blocker:r?.blocker,omitted:r?.omitted,issues:r?.issues.map(v=>v.slice(0,90))};
 if(r)out.areas=r.designs.map(d=>{const area=multi(d.footprint)*d.floorCount+multi(d.podium)*d.basementCount;const far=area/r.areaM2;const open=100*Math.max(0,r.areaM2-multi(d.podium))/r.areaM2;const osr=100*Math.max(0,r.areaM2-multi(d.podium)-.05*r.areaM2)/area;return {variant:d.variant,verdict:d.verdict,classification:d.classification,roadside:d.roadside,name:d.name,floors:d.floorCount,heightM:d.heightM,basements:d.basementCount,footprintM2:+multi(d.footprint).toFixed(1),podiumM2:+multi(d.podium).toFixed(1),reportedGfaM2:+d.floorAreaM2.toFixed(1),gfaDeltaM2:+(area-d.floorAreaM2).toFixed(3),far:+d.far.toFixed(3),farDelta:+(far-d.far).toFixed(6),osrPct:+d.osrPercent.toFixed(2),osrDeltaPct:+(osr-d.osrPercent).toFixed(6),openPct:+d.openGroundPercent.toFixed(2),openDeltaPct:+(open-d.openGroundPercent).toFixed(6),fails:d.checks.filter(c=>c.status==='fail').map(c=>c.label)}});
 console.log(JSON.stringify(out));return r;}
function area(r){let s=0;for(let i=0;i<r.length-1;i++)s+=r[i][0]*r[i+1][1]-r[i+1][0]*r[i][1];return Math.abs(s/2)}
function multi(m){return m.reduce((sum,p)=>sum+area(p[0])-p.slice(1).reduce((h,r)=>h+area(r),0),0)}
function shape(name,pts,width=12,edges=[0]){return run(name,{id:name,coordinates:pts.map(ll),roadEdges:edges,roadWidthM:width,largeUnitCount:null,sourceNote:'',zonePolygons})}
for(const id of ['noble-around-ari','corner','narrow-soi','l-shape','sliver','zone-straddle'])run(id,input(id));
const rect=[[0,0],[80,0],[80,60],[0,60]];
shape('bow-tie',[[0,0],[80,60],[0,60],[80,0]]);
shape('triangle',[[0,0],[90,0],[45,85]]);
shape('U',[[0,0],[100,0],[100,90],[70,90],[70,30],[30,30],[30,90],[0,90]]);
const circle=Array.from({length:48},(_,i)=>[55*Math.cos(i*2*Math.PI/48),55*Math.sin(i*2*Math.PI/48)]);
shape('48 vertices',circle);shape('clockwise',rect);shape('counterclockwise',[...rect].reverse());
shape('near-duplicate vertex',[[0,0],[.1,0],[80,0],[80,60],[0,60]]);
shape('101 vertices',Array.from({length:101},(_,i)=>[55*Math.cos(i*2*Math.PI/101),55*Math.sin(i*2*Math.PI/101)]));
shape('small low-rise legal regime',[[0,0],[35,0],[35,30],[0,30]],4.5);
shape('tiny 64 m2',[[0,0],[8,0],[8,8],[0,8]]);
shape('huge 40000 m2',[[0,0],[200,0],[200,200],[0,200]]);
shape('outside zone',[[3000,3000],[3100,3000],[3100,3100],[3000,3100]]);
shape('no road',rect,12,[]);shape('width 0',rect,0);shape('width 80',rect,80);shape('width negative',rect,-1);shape('width NaN',rect,NaN);
shape('4 m soi',rect,4);
shape('width 100 capped',rect,100);
shape('duplicate dragged vertex',[[0,0],[80,0],[80,0],[0,60]]);
for(const units of [79,80,81]){const x=input('noble-around-ari');x.largeUnitCount=units;run('large unit count '+units,x)}
