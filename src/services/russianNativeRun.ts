import {bikePeakKmh} from '../../shared/bike-peak.js';
import type {NativeRunStart,NativeRunSnapshot} from './nativeRunGps';
import {russianRunStorageKey} from './russianRuns';
import {mergeNativeRunPoints} from '../lib/nativeRunMerge';
import {gpsActivityOf,readPendingRun,savePendingRun,readPersonalRuns,type PendingRun,type PersonalRun} from '../lib/runTracking';

type Session={uid:string;sessionId:string};
type NativeBridge={
 stopOther(options:{keepUid?:string}):Promise<void>;
 start(options:NativeRunStart):Promise<{accepted:boolean}>;
 snapshot(options:{uid:string;after?:number}):Promise<NativeRunSnapshot>;
 pause(options:{uid:string;runId:string;after?:number}):Promise<NativeRunSnapshot>;
 clear(options:{uid:string;runId:string}):Promise<void>;
};
type Recovery={status:'empty'|'saved'|'conflict'}|{status:'restored';draft:PendingRun};
type Lease={uid:string;sessionId:string;owner:string;generation:number};
/** One coordinator per native bridge, shared by auth lifecycle and RUN UI.
 * No recording starts automatically. Logout/identity switch invalidates queued calls. */
export function createRussianNativeRunCoordinator({bridge,session,now=Date.now}:{bridge:NativeBridge;session:()=>Promise<Session|null>;now?:()=>number}){
 let generation=0,selected:Lease|undefined,tail:Promise<unknown>=Promise.resolve();
 function enqueue<T>(fn:()=>Promise<T>):Promise<T>{
  const task=tail.then(fn,fn);tail=task.catch(()=>undefined);return task;
 }
 const changed=()=>Error('Аккаунт изменился.');
 async function check(lease:Lease){
  const current=await session();
  if(generation!==lease.generation||current?.uid!==lease.uid||current.sessionId!==lease.sessionId)throw changed();
 }
 function bound<T>(uid:string,work:(lease:Lease)=>Promise<T>){
  const lease=selected;
  return enqueue(async()=>{
   if(!lease||lease.uid!==uid||selected!==lease)throw changed();
   await check(lease);
   const result=await work(lease);
   await check(lease);return result;
  });
 }
 return {
  activate(uid:string){
   const version=++generation;selected=undefined;
   return enqueue(async()=>{
    const current=await session();
    if(version!==generation||current?.uid!==uid||!current.sessionId){await bridge.stopOther({});throw changed();}
    const lease={uid,sessionId:current.sessionId,owner:russianRunStorageKey(uid),generation:version};
    await bridge.stopOther({keepUid:lease.owner});
    try{await check(lease);}catch(e){await bridge.stopOther({});throw e;}
    selected=lease;return lease.owner;
   });
  },
  deactivate(){
   ++generation;selected=undefined;
   return enqueue(()=>bridge.stopOther({}));
  },
  confirmOwner(uid:string){return bound(uid,async lease=>lease.owner);},
  start(uid:string,options:Omit<NativeRunStart,'uid'>){
   return bound(uid,async lease=>{
    try{
     const result=await bridge.start({...options,uid:lease.owner});
     await check(lease);return result;
    }catch(e){await bridge.stopOther({});throw e;}
   });
  },
  snapshot(uid:string,after=0){return bound(uid,lease=>bridge.snapshot({uid:lease.owner,after}));},
  pause(uid:string,runId:string,after=0){return bound(uid,lease=>bridge.pause({uid:lease.owner,runId,after}));},
  clear(uid:string,runId:string){return bound(uid,lease=>bridge.clear({uid:lease.owner,runId}));},
  recover(uid:string):Promise<Recovery>{
   return bound(uid,async lease=>{
    let snapshot=await bridge.snapshot({uid:lease.owner,after:0});
    await check(lease);
    const draft=readPendingRun(lease.owner);
    if(!snapshot.exists)return draft?{status:'restored',draft}:{status:'empty'};
    const id=snapshot.runId;
    if(snapshot.state!=='paused')snapshot=await bridge.pause({uid:lease.owner,runId:id,after:0});
    await check(lease);
    if(!snapshot.exists||snapshot.runId!==id||snapshot.state!=='paused')throw Error('Не удалось подтвердить остановку GPS.');
    // Never automatically erase the native journal or overwrite a different draft.
    if(readPersonalRuns(lease.owner).some(r=>r.id===id))return {status:'saved'};
    const activity=snapshot.activity==='bike'?'bike':'run';
    if(draft&&(draft.run.id!==id||gpsActivityOf(draft.run)!==activity))return {status:'conflict'};
    const old=draft?.run;
    const merged=mergeNativeRunPoints(old?.points||[],old?.meters||0,old?.durationMs||0,old?.points.at(-1)?.segment||0,snapshot,activity);
    if(!merged.points.length)return {status:'empty'};
    const run:PersonalRun={...old,id,activity,...(activity==='bike'?{maxSpeedKmh:bikePeakKmh(merged.points)}:{}),points:merged.points,meters:merged.meters,durationMs:merged.elapsedMs,endedAt:merged.points.at(-1)!.at,early:old?.early??false,routeId:old?.routeId||snapshot.routeId,syncState:'local-only'};
    if(activity==='run'&&snapshot.courseId&&snapshot.courseRevision&&!old?.courseId){run.courseId=snapshot.courseId;run.courseRevision=snapshot.courseRevision;}
    // Ranking consent can only come from the matching local draft, never from native metadata.
    const restored:PendingRun={run,phase:draft?.phase||'paused',updatedAt:now()};
    await check(lease);
    if(!savePendingRun(lease.owner,restored))throw Error('Не удалось сохранить GPS-черновик.');
    return {status:'restored',draft:restored};
   });
  }
 };
}
