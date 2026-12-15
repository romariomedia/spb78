export type RunPoint = { lat: number; lng: number; accuracy: number; at: number; segment?: number };
export type PersonalRun = { activity?:GpsActivity; maxSpeedKmh?:number|null; energyWeightKg?:number; id: string; endedAt: number; durationMs: number; meters: number; points: RunPoint[]; routeId?: string; early: boolean; serverSaved?: boolean; syncState?: 'pending'|'synced'|'local-only'; courseId?:string; courseRevision?:string; courseStatus?:string; rankingConsent?:string; rankingEligible?:boolean; courseElapsedMs?:number };
const STORAGE_PREFIX = 'sb78_personal_runs_v1:';
import {MAX_RUN_POINTS,MAX_RUN_MS,MAX_RUN_ACCURACY,MAX_RUN_GAP_MS,isGpsActivity,gpsSpeedLimit,type GpsActivity} from '../../shared/run-limits.js';
export {MAX_RUN_POINTS};
export type {GpsActivity};
export function gpsActivityOf(run:{activity?:GpsActivity}):GpsActivity{return run.activity==='bike'?'bike':'run';}
const MAX_RUNS_PER_ACTIVITY = 30;
export const MAX_LOCAL_GPS_HISTORY=MAX_RUNS_PER_ACTIVITY*2;
export function limitPersonalHistory(runs:PersonalRun[]):PersonalRun[]{
 const counts={run:0,bike:0};return [...new Map(runs.map(r=>[r.id,r])).values()].sort((a,b)=>b.endedAt-a.endedAt).filter(r=>counts[gpsActivityOf(r)]++<MAX_RUNS_PER_ACTIVITY);
}
const MAX_SAVED_POINTS = 800;

function validPoint(p: unknown): p is RunPoint {
  const v=p as RunPoint; return Boolean(v&&[v.lat,v.lng,v.accuracy,v.at].every(Number.isFinite)&&Math.abs(v.lat)<=90&&Math.abs(v.lng)<=180&&v.accuracy>=0&&v.accuracy<=35&&(v.segment===undefined||(Number.isInteger(v.segment)&&v.segment>=0)));
}
function savedPoints(points: RunPoint[]): RunPoint[] {
  if(points.length<=MAX_SAVED_POINTS)return points;
  return Array.from({length:MAX_SAVED_POINTS},(_,i)=>points[Math.round(i*(points.length-1)/(MAX_SAVED_POINTS-1))]!);
}

export function distanceMeters(a: Pick<RunPoint,'lat'|'lng'>, b: Pick<RunPoint,'lat'|'lng'>): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat-a.lat)*rad, dLng = (b.lng-a.lng)*rad;
  const h = Math.sin(dLat/2)**2 + Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dLng/2)**2;
  return 6371000*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
export function acceptRunPoint(points: readonly RunPoint[], point: RunPoint, segment: number,activity:GpsActivity='run'): { point: RunPoint; meters: number } | null {
  if (![point.lat,point.lng,point.accuracy,point.at].every(Number.isFinite) || Math.abs(point.lat)>90 || Math.abs(point.lng)>180 || point.accuracy<0 || point.accuracy>MAX_RUN_ACCURACY || points.length>=MAX_RUN_POINTS) return null;
  const last = points[points.length-1];
  if(points[0]&&point.at-points[0].at>MAX_RUN_MS)return null;
  if (last && point.at<=last.at) return null;
  if (!last || last.segment!==segment) return {point:{...point,segment},meters:0};
  const meters = distanceMeters(last,point), seconds=(point.at-last.at)/1000;
  // Ignore stationary GPS noise and impossible jumps. A long gap is a new segment, not distance.
  if (seconds>MAX_RUN_GAP_MS/1000) return {point:{...point,segment:segment+1},meters:0};
  if (meters<Math.max(4,(last.accuracy+point.accuracy)/3) || meters/seconds>gpsSpeedLimit(activity)) return null;
  return {point:{...point,segment},meters};
}
export function readPersonalRuns(userId: string): PersonalRun[] {
  if (!userId) return [];
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_PREFIX+userId) || '[]');
    if (!Array.isArray(raw)) return [];
    return limitPersonalHistory(raw.filter((r): r is PersonalRun => Boolean(r && (r.activity===undefined||isGpsActivity(r.activity)) && typeof r.id==='string' && Number.isFinite(r.endedAt) && Number.isFinite(r.durationMs) && r.durationMs>=0 && Number.isFinite(r.meters) && r.meters>=0 && Array.isArray(r.points)&&r.points.length<=MAX_RUN_POINTS&&r.points.every(validPoint))));
  } catch { return []; }
}
export function replacePersonalRuns(userId:string,runs:PersonalRun[]):boolean {
 if(!userId)return false;
 try{const unique=limitPersonalHistory(runs);
 localStorage.setItem(STORAGE_PREFIX+userId,JSON.stringify(unique.map(r=>({...r,points:savedPoints(r.points)}))));return true;}catch{return false;}
}
export function savePersonalRun(userId:string,run:PersonalRun):boolean {
 return replacePersonalRuns(userId,[...readPersonalRuns(userId).filter(r=>r.id!==run.id),run]);
}
export function getRunSummary(userId: string, since: number,activity:GpsActivity='run') {
  const runs=readPersonalRuns(userId).filter(r=>gpsActivityOf(r)===activity&&r.endedAt>=since&&r.endedAt<=Date.now());
  return {km:runs.reduce((sum,r)=>sum+r.meters,0)/1000,count:runs.length};
}
export function formatRunTime(ms: number): string {
  const total=Math.max(0,Math.floor(ms/1000));
  return [Math.floor(total/3600),Math.floor(total/60)%60,total%60].map(x=>String(x).padStart(2,'0')).join(':');
}

/** Local route completion is only a personal indication; never grants server rewards or ranking. */
export function completedPersonalRoute(target: PersonalRun, points: RunPoint[], meters: number): boolean {
  if(target.meters<100||meters<target.meters*.9||target.points.length<2||points.length<2)return false;
  const route=target.points;const checkpointCount=Math.min(24,route.length);
  const checkpoints=Array.from({length:checkpointCount},(_,i)=>route[Math.round(i*(route.length-1)/(checkpointCount-1))]!);
  if(distanceMeters(points[0]!,checkpoints[0]!)>50||distanceMeters(points[points.length-1]!,checkpoints[checkpointCount-1]!)>50)return false;
  let match=0;for(const p of points){if(match<checkpoints.length&&distanceMeters(p,checkpoints[match]!)<=50)match++;}
  return match===checkpoints.length;
}
export function deletePersonalRun(userId:string,id:string):boolean {
  if(!userId)return false;
  try{localStorage.setItem(STORAGE_PREFIX+userId,JSON.stringify(readPersonalRuns(userId).filter(r=>r.id!==id)));return true;}catch{return false;}
}

export type PendingRun = {run:PersonalRun; phase:'paused'|'result'; updatedAt:number};
const DRAFT_PREFIX='sb78_personal_run_draft_v1:';

/** In-progress GPS data stays device-local and account-scoped, just like saved runs. */
export function readPendingRun(userId:string):PendingRun|null {
 if(!userId)return null;
 try{
  const raw=JSON.parse(localStorage.getItem(DRAFT_PREFIX+userId)||'null') as PendingRun|null;
  const r=raw?.run;
  if(!raw||!r||(r.activity!==undefined&&!isGpsActivity(r.activity))||!['paused','result'].includes(raw.phase)||!Number.isFinite(raw.updatedAt)||typeof r.id!=='string'||!r.id||!Number.isFinite(r.endedAt)||!Number.isFinite(r.durationMs)||r.durationMs<0||!Number.isFinite(r.meters)||r.meters<0||!Array.isArray(r.points)||!r.points.length||r.points.length>MAX_RUN_POINTS||!r.points.every(validPoint))return null;
  if(readPersonalRuns(userId).some(saved=>saved.id===r.id))return null;
  return raw;
 }catch{return null;}
}
export function savePendingRun(userId:string,draft:PendingRun):boolean {
 if(!userId||!draft.run.points.length||draft.run.points.length>MAX_RUN_POINTS)return false;
 try{localStorage.setItem(DRAFT_PREFIX+userId,JSON.stringify(draft));return true;}catch{return false;}
}
export function clearPendingRun(userId:string):boolean {
 if(!userId)return false;
 try{localStorage.removeItem(DRAFT_PREFIX+userId);return true;}catch{return false;}
}
export function formatRunPace(durationMs:number,meters:number):string|null {
 if(!Number.isFinite(durationMs)||!Number.isFinite(meters)||durationMs<=0||meters<100)return null;
 const total=Math.round(durationMs/meters); // milliseconds/metre equals seconds/kilometre
 return `${Math.floor(total/60)}:${String(total%60).padStart(2,'0')}`;
}
