import {MAX_BIKE_SPEED} from './run-limits.js';
export function validBikePeak(v){return typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=MAX_BIKE_SPEED*3.6;}
function edge(a,b){
 if(!a||!b||a.segment!==b.segment||![a.lat,a.lng,a.at,a.accuracy,b.lat,b.lng,b.at,b.accuracy].every(Number.isFinite)||[a,b].some(p=>Math.abs(p.lat)>90||Math.abs(p.lng)>180||p.accuracy<0||p.accuracy>25))return null;
 const dt=(b.at-a.at)/1000;if(dt<.5||dt>8)return null;
 const rad=Math.PI/180,h=Math.sin((b.lat-a.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lng-a.lng)*rad/2)**2;
 const d=6371000*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
 if(d/dt>MAX_BIKE_SPEED||d<=Math.max(3,(a.accuracy+b.accuracy)/2))return null;
 return {speed:d/dt,dt};
}
/** Highest speed supported by two consecutive moving intervals, not a single GPS spike.
 * Conservative estimate; shared by local result and server. No awards or public ranking. */
export function bikePeakKmh(points){
 let peak=null,previous=null;
 for(let i=1;i<points.length;i++){
  const current=edge(points[i-1],points[i]);
  if(current&&previous&&current.dt+previous.dt>=2){
   const value=Math.min(current.speed,previous.speed)*3.6;
   peak=peak===null?value:Math.max(peak,value);
  }
  previous=current;
 }
 return peak===null?null:Math.min(Math.floor(MAX_BIKE_SPEED*36)/10,Math.round(peak*10)/10);
}
