import {validBikePeak} from '../../shared/bike-peak.js';
import {makeRunCard,type RunCardBackground,type RunCardFormat} from '../lib/runCard';
import {readPersonalRuns,readPendingRun,gpsActivityOf,type PersonalRun} from '../lib/runTracking';
import {hasDrawableRunTrack} from '../lib/runMapGeometry';
import {russianRunStorageKey} from './russianRuns';
import type {ServerRun} from '../lib/runHistory';
type Session={uid:string;sessionId:string};
type Render=typeof makeRunCard;
type Options={background:RunCardBackground;format?:RunCardFormat;photo?:File;mapConsent?:boolean};
const safeId=(id:string)=>/^[A-Za-z0-9_-]{1,80}$/.test(id);
const changed=()=>Error('Аккаунт изменился.');
/** Render only an owned local result or result from the owner-only API.
 * No uploads or sharing in the renderer; map tiles require a separate opt-in. */
export function createRussianRunCardClient({session,loadTrack,render=makeRunCard}:{session:()=>Promise<Session|null>;loadTrack:(uid:string,id:string)=>Promise<ServerRun>;render?:Render}){
 let generation=0,controller:AbortController|undefined;
 let ready:{uid:string;sessionId:string;generation:number;blob:Blob;name:string}|undefined;
 function invalidate(){generation++;controller?.abort();controller=undefined;ready=undefined;}
 async function check(uid:string,sessionId:string,version:number){
  const current=await session();
  if(version!==generation||current?.uid!==uid||current.sessionId!==sessionId)throw changed();
 }
 return {
  invalidate,
  async preview(uid:string,id:string,options:Options){
   invalidate();const version=generation,abort=new AbortController();controller=abort;
   const current=await session();
   if(current?.uid!==uid||!current.sessionId||!safeId(id))throw changed();
   const key=russianRunStorageKey(uid);
   if(options.background==='map'&&options.mapConsent!==true)throw Error('Подтвердите показ точного маршрута на карте.');
   if(!['city','photo','transparent','map','trace'].includes(options.background)||!['square','story','landscape'].includes(options.format??'square'))throw Error('Некорректный формат карточки.');
   const draft=readPendingRun(key);
   let run:PersonalRun|undefined=readPersonalRuns(key).find(r=>r.id===id)??(draft?.phase==='result'&&draft.run.id===id?draft.run:undefined);
   // Fetch the full owner-only track for remote history or a cached map/trace.
   if(!run||(run.serverSaved&&['map','trace'].includes(options.background))){
    const remote=await loadTrack(uid,id);await check(uid,current.sessionId,version);
    if(remote.id!==id)throw Error('Пробежка не найдена.');
    run={...run,id:remote.id,activity:remote.activity==='bike'?'bike':'run',meters:remote.meters,maxSpeedKmh:remote.activity==='bike'&&validBikePeak(remote.maxSpeedKmh)?remote.maxSpeedKmh:null,durationMs:remote.durationMs,endedAt:remote.endedAt,early:remote.early,points:remote.points??[],courseId:remote.courseId,courseRevision:remote.courseRevision,courseStatus:remote.courseStatus,courseElapsedMs:remote.courseElapsedMs,rankingEligible:remote.rankingEligible,serverSaved:true};
   }
   if(!Number.isFinite(run.meters)||run.meters<0||!Number.isFinite(run.durationMs)||run.durationMs<0||!Number.isFinite(run.endedAt))throw Error('Некорректный результат.');
   if(['map','trace'].includes(options.background)&&!hasDrawableRunTrack(run.points))throw Error('Недостаточно GPS-точек для изображения маршрута.');
   await check(uid,current.sessionId,version);
   const blob=await render(run,options.background,options.photo,options.format??'square',abort.signal);
   await check(uid,current.sessionId,version);
   if(blob.type!=='image/png'||!blob.size)throw Error('Не удалось сформировать PNG.');
   const name='SB78-'+gpsActivityOf(run)+'-'+id+'.png';
   ready={uid,sessionId:current.sessionId,generation:version,blob,name};
   return {blob,name};
  },
  async exportFile(uid:string){
   const value=ready;
   if(!value||value.uid!==uid)throw Error('Сначала подготовьте карточку.');
   await check(uid,value.sessionId,value.generation);
   return new File([value.blob],value.name,{type:'image/png'});
  }
 };
}
