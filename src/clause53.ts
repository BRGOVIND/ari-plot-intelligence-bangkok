import {ringArea, type Ring, type XY} from './geo';

export type RoadsideLine = {applies: boolean; frontageM: number; requiredM: number; perimeterM: number; roadEdge: number | null};
const dot = (a: XY, b: XY) => a[0] * b[0] + a[1] * b[1];
const sub = (a: XY, b: XY): XY => [a[0] - b[0], a[1] - b[1]];
const cross = (a: XY, b: XY) => a[0] * b[1] - a[1] * b[0];

function properCrossing(a: XY, b: XY, c: XY, d: XY): boolean {
  const r=sub(b,a),s=sub(d,c),denom=cross(r,s);
  if (Math.abs(denom)<1e-9) return false;
  const t=cross(sub(c,a),s)/denom,u=cross(sub(c,a),r)/denom;
  return t>1e-7&&t<1-1e-7&&u>1e-7&&u<1-1e-7;
}

function facingIntervals(a: XY,b: XY,roadA: XY,roadB: XY,outward: XY,ring: Ring,edgeIndex: number): [number,number][] {
  const side=sub(b,a),road=sub(roadB,roadA),road2=dot(road,road);
  if(road2<1e-9)return [];
  const u0=dot(sub(a,roadA),road)/road2,du=dot(side,road)/road2;
  const cuts=[0,1];
  for(const boundary of [0,1])if(Math.abs(du)>1e-12){const t=(boundary-u0)/du;if(t>0&&t<1)cuts.push(t);}
  cuts.sort((x,y)=>x-y);
  const valid: [number,number][]=[];
  for(let k=0;k<cuts.length-1;k++){
    const lo=cuts[k],hi=cuts[k+1],mid=(lo+hi)/2,u=u0+du*mid;
    const nearest=(t:number):XY=>{
      const fraction=u<=0?0:u>=1?1:u0+du*t;
      return [roadA[0]+fraction*road[0],roadA[1]+fraction*road[1]];
    };
    const d0=sub(nearest(0),a),d1=sub(nearest(1),b),velocity=sub(d1,d0);
    const points=[lo,hi],A=dot(velocity,velocity),B=2*dot(d0,velocity),C=dot(d0,d0)-400;
    if(A>1e-12){const discriminant=B*B-4*A*C;if(discriminant>=0){const root=Math.sqrt(discriminant);points.push((-B-root)/(2*A),(-B+root)/(2*A));}}
    else if(Math.abs(B)>1e-12)points.push(-C/B);
    const normalSlope=dot(velocity,outward);
    if(Math.abs(normalSlope)>1e-12)points.push(-dot(d0,outward)/normalSlope);
    const sorted=[...new Set(points.filter(t=>t>=lo&&t<=hi))].sort((x,y)=>x-y);
    for(let j=0;j<sorted.length-1;j++){
      const from=sorted[j],to=sorted[j+1],t=(from+to)/2;
      const delta:[number,number]=[d0[0]+velocity[0]*t,d0[1]+velocity[1]*t];
      if(dot(delta,delta)>400+1e-7||dot(delta,outward)<=1e-9)continue;
      const p:[number,number]=[a[0]+side[0]*t,a[1]+side[1]*t],q=nearest(t);
      if(ring.some((c,i)=>i<ring.length-1&&i!==edgeIndex&&properCrossing(p,q,c,ring[i+1])))continue;
      valid.push([from,to]);
    }
  }
  return valid;
}

// Proxy for BMA 2544 clause 53: one continuous exterior building line faces one selected road edge.
// Road edge is the mapped plot boundary, not a surveyed public right-of-way.
export function testRoadsideLine(footprint: Ring,plot: Ring,roadEdges: number[]): RoadsideLine {
  const n=footprint.length-1,sign=Math.sign(ringArea(footprint)),segments=[] as number[];
  let perimeterM=0;
  for(let i=0;i<n;i++){const length=Math.hypot(...sub(footprint[i+1],footprint[i]));segments.push(length);perimeterM+=length;}
  let best=0,bestEdge:number|null=null;
  for(const roadEdge of roadEdges){
    const roadA=plot[roadEdge],roadB=plot[roadEdge+1];
    if(!roadA||!roadB)continue;
    const intervals: [number,number][]=[];
    let offset=0;
    for(let i=0;i<n;i++){
      const a=footprint[i],b=footprint[i+1],length=segments[i];
      if(length<1e-8){offset+=length;continue;}
      const outward:XY=sign>0?[(b[1]-a[1])/length,-(b[0]-a[0])/length]:[-(b[1]-a[1])/length,(b[0]-a[0])/length];
      for(const [from,to] of facingIntervals(a,b,roadA,roadB,outward,footprint,i))intervals.push([offset+from*length,offset+to*length]);
      offset+=length;
    }
    intervals.sort((a,b)=>a[0]-b[0]);
    const merged: [number,number][]=[];
    for(const interval of intervals){const last=merged.at(-1);if(last&&interval[0]-last[1]<1e-5)last[1]=Math.max(last[1],interval[1]);else merged.push([...interval]);}
    let longest=Math.max(0,...merged.map(([a,b])=>b-a));
    if(merged.length>1&&merged[0][0]<1e-5&&perimeterM-merged.at(-1)![1]<1e-5)
      longest=Math.max(longest,merged[0][1]+perimeterM-merged.at(-1)![0]);
    if(longest>best){best=longest;bestEdge=roadEdge;}
  }
  return {applies:best>perimeterM/8,frontageM:best,requiredM:perimeterM/8,perimeterM,roadEdge:bestEdge};
}
