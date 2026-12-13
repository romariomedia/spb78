import {MAX_RUN_POINTS,MAX_RUN_MS,MAX_RUN_ACCURACY,MAX_RUN_GAP_MS,gpsSpeedLimit,isGpsActivity} from '../shared/run-limits.js';
export {MAX_RUN_POINTS};
export function distanceMeters(a,b){
 const rad=Math.PI/180;
 const h=Math.sin((b.lat-a.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lng-a.lng)*rad/2)**2;
 return 6371000*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
export function cleanRunPoints(points,now=Date.now()){
 if(!Array.isArray(points)||points.length<2||points.length>MAX_RUN_POINTS)return null;
 const result=[];
 for(const p of points){
  if(!p||![p.lat,p.lng,p.accuracy,p.at].every(Number.isFinite)||Math.abs(p.lat)>90||Math.abs(p.lng)>180||p.accuracy<0||p.accuracy>MAX_RUN_ACCURACY||!Number.isSafeInteger(p.at)||p.at<=0||p.at>now+30000||!Number.isSafeInteger(p.segment)||p.segment<0||p.segment>MAX_RUN_POINTS)return null;
  // Strip unknown fields; retain only data needed to reproduce the trace.
  result.push({lat:p.lat,lng:p.lng,accuracy:p.accuracy,at:p.at,segment:p.segment});
 }
 return result;
}
// Untrusted GPS: plausibility only, never proof of physical presence or eligibility for rewards.
export function validateRunTrace(points,now=Date.now(),activity='run'){
 if(!isGpsActivity(activity))return {ok:false,reason:'activity'};
 if(!Array.isArray(points)||points.length<2||points.length>MAX_RUN_POINTS)return {ok:false,reason:'point_count'};
 const clean=cleanRunPoints(points,now);
 if(!clean)return {ok:false,reason:'invalid_point'};
 const elapsedMs=clean.at(-1).at-clean[0].at;
 if(elapsedMs<0||elapsedMs>MAX_RUN_MS)return {ok:false,reason:'duration_or_distance'};
 let meters=0,activeMs=0,breaks=0,anchor=clean[0];
 for(let i=1;i<clean.length;i++){
  const p=clean[i],prev=clean[i-1],dt=p.at-prev.at;
  if(dt<=0||p.segment<prev.segment)return {ok:false,reason:'point_order'};
  if(p.segment!==prev.segment||dt>MAX_RUN_GAP_MS){breaks++;anchor=p;continue;}
  const d=distanceMeters(prev,p);
  if(d/(dt/1000)>gpsSpeedLimit(activity))return {ok:false,reason:'speed'};
  activeMs+=dt;
  // Do not accumulate a cloud of stationary fixes. A displacement must
  // exceed both reported uncertainty radii (and at least 4 m) from the
  // last credited anchor. Small consistent motion can eventually qualify.
  const fromAnchor=distanceMeters(anchor,p);
  const uncertainty=Math.max(4,anchor.accuracy+p.accuracy);
  if(fromAnchor<=uncertainty)continue;
  // Anchor interval is contiguous; a gap/segment always resets it.
  meters+=fromAnchor;anchor=p;
 }
 if(meters<4||activeMs<=0)return {ok:false,reason:'duration_or_distance'};
 return {ok:true,meters,activeMs,elapsedMs,breaks};
}
