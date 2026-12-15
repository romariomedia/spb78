import {validBikePeak} from '../../shared/bike-peak.js';
import type {PersonalRun,RunPoint,GpsActivity} from './runTracking';
export type RunCursor={endedAt:number;id:string};
export type ServerRun={id:string;activity?:GpsActivity;maxSpeedKmh?:number|null;startedAt:number;endedAt:number;meters:number;durationMs:number;elapsedMs:number;breaks:number;pointCount:number;early:boolean;validation:'gps_plausibility'|'official_course_plausibility';rankingEligible:boolean;courseId?:string;courseRevision?:string;courseStatus?:string;courseElapsedMs?:number;points?:RunPoint[]};
export type RunPage={runs:ServerRun[];deletedIds:string[];nextCursor:RunCursor|null};
export function mergeRunHistory(local:PersonalRun[],remote:ServerRun[],deleted:Iterable<string>,pendingDeletes:Iterable<string>):PersonalRun[]{
 const hidden=new Set([...deleted,...pendingDeletes]);const result=new Map(local.filter(r=>!hidden.has(r.id)).map(r=>[r.id,r]));
 for(const r of remote){if(hidden.has(r.id))continue;const cached=result.get(r.id);
  result.set(r.id,{id:r.id,activity:r.activity==='bike'?'bike':'run',energyWeightKg:cached?.energyWeightKg,...(r.activity==='bike'?{maxSpeedKmh:validBikePeak(r.maxSpeedKmh)?r.maxSpeedKmh:null}:{}),endedAt:r.endedAt,durationMs:r.durationMs,meters:r.meters,early:r.early,points:r.points||cached?.points||[],routeId:cached?.routeId,courseId:r.courseId,courseRevision:r.courseRevision,courseStatus:r.courseStatus,courseElapsedMs:r.courseElapsedMs,rankingEligible:r.rankingEligible,serverSaved:true,syncState:'synced'});
 }
 return [...result.values()].sort((a,b)=>b.endedAt-a.endedAt);
}
