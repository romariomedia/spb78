import type {PersonalRun,RunPoint} from './runTracking';
export type RunCursor={endedAt:number;id:string};
export type ServerRun={id:string;startedAt:number;endedAt:number;meters:number;durationMs:number;elapsedMs:number;breaks:number;pointCount:number;early:boolean;validation:'gps_plausibility';rankingEligible:false;points?:RunPoint[]};
export type RunPage={runs:ServerRun[];deletedIds:string[];nextCursor:RunCursor|null};
export function mergeRunHistory(local:PersonalRun[],remote:ServerRun[],deleted:Iterable<string>,pendingDeletes:Iterable<string>):PersonalRun[]{
 const hidden=new Set([...deleted,...pendingDeletes]);const result=new Map(local.filter(r=>!hidden.has(r.id)).map(r=>[r.id,r]));
 for(const r of remote){if(hidden.has(r.id))continue;const cached=result.get(r.id);
  result.set(r.id,{id:r.id,endedAt:r.endedAt,durationMs:r.durationMs,meters:r.meters,early:r.early,points:r.points||cached?.points||[],routeId:cached?.routeId,serverSaved:true,syncState:'synced'});
 }
 return [...result.values()].sort((a,b)=>b.endedAt-a.endedAt);
}
