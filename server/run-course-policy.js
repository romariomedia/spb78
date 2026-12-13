import {distanceMeters,validateRunTrace} from './run-policy.js';
import {findRunCourse} from '../shared/run-courses.js';
const MAX_GEOMETRY_POINTS=5000,MAX_EDGE_METERS=35,MAX_COURSE_METERS=50000;
const MAX_POINT_ACCURACY=15,START_FINISH_RADIUS=20,MAX_CORRIDOR=25,MAX_SAMPLE_GAP_MS=15000;
const BACKTRACK=20,MAX_PROGRESS_LEAP=45,MAX_PAUSE_MOVE=12;
const validId=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9_-]{0,79}$/.test(s);
const validCoord=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;
const failure=reason=>({ok:false,reason});

/** A course cannot enter ranking by name, a client GPX or a loosely estimated length. */
export function compileVerifiedCourse(course){
 if(!course||course.status!=='verified'||!validId(course.id)||!validId(course.revision)||!Number.isFinite(course.meters)||course.meters<100||course.meters>MAX_COURSE_METERS)return null;
 const m=course.measurement;
 if(m?.method!=='field_survey'||m.pedestrianAccessConfirmed!==true||typeof m.evidence!=='string'||m.evidence.trim().length<12||typeof m.measuredAt!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(m.measuredAt)||!Number.isFinite(Date.parse(m.measuredAt)))return null;
 if(!Array.isArray(course.images)||course.images.length!==3||course.images.some(img=>!img||typeof img.src!=='string'||!img.src.startsWith('/elite/')||typeof img.alt!=='string'||!img.alt.trim()||!['photo','illustration'].includes(img.kind)))return null;
 const points=course.geometry;
 if(!Array.isArray(points)||points.length<4||points.length>MAX_GEOMETRY_POINTS||!points.every(validCoord))return null;
 const origin=points[0],cos=Math.cos(origin.lat*Math.PI/180),rad=Math.PI/180*6371000;
 if(cos<0.1)return null;
 const project=p=>({x:(p.lng-origin.lng)*rad*cos,y:(p.lat-origin.lat)*rad});
 let length=0;const segments=[];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],meters=distanceMeters(a,b);if(meters<0.5||meters>MAX_EDGE_METERS)return null;
  const start=project(a),finish=project(b);segments.push({start,finish,meters,offset:length});length+=meters;
 }
 if(Math.abs(length-course.meters)>Math.max(10,course.meters*.025))return null;
 return {course,points,segments,length,project};
}
function nearestMatch(compiled,point,min,max,reference){
 const p=compiled.project(point);let match=null;
 // A spatial crossing or the other end of a loop cannot jump the route index.
 const segments=compiled.segments;
 let low=0,high=segments.length;
 while(low<high){const mid=(low+high)>>1,s=segments[mid];if(s.offset+s.meters<min)low=mid+1;else high=mid;}
 for(let i=low;i<segments.length;i++){
  const s=segments[i];if(s.offset>max)break;
  const dx=s.finish.x-s.start.x,dy=s.finish.y-s.start.y,den=dx*dx+dy*dy;
  const lo=Math.max(0,(min-s.offset)/s.meters),hi=Math.min(1,(max-s.offset)/s.meters);
  const t=Math.min(hi,Math.max(lo,((p.x-s.start.x)*dx+(p.y-s.start.y)*dy)/den));
  const distance=Math.hypot(p.x-s.start.x-t*dx,p.y-s.start.y-t*dy),progress=s.offset+t*s.meters;
  // For exact/near crossings prefer the already expected branch of the route.
  const score=distance+Math.abs(progress-reference)*.05;
  if(!match||score<match.score)match={distance,progress,score};
 }
 return match;
}
/** Conservative course plausibility. This is NOT device attestation or proof of physical presence. */
export function validateOfficialRun(course,points,early=false,now=Date.now()){
 const c=compileVerifiedCourse(course);if(!c)return failure('course_unavailable');
 if(early)return failure('early');
 const raw=validateRunTrace(points,now);if(!raw.ok)return failure(raw.reason);
 if(points.some(p=>p.accuracy>MAX_POINT_ACCURACY))return failure('accuracy');
 if(distanceMeters(points[0],c.points[0])>START_FINISH_RADIUS)return failure('start');
 if(distanceMeters(points.at(-1),c.points.at(-1))>START_FINISH_RADIUS)return failure('finish');
 let highWater=0,previousProgress=0,observed=0;
 for(let i=0;i<points.length;i++){
  const point=points[i],prev=points[i-1],dt=prev?point.at-prev.at:0,move=prev?distanceMeters(prev,point):0;
  const pause=prev&&(point.segment!==prev.segment||dt>MAX_SAMPLE_GAP_MS);
  // A GPS gap/pause may count in overall time, but must never bridge course distance.
  if(pause&&move>MAX_PAUSE_MOVE)return failure('gap');
  if(prev&&!pause)observed+=move;
  const advance=i===0?START_FINISH_RADIUS:pause?MAX_PAUSE_MOVE:Math.min(MAX_PROGRESS_LEAP,move+12);
  const min=Math.max(0,highWater-BACKTRACK),max=Math.min(c.length,highWater+advance);
  const match=nearestMatch(c,point,min,max,previousProgress);
  if(!match||match.distance>Math.min(MAX_CORRIDOR,10+point.accuracy))return failure('off_course');
  if(pause&&match.progress>highWater+5)return failure('gap');
  // Prevent a runner from creeping along the plausible corridor without actual motion.
  if(match.progress>observed+Math.max(20,c.length*.02))return failure('shortcut');
  highWater=Math.max(highWater,match.progress);previousProgress=match.progress;
 }
 if(highWater<c.length-START_FINISH_RADIUS||previousProgress<c.length-START_FINISH_RADIUS||observed<c.length*.95)return failure('incomplete');
 return {ok:true,elapsedMs:raw.elapsedMs,meters:c.course.meters,courseId:c.course.id,revision:c.course.revision,validation:'official_course_plausibility'};
}
export function checkRequestedCourse(courseId,revision,points,early,now,lookup=findRunCourse){
 if(!validId(courseId)||!validId(revision))return failure('course_unavailable');
 const course=lookup(courseId);if(course?.revision!==revision)return failure('course_unavailable');
 return validateOfficialRun(course,points,early,now);
}
