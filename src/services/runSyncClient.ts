import {RUN_SYNC_CONSENT_VERSION} from '../../shared/run-limits.js';
import {readPersonalRuns,replacePersonalRuns,deletePersonalRun,savePersonalRun,gpsActivityOf,limitPersonalHistory,MAX_LOCAL_GPS_HISTORY} from '../lib/runTracking';
import {mergeRunHistory,type RunPage,type RunCursor,type ServerRun} from '../lib/runHistory';
import {readRunOperations,completeRunOperation,runSyncEnabled} from '../lib/runSyncQueue';
export type CourseRanking={available:boolean;entries:{rank:number;alias:string;elapsedMs:number;isMine:boolean}[]};
export type SyncResult={pending:number;error?:string;nextCursor:RunCursor|null;changed:boolean};

export class RunApiError extends Error {constructor(message:string,readonly status:number,readonly code:unknown){super(message);}}
export type RunSyncTransport={checkUser:(uid:string)=>void|Promise<void>;request:<T>(uid:string,body:Record<string,unknown>)=>Promise<T>};
export function createRunSyncClient({checkUser,request,storageKey=(uid:string)=>uid,online=()=>navigator.onLine}:RunSyncTransport&{storageKey?:(uid:string)=>string;online?:()=>boolean}){
async function loadRunPage(uid:string,cursor?:RunCursor|null):Promise<RunPage>{const knownIds=readPersonalRuns(storageKey(uid)).filter(r=>r.serverSaved||r.syncState==='pending').slice(0,MAX_LOCAL_GPS_HISTORY).map(r=>r.id);return request(uid,{action:'list',knownIds,...(cursor?{cursor}:{})});}
async function loadCourseRanking(uid:string,courseId:string,courseRevision:string):Promise<CourseRanking>{return request(uid,{action:'leaderboard',courseId,courseRevision});}
async function loadRunTrack(uid:string,id:string){return (await request<{run:ServerRun}>(uid,{action:'get',id})).run;}
const inFlight=new Map<string,Promise<SyncResult>>();
function syncPersonalRuns(uid:string):Promise<SyncResult>{
 const old=inFlight.get(uid);if(old)return old;
 const promise=sync(uid).finally(()=>inFlight.delete(uid));inFlight.set(uid,promise);return promise;
}
async function sync(uid:string):Promise<SyncResult>{
 let changed=false,nextCursor:RunCursor|null=null,error:string|undefined,pending=0;
 try{
  const rows=await readRunOperations(storageKey(uid));pending=rows.length;
  if(!runSyncEnabled(storageKey(uid))&&!rows.some(r=>r.kind==='delete'))return {changed,nextCursor,pending};
  await checkUser(uid);if(!online())return {changed,nextCursor,pending,error:'Нет сети. Изменения сохранены на устройстве.'};
  for(const op of rows.sort((a,b)=>Number(a.kind==='save')-Number(b.kind==='save')).slice(0,8)){
   await checkUser(uid);if(op.kind==='save'&&!runSyncEnabled(storageKey(uid)))continue;
   try{
    if(op.kind==='delete'){
     await request(uid,{action:'delete',id:op.id});await checkUser(uid);if(await completeRunOperation(op)){deletePersonalRun(storageKey(uid),op.id);changed=true;}
    }else{
     const {run}=await request<{run:ServerRun}>(uid,{action:'save',id:op.id,...(gpsActivityOf(op.run)==='bike'?{activity:'bike'}:{}),points:op.run.points,early:op.run.early,consentVersion:RUN_SYNC_CONSENT_VERSION,...(op.run.courseId&&op.run.courseRevision?{courseId:op.run.courseId,courseRevision:op.run.courseRevision,...(op.run.rankingConsent?{rankingConsent:op.run.rankingConsent}:{})}:{})});
     if(await completeRunOperation(op)){const current=readPersonalRuns(storageKey(uid));replacePersonalRuns(storageKey(uid),mergeRunHistory(current,[run],[],[]));changed=true;}
    }
   }catch(e){
    if(op.kind==='save'&&e instanceof RunApiError&&(e.status===422||e.code==='RUN_DELETED')){
     if(await completeRunOperation(op)){if(e.code==='RUN_DELETED')deletePersonalRun(storageKey(uid),op.id);else {const row=readPersonalRuns(storageKey(uid)).find(r=>r.id===op.id);if(row)savePersonalRun(storageKey(uid),{...row,syncState:'local-only'});}changed=true;}
     error=e.message;continue;
    }
    error=e instanceof Error?e.message:'Синхронизация недоступна.';break;
   }
  }
  if(runSyncEnabled(storageKey(uid))){
   const page=await loadRunPage(uid);await checkUser(uid);
   const operations=await readRunOperations(storageKey(uid));const current=readPersonalRuns(storageKey(uid));const merged=mergeRunHistory(current,page.runs,page.deletedIds,operations.filter(r=>r.kind==='delete').map(r=>r.id));
   if(JSON.stringify(current)!==JSON.stringify(limitPersonalHistory(merged))){if(!replacePersonalRuns(storageKey(uid),merged))throw new Error('Не удалось обновить историю на устройстве.');changed=true;}
   nextCursor=page.nextCursor;
  }
  pending=(await readRunOperations(storageKey(uid))).length;
 }catch(e){if(runSyncEnabled(storageKey(uid))||pending)error=e instanceof Error?e.message:'Синхронизация недоступна.';}
 return {changed,nextCursor,pending,error};
}

 return {loadRunPage,loadCourseRanking,loadRunTrack,syncPersonalRuns,storageKey};
}
