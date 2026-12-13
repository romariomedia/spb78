export const MAX_RUN_POINTS = 12000;
const MAX_RUN_MS = 24 * 60 * 60 * 1000;
export function distanceMeters(a,b){
 const rad=Math.PI/180;
 const h=Math.sin((b.lat-a.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lng-a.lng)*rad/2)**2;
 return 6371000*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
// Client coordinates are untrusted; this validates plausibility, not proof of physical presence.
export function validateRunTrace(points,now=Date.now()){
 if(!Array.isArray(points)||points.length<2||points.length>MAX_RUN_POINTS)return {ok:false,reason:'point_count'};
 let meters=0,activeMs=0,breaks=0;
 for(let i=0;i<points.length;i++){
  const p=points[i];
  if(!p||![p.lat,p.lng,p.accuracy,p.at].every(Number.isFinite)||Math.abs(p.lat)>90||Math.abs(p.lng)>180||p.accuracy<0||p.accuracy>35||!Number.isSafeInteger(p.at)||p.at<=0||p.at>now+30000||!Number.isSafeInteger(p.segment)||p.segment<0)return {ok:false,reason:'invalid_point'};
  if(!i)continue;
  const prev=points[i-1],dt=p.at-prev.at;
  if(dt<=0||p.segment<prev.segment)return {ok:false,reason:'point_order'};
  if(p.segment!==prev.segment||dt>60000){breaks++;continue;}
  const d=distanceMeters(prev,p);
  if(d/(dt/1000)>10)return {ok:false,reason:'speed'};
  meters+=d;activeMs+=dt;
 }
 const elapsedMs=points.at(-1).at-points[0].at;
 if(elapsedMs>MAX_RUN_MS||meters<4)return {ok:false,reason:'duration_or_distance'};
 return {ok:true,meters,activeMs,elapsedMs,breaks};
}
