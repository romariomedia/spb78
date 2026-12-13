import {auth} from './firebaseAuth';
import {apiFetch,readApiJson} from './apiEndpoint';
import {RUN_SYNC_CONSENT_VERSION} from '../../shared/run-limits.js';
import {readPersonalRuns,replacePersonalRuns,deletePersonalRun,savePersonalRun,gpsActivityOf,limitPersonalHistory,MAX_LOCAL_GPS_HISTORY} from '../lib/runTracking';
import {mergeRunHistory,type RunPage,type RunCursor,type ServerRun} from '../lib/runHistory';
import {readRunOperations,completeRunOperation,runSyncEnabled} from '../lib/runSyncQueue';

class RunApiError extends Error {constructor(message:string,readonly status:number,readonly code:unknown){super(message);}}
function checkUser(uid:string){if(auth.currentUser?.uid!==uid)throw new Error('Аккаунт изменился.');}
async function request<T>(uid:string,body:Record<string,unknown>):Promise<T>{
 checkUser(uid);const token=await auth.currentUser!.getIdToken();checkUser(uid);
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),20000);
 try{const response=await apiFetch('/api/personal-runs',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});
  const data=await readApiJson(response);checkUser(uid);
  if(!response.ok)throw new RunApiError(typeof data.error==='string'?data.error:'Не удалось синхронизировать историю.',response.status,data.code);
  return data as T;
 }finally{clearTimeout(timer);}
}
export async function loadRunPage(uid:string,cursor?:RunCursor|null):Promise<RunPage>{const knownIds=readPersonalRuns(uid).filter(r=>r.serverSaved||r.syncState==='pending').slice(0,MAX_LOCAL_GPS_HISTORY).map(r=>r.id);return request(uid,{action:'list',knownIds,...(cursor?{cursor}:{})});}
export type CourseRanking={available:boolean;entries:{rank:number;alias:string;elapsedMs:number;isMine:boolean}[]};
export async function loadCourseRanking(uid:string,courseId:string,courseRevision:string):Promise<CourseRanking>{return request(uid,{action:'leaderboard',courseId,courseRevision});}
export async function loadRunTrack(uid:string,id:string){return (await request<{run:ServerRun}>(uid,{action:'get',id})).run;}
export type SyncResult={pending:number;error?:string;nextCursor:RunCursor|null;changed:boolean};
const inFlight=new Map<string,Promise<SyncResult>>();
export function syncPersonalRuns(uid:string):Promise<SyncResult>{
 const old=inFlight.get(uid);if(old)return old;
 const promise=sync(uid).finally(()=>inFlight.delete(uid));inFlight.set(uid,promise);return promise;
}
async function sync(uid:string):Promise<SyncResult>{
 let changed=false,nextCursor:RunCursor|null=null,error:string|undefined,pending=0;
 try{
  const rows=await readRunOperations(uid);pending=rows.length;
  if(!runSyncEnabled(uid)&&!rows.some(r=>r.kind==='delete'))return {changed,nextCursor,pending};
  checkUser(uid);if(!navigator.onLine)return {changed,nextCursor,pending,error:'Нет сети. Изменения сохранены на устройстве.'};
  for(const op of rows.sort((a,b)=>Number(a.kind==='save')-Number(b.kind==='save')).slice(0,8)){
   checkUser(uid);if(op.kind==='save'&&!runSyncEnabled(uid))continue;
   try{
    if(op.kind==='delete'){
     await request(uid,{action:'delete',id:op.id});if(await completeRunOperation(op)){deletePersonalRun(uid,op.id);changed=true;}
    }else{
     const {run}=await request<{run:ServerRun}>(uid,{action:'save',id:op.id,...(gpsActivityOf(op.run)==='bike'?{activity:'bike'}:{}),points:op.run.points,early:op.run.early,consentVersion:RUN_SYNC_CONSENT_VERSION,...(op.run.courseId&&op.run.courseRevision?{courseId:op.run.courseId,courseRevision:op.run.courseRevision,...(op.run.rankingConsent?{rankingConsent:op.run.rankingConsent}:{})}:{})});
     if(await completeRunOperation(op)){const current=readPersonalRuns(uid);replacePersonalRuns(uid,mergeRunHistory(current,[run],[],[]));changed=true;}
    }
   }catch(e){
    if(op.kind==='save'&&e instanceof RunApiError&&(e.status===422||e.code==='RUN_DELETED')){
     if(await completeRunOperation(op)){if(e.code==='RUN_DELETED')deletePersonalRun(uid,op.id);else {const row=readPersonalRuns(uid).find(r=>r.id===op.id);if(row)savePersonalRun(uid,{...row,syncState:'local-only'});}changed=true;}
     error=e.message;continue;
    }
    error=e instanceof Error?e.message:'Синхронизация недоступна.';break;
   }
  }
  if(runSyncEnabled(uid)){
   const page=await loadRunPage(uid);checkUser(uid);
   const operations=await readRunOperations(uid);const current=readPersonalRuns(uid);const merged=mergeRunHistory(current,page.runs,page.deletedIds,operations.filter(r=>r.kind==='delete').map(r=>r.id));
   if(JSON.stringify(current)!==JSON.stringify(limitPersonalHistory(merged))){if(!replacePersonalRuns(uid,merged))throw new Error('Не удалось обновить историю на устройстве.');changed=true;}
   nextCursor=page.nextCursor;
  }
  pending=(await readRunOperations(uid)).length;
 }catch(e){if(runSyncEnabled(uid)||pending)error=e instanceof Error?e.message:'Синхронизация недоступна.';}
 return {changed,nextCursor,pending,error};
}
