export type RunPoint = { lat: number; lng: number; accuracy: number; at: number; segment?: number };
export type PersonalRun = { id: string; endedAt: number; durationMs: number; meters: number; points: RunPoint[]; routeId?: string; early: boolean };
const STORAGE_PREFIX = 'sb78_personal_runs_v1:';
const MAX_POINTS = 12000;
const MAX_RUNS = 30;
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
export function acceptRunPoint(points: readonly RunPoint[], point: RunPoint, segment: number): { point: RunPoint; meters: number } | null {
  if (![point.lat,point.lng,point.accuracy,point.at].every(Number.isFinite) || Math.abs(point.lat)>90 || Math.abs(point.lng)>180 || point.accuracy<0 || point.accuracy>35 || points.length>=MAX_POINTS) return null;
  const last = points[points.length-1];
  if (last && point.at<=last.at) return null;
  if (!last || last.segment!==segment) return {point:{...point,segment},meters:0};
  const meters = distanceMeters(last,point), seconds=(point.at-last.at)/1000;
  // Ignore stationary GPS noise and impossible jumps. A long gap is a new segment, not distance.
  if (seconds>60) return {point:{...point,segment:segment+1},meters:0};
  if (meters<Math.max(4,(last.accuracy+point.accuracy)/3) || meters/seconds>10) return null;
  return {point:{...point,segment},meters};
}
export function readPersonalRuns(userId: string): PersonalRun[] {
  if (!userId) return [];
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_PREFIX+userId) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((r): r is PersonalRun => Boolean(r && typeof r.id==='string' && Number.isFinite(r.endedAt) && Number.isFinite(r.durationMs) && r.durationMs>=0 && Number.isFinite(r.meters) && r.meters>=0 && Array.isArray(r.points)&&r.points.length<=MAX_POINTS&&r.points.every(validPoint)));
  } catch { return []; }
}
export function savePersonalRun(userId: string, run: PersonalRun): boolean {
  if (!userId) return false;
  try { localStorage.setItem(STORAGE_PREFIX+userId,JSON.stringify([{...run,points:savedPoints(run.points)},...readPersonalRuns(userId).filter(r=>r.id!==run.id)].slice(0,MAX_RUNS))); return true; }
  catch { return false; }
}
export function getRunSummary(userId: string, since: number) {
  const runs=readPersonalRuns(userId).filter(r=>r.endedAt>=since&&r.endedAt<=Date.now());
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
