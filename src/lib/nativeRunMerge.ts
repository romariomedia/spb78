import {acceptRunPoint,MAX_RUN_POINTS,type RunPoint,type GpsActivity} from './runTracking';
import {MAX_RUN_MS} from '../../shared/run-limits.js';

/** Replays only new native journal entries; never connects a pause or regresses a segment. */
export function mergeNativeRunPoints(points:RunPoint[],meters:number,elapsed:number,segment:number,snapshot:{points:RunPoint[];elapsedMs:number;segment:number},activity:GpsActivity='run'){
 let result=points,distance=meters,nextSegment=segment;
 for(const p of snapshot.points){
  const last=result[result.length-1];if(result.length>=MAX_RUN_POINTS||!p||!Number.isSafeInteger(p.at)||p.at<=0||!Number.isInteger(p.segment)||p.segment!<0||p.segment!>MAX_RUN_POINTS||(last&&p.at<=last.at))continue;
  // Native and JS filtering can disagree near a gap; never move a segment backwards.
  const candidate=Math.max(last?.segment||0,p.segment!);
  const accepted=acceptRunPoint(result,{lat:p.lat,lng:p.lng,accuracy:p.accuracy,at:p.at},candidate,activity);
  if(!accepted)continue;if(result===points)result=points.slice();result.push(accepted.point);distance+=accepted.meters;nextSegment=Math.max(nextSegment,accepted.point.segment||0);
 }
 const duration=Number.isFinite(snapshot.elapsedMs)?Math.min(MAX_RUN_MS,Math.max(elapsed,snapshot.elapsedMs)):elapsed;
 return {points:result,meters:distance,elapsedMs:duration,segment:Math.max(nextSegment,Number.isInteger(snapshot.segment)&&snapshot.segment>=0&&snapshot.segment<=MAX_RUN_POINTS?snapshot.segment:0)};
}
