import {readFile} from 'node:fs/promises';
import proj4 from 'proj4';
import {build} from 'esbuild';
const built=await build({entryPoints:['src/clause53.ts'],bundle:true,platform:'node',format:'esm',write:false,logLevel:'silent'});
const {testRoadsideLine}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].contents).toString('base64'));
proj4.defs('EPSG:32647','+proj=utm +zone=47 +datum=WGS84 +units=m +no_defs');
const metric = p => proj4('EPSG:4326','EPSG:32647',p);
const source = async name => JSON.parse(await readFile(`public/data/${name}.geojson`,'utf8')).features;
const plot = (await source('plots')).find(f => f.properties.id === 'noble-around-ari');
const roadRing = plot.geometry.coordinates[0].map(metric);
const roads = plot.properties.road_edges.map(index => ({index,a:roadRing[index],b:roadRing[index+1]}));
const buildings = (await source('buildings')).filter(f => f.properties.height_source === 'onep-eia-height');
const length = (a,b) => Math.hypot(b[0]-a[0],b[1]-a[1]);
const area = ring => ring.slice(0,-1).reduce((sum,a,i) => sum+a[0]*ring[i+1][1]-ring[i+1][0]*a[1],0)/2;
const nearest = (p,a,b) => {const dx=b[0]-a[0],dy=b[1]-a[1];const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)));return [a[0]+t*dx,a[1]+t*dy];};
for(const building of buildings){
  const ring=building.geometry.coordinates[0].map(metric),sign=Math.sign(area(ring));
  const perimeter=ring.slice(0,-1).reduce((sum,a,i)=>sum+length(a,ring[i+1]),0);
  const edges=ring.slice(0,-1).map((a,i)=>{
    const b=ring[i+1],len=length(a,b),mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    const outward=sign>0?[(b[1]-a[1])/len,-(b[0]-a[0])/len]:[-(b[1]-a[1])/len,(b[0]-a[0])/len];
    const candidates=roads.map(road=>{
      const q=nearest(mid,road.a,road.b),vx=q[0]-mid[0],vy=q[1]-mid[1],distance=Math.hypot(vx,vy);
      const da=length(a,nearest(a,road.a,road.b)),db=length(b,nearest(b,road.a,road.b));
      return {road:road.index,distance:+distance.toFixed(2),endpointDistances:[+da.toFixed(2),+db.toFixed(2)],facing:+((vx*outward[0]+vy*outward[1])/distance).toFixed(2)};
    });
    let qualifyingM=0;
    for(let sample=0;sample<1000;sample++){
      const t=(sample+.5)/1000,p=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
      if(roads.some(road=>{const q=nearest(p,road.a,road.b),dx=q[0]-p[0],dy=q[1]-p[1];return Math.hypot(dx,dy)<=20 && dx*outward[0]+dy*outward[1]>0;}))qualifyingM+=len/1000;
    }
    return {edge:i,length:+len.toFixed(2),qualifyingM:+qualifyingM.toFixed(2),candidates};
  });
  const exact=testRoadsideLine(ring,roadRing,plot.properties.road_edges);
  console.log(JSON.stringify({name:building.properties.name,heightM:building.properties.height_m,perimeterM:+perimeter.toFixed(2),requiredMoreThanM:+(perimeter/8).toFixed(2),sampledM:+edges.reduce((sum,e)=>sum+e.qualifyingM,0).toFixed(2),exact,edges}));
}
