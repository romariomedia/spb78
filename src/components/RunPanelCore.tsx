import type {NativeRunDriver} from '../services/russianNativeLifecycle';
import {bikePeakKmh} from '../../shared/bike-peak.js';
import {BikeSpeedometer} from './BikeSpeedometer';
import {emptyBikeSpeed,suspendBikeSpeed,updateBikeSpeed,type BikeSpeed} from '../lib/bikeSpeed';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { Geolocation } from '@capacitor/geolocation';
import { Footprints, MapPin, Pause, Play, Route, Square, ChevronRight, Trash2, Download, Share2, Clock, Gauge, Trophy, Users, Bike, Flame } from 'lucide-react';
import { Modal } from './Modal';
import {
  MAX_RUN_POINTS, acceptRunPoint, clearPendingRun, completedPersonalRoute, deletePersonalRun, formatRunTime,
  formatRunPace, gpsActivityOf, readPendingRun, readPersonalRuns, savePendingRun, savePersonalRun,
  type PersonalRun, type RunPoint, type PendingRun, type GpsActivity,
} from '../lib/runTracking';
import { runSyncEnabled, setRunSyncEnabled, queueRunUpload, queueRunDeletion, readRunOperations } from '../lib/runSyncQueue';
import { mergeRunHistory, type RunCursor } from '../lib/runHistory';
import type { createRunSyncClient, CourseRanking } from '../services/runSyncClient';
import type {CityId} from '../../shared/cities.js';
import {RUN_COURSES,findRunCourse,type VerifiedCourse,type RunCourse} from '../../shared/run-courses.js';
import {MAX_RUN_MS,RUN_RANKING_CONSENT_VERSION} from '../../shared/run-limits.js';
import {androidRunGpsAvailable,androidRunGpsSupportsBike,nativeRunGps,nativePauseMessage,type NativeRunSnapshot} from '../services/nativeRunGps';
import {mergeNativeRunPoints} from '../lib/nativeRunMerge';
import {formatBikePeak,formatAverageSpeed,formatActiveKcal,gpsBrand,parseEnergyWeight,validEnergyWeight} from '../lib/gpsActivityMetrics';
import {hasDrawableRunTrack} from '../lib/runMapGeometry';
import { makeRunCard, type RunCardBackground, type RunCardFormat } from '../lib/runCard';

type Mode='ready'|'locating'|'running'|'paused'|'result';
export type RunPanelProps={city?:CityId;userId:string; initialView:'start'|'routes';initialActivity?:GpsActivity; onClose:()=>void; onSaved:()=>void;onCreateCourseTraining?:(course:VerifiedCourse)=>void};
const km=(meters:number)=> (meters/1000).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});

function coursePoints(course:RunCourse):RunPoint[]{return course.status==='survey_required'?[]:course.geometry.map(p=>({...p,at:0,accuracy:0,segment:0}));}
function Trace({points,target}: {points:RunPoint[];target?:RunPoint[]}) {
  const sample=(values:RunPoint[])=>values.length<=1200?values:Array.from({length:1200},(_,i)=>values[Math.round(i*(values.length-1)/1199)]!);
  const drawnPoints=sample(points),drawnTarget=sample(target||[]);
  const all=[...drawnTarget,...drawnPoints].filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng));
  if(all.length<2)return <div className="sb-run-trace sb-run-trace-empty"><MapPin size={26}/><span>GPS-трек появится после начала движения</span></div>;
  const center=all[0]!;const cos=Math.cos(center.lat*Math.PI/180);
  const xs=all.map(p=>(p.lng-center.lng)*cos),ys=all.map(p=>p.lat-center.lat);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const scale=Math.min(284/Math.max(maxX-minX,.00005),144/Math.max(maxY-minY,.00005));
  const path=(ps:RunPoint[])=>ps.map((p,i)=>`${i===0||p.segment!==ps[i-1]?.segment?'M':'L'}${(160+((p.lng-center.lng)*cos-(maxX+minX)/2)*scale).toFixed(2)} ${(90-(p.lat-center.lat-(maxY+minY)/2)*scale).toFixed(2)}`).join(' ');
  const last=points[points.length-1];
  const lastX=last?160+((last.lng-center.lng)*cos-(maxX+minX)/2)*scale:0;
  const lastY=last?90-(last.lat-center.lat-(maxY+minY)/2)*scale:0;
  return <svg viewBox="0 0 320 180" className="sb-run-trace" role="img" aria-label="Схема записанного GPS-трека, не навигационная карта">
    {drawnTarget.length?<path d={path(drawnTarget)} fill="none" stroke="#a8b0ba" strokeWidth="3" strokeDasharray="4 6" strokeLinecap="round"/>:null}
    <path d={path(drawnPoints)} fill="none" stroke="var(--sb-elite-accent)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
    {last&&<circle cx={lastX} cy={lastY} r="5" fill="var(--sb-elite-accent)" stroke="#fff" strokeWidth="1.5"/>}
  </svg>;
}

function RunScore({meters,duration,activity,energyWeightKg,maxSpeedKmh,finished=false}:{meters:number;duration:number;activity:GpsActivity;energyWeightKg?:number;maxSpeedKmh?:number|null;finished?:boolean}){
  const pace=formatRunPace(duration,meters),speed=formatAverageSpeed(duration,meters,activity),energy=formatActiveKcal({activity,meters,durationMs:duration,energyWeightKg});
  return <div className="sb-elite-card sb-run-score sb-run-score-grid">
    {finished&&<h3 className="sb-elite-heading">SB<span>78</span> {gpsBrand(activity)}</h3>}
    <strong>{km(meters)}<small> км</small></strong>
    <div className={`sb-run-score-details ${activity==='bike'?'sb-run-score-bike':''}`}>
      <div><Clock size={15}/><strong>{formatRunTime(duration)}</strong><small>Время</small></div>
      {activity==='run'&&<div><Gauge size={15}/><strong>{pace||'—'}</strong><small>Темп, мин/км</small></div>}
      <div><Gauge size={15}/><strong>{speed||'—'}</strong><small>Ср. скорость, км/ч</small></div>
      {activity==='bike'&&finished&&<div><Gauge size={15}/><strong>{formatBikePeak(maxSpeedKmh)||'—'}</strong><small>Макс. GPS, км/ч</small></div>}
      <div><Flame size={15}/><strong>{energy||'—'}</strong><small>Активные ккал · оценка</small></div>
    </div>
  </div>;
}
export type RunPanelTransport=Pick<ReturnType<typeof createRunSyncClient>,'syncPersonalRuns'|'loadRunPage'|'loadRunTrack'|'loadCourseRanking'>;
export function RunPanelCore({userId,initialView,initialActivity='run',onClose,onSaved,onCreateCourseTraining,city='spb',transport,allowNative=true,allowExternalMap=true,nativeDriver=nativeRunGps,renderIntro,stageLayout=false}:RunPanelProps&{transport:RunPanelTransport;allowNative?:boolean;allowExternalMap?:boolean;nativeDriver?:NativeRunDriver;stageLayout?:boolean;renderIntro?:(view:'start'|'routes'|'official')=>ReactNode}){
  const {syncPersonalRuns,loadRunPage,loadRunTrack,loadCourseRanking}=transport;
  const [initialDraft]=useState(()=>readPendingRun(userId));
  const [history,setHistory]=useState(()=>readPersonalRuns(userId));
  const [activity,setActivity]=useState<GpsActivity>(()=>initialDraft?gpsActivityOf(initialDraft.run):initialActivity);
  const activityRef=useRef(activity);
  const bike=activity==='bike';
  const visibleHistory=useMemo(()=>history.filter(r=>gpsActivityOf(r)===activity),[history,activity]);
  const initialWeight=initialDraft?initialDraft.run.energyWeightKg:history.find(r=>validEnergyWeight(r.energyWeightKg))?.energyWeightKg;
  const [weightInput,setWeightInput]=useState(()=>validEnergyWeight(initialWeight)?String(initialWeight):'');
  const energyWeightRef=useRef(parseEnergyWeight(weightInput));
  const weight=parseEnergyWeight(weightInput);
  function changeActivity(next:GpsActivity){
    if(modeRef.current!=='ready'||nativeRecovering)return;
    activityRef.current=next;setActivity(next);setBikeSpeed(emptyBikeSpeed());setRoute(undefined);routeIdRef.current=undefined;setOfficial(undefined);officialSelection.current=undefined;setRankingOptIn(false);setError('');
    if(next==='bike'&&view==='official')setView('start');
  }
  function updateEnergyWeight(value:string){
    setWeightInput(value);const mass=parseEnergyWeight(value);energyWeightRef.current=mass;
    if(modeRef.current==='result'&&resultRef.current){
      const next={...resultRef.current,energyWeightKg:mass};resultRef.current=next;setResult(next);setCardPreview(null);
      if(savedRef.current){const local=readPersonalRuns(userId).find(r=>r.id===next.id);if(local)savePersonalRun(userId,{...local,energyWeightKg:mass});}
      else persist('result',next);
    }
  }

  const [view,setView]=useState<'start'|'routes'|'official'>(initialDraft?'start':initialView);
  const [official,setOfficial]=useState<RunCourse|undefined>(()=>{const draft=initialDraft?.run;const c=draft?.courseId?findRunCourse(draft.courseId):undefined;return draft&&gpsActivityOf(draft)==='run'&&c&&c.revision===draft.courseRevision?c:undefined;});

  const officialSelection=useRef<{id:string;revision:string}|undefined>(initialDraft&&gpsActivityOf(initialDraft.run)==='run'&&initialDraft.run.courseId&&initialDraft.run.courseRevision?{id:initialDraft.run.courseId,revision:initialDraft.run.courseRevision}:undefined);
  const [rankingOptIn,setRankingOptIn]=useState(false);
  const [expandedCourse,setExpandedCourse]=useState<string>();
  const [ranking,setRanking]=useState<{id:string;data?:CourseRanking;error?:string}>();
  const rankingRequest=useRef(0);
  async function showRanking(course:Exclude<RunCourse,{status:'survey_required'}>){const version=++rankingRequest.current;setRanking({id:course.id});try{const data=await loadCourseRanking(userId,course.id,course.revision);if(alive.current&&version===rankingRequest.current)setRanking({id:course.id,data});}catch(e){if(alive.current&&version===rankingRequest.current)setRanking({id:course.id,error:e instanceof Error?e.message:'Рейтинг недоступен.'});}}
  function chooseOfficial(course:RunCourse){activityRef.current='run';setActivity('run');setRoute(undefined);routeIdRef.current=undefined;setOfficial(course);officialSelection.current={id:course.id,revision:course.revision};setRankingOptIn(false);setView('start');}
  function showCourse(course:RunCourse){setExpandedCourse(previous=>previous===course.id?undefined:course.id);setRanking(undefined);rankingRequest.current++;}

  const [mode,setMode]=useState<Mode>(initialDraft?.phase||'ready');
  const [route,setRoute]=useState<PersonalRun|undefined>(()=>history.find(r=>r.id===initialDraft?.run.routeId));
  const [result,setResult]=useState<PersonalRun|undefined>(initialDraft?.phase==='result'?initialDraft.run:undefined);
  const drawableCardRoute=useMemo(()=>hasDrawableRunTrack(result?.points||[]),[result?.points]);
  const [restored,setRestored]=useState(Boolean(initialDraft));
  const [error,setError]=useState('');
  const [draftError,setDraftError]=useState(false);
  const [saved,setSaved]=useState(false);
  const [syncEnabled,setSyncEnabled]=useState(()=>runSyncEnabled(userId));
  const [syncBusy,setSyncBusy]=useState(false),[saving,setSaving]=useState(false);
  const [pendingCount,setPendingCount]=useState(0),[syncNotice,setSyncNotice]=useState('');
  const [cursor,setCursor]=useState<RunCursor|null>(null);
  const alive=useRef(true),savingLock=useRef(false),syncLock=useRef(false);
  const onSavedRef=useRef(onSaved);onSavedRef.current=onSaved;
  async function refreshHistory(){
    if(syncLock.current)return;syncLock.current=true;setSyncBusy(true);
    try{const status=await syncPersonalRuns(userId);if(!alive.current)return;
      setHistory(readPersonalRuns(userId));setPendingCount(status.pending);setCursor(status.nextCursor);setSyncNotice(status.error||'');
      if(status.changed){onSavedRef.current();setResult(previous=>{const updated=previous&&savedRef.current?readPersonalRuns(userId).find(r=>r.id===previous.id):undefined;return updated?{...updated,points:previous!.points}:previous;});}
    }finally{syncLock.current=false;if(alive.current)setSyncBusy(false);}
  }
  useEffect(()=>{alive.current=true;void refreshHistory();const retry=()=>void refreshHistory();window.addEventListener('online',retry);const timer=window.setInterval(retry,60000);return()=>{alive.current=false;window.removeEventListener('online',retry);window.clearInterval(timer);};},[userId]);
  function toggleSync(enabled:boolean){
    if(!setRunSyncEnabled(userId,enabled)){setSyncNotice('Не удалось сохранить выбор на этом устройстве.');return;}
    setSyncEnabled(enabled);if(!enabled)setRankingOptIn(false);setSyncNotice(enabled?'':'Синхронизация приостановлена. Ранее сохранённые серверные записи можно удалить в истории.');if(enabled)void refreshHistory();
  }
  async function loadMore(){
    if(!cursor||syncBusy)return;setSyncBusy(true);
    try{const page=await loadRunPage(userId,cursor);const ops=await readRunOperations(userId);if(alive.current){setHistory(previous=>mergeRunHistory(previous,page.runs,page.deletedIds,ops.filter(r=>r.kind==='delete').map(r=>r.id)));setCursor(page.nextCursor);}}catch(e){if(alive.current)setSyncNotice(e instanceof Error?e.message:'Не удалось загрузить историю.');}finally{if(alive.current)setSyncBusy(false);}
  }

  const [cardBackground,setCardBackground]=useState<RunCardBackground>('city');
  const [mapConsent,setMapConsent]=useState(false);
  const [previewAttempt,setPreviewAttempt]=useState(0);
  function chooseCardBackground(background:RunCardBackground){setCardPreview(null);setPreviewError('');setMapConsent(false);setCardBackground(background);}
  function showRouteMap(show:boolean){setCardPreview(null);setPreviewError('');setMapConsent(show);}

  const [cardPhoto,setCardPhoto]=useState<File>();
  const [cardFormat,setCardFormat]=useState<RunCardFormat>('square');
  const [cardPreview,setCardPreview]=useState<{url:string;blob:Blob}|null>(null);
  const [previewLoading,setPreviewLoading]=useState(false);
  const [previewError,setPreviewError]=useState('');
  const [creatingCard,setCreatingCard]=useState(false);
  const [points,setPoints]=useState<RunPoint[]>(initialDraft?.run.points||[]);
  const tracePeak=useMemo(()=>activity==='bike'?bikePeakKmh(points):null,[activity,points]);
  const [meters,setMeters]=useState(initialDraft?.run.meters||0);
  const [elapsed,setElapsed]=useState(initialDraft?.run.durationMs||0);
  const [lastAccuracy,setLastAccuracy]=useState<number>();
  const [bikeSpeed,setBikeSpeed]=useState<BikeSpeed>(emptyBikeSpeed);
  const nativeAvailable=allowNative&&androidRunGpsAvailable();
  const [nativeRecovering,setNativeRecovering]=useState(nativeAvailable);
  const [nativeBikeAvailable,setNativeBikeAvailable]=useState(false);
  useEffect(()=>{let alive=true;if(nativeAvailable)void androidRunGpsSupportsBike().then(value=>{if(alive)setNativeBikeAvailable(value);});return()=>{alive=false;};},[nativeAvailable]);
  const backgroundCapable=nativeAvailable&&(!bike||nativeBikeAvailable);
  const [backgroundActive,setBackgroundActive]=useState(false);
  const [nativeAction,setNativeAction]=useState(false);
  const nativeSession=useRef<{id:string;generation:number;requestedAt:number}|null>(null);
  const nativeControl=useRef(false),nativePoll=useRef(false),permissionPrompt=useRef(false),screenOnly=useRef(false);
  const nativeCursor=useRef(0),nativePollAt=useRef(0);

  const pointsRef=useRef(points),metersRef=useRef(meters),elapsedRef=useRef(elapsed);
  const beganRef=useRef<number|null>(null);
  const segmentRef=useRef(Math.max(0,...points.map(p=>p.segment||0)));
  const runIdRef=useRef(initialDraft?.run.id||'');
  const routeIdRef=useRef<string|undefined>(initialDraft?.run.routeId);
  const draftWriteAt=useRef(0);
  const generation=useRef(0),active=useRef(false),stopRef=useRef<(()=>void)|null>(null);
  const modeRef=useRef<Mode>(mode);
  const resultRef=useRef(result);resultRef.current=result;
  const savedRef=useRef(saved);savedRef.current=saved;

  function changeMode(next:Mode){modeRef.current=next;setMode(next);}
  function elapsedNow(){return elapsedRef.current+(beganRef.current===null?0:Math.max(0,performance.now()-beganRef.current));}
  function stop(){active.current=false;generation.current++;stopRef.current?.();stopRef.current=null;}
  function makeSnapshot(early=false):PersonalRun{
    if(!runIdRef.current)runIdRef.current=globalThis.crypto?.randomUUID?.()||String(Date.now());
    return {id:runIdRef.current,activity:activityRef.current,...(activityRef.current==='bike'?{maxSpeedKmh:bikePeakKmh(pointsRef.current)}:{}),energyWeightKg:energyWeightRef.current,endedAt:Date.now(),durationMs:Math.round(elapsedNow()),meters:metersRef.current,points:pointsRef.current,routeId:routeIdRef.current,early,...(officialSelection.current?{courseId:officialSelection.current.id,courseRevision:officialSelection.current.revision}:{})};
  }
  function persist(phase:PendingRun['phase']='paused',run?:PersonalRun){
    if(!pointsRef.current.length)return true;
    const ok=savePendingRun(userId,{phase,run:run||makeSnapshot(),updatedAt:Date.now()});
    draftWriteAt.current=Date.now();setDraftError(!ok);return ok;
  }
  function applyNativeSnapshot(snapshot:Extract<NativeRunSnapshot,{exists:true}>){
    const previous=pointsRef.current.length;
    const merged=mergeNativeRunPoints(pointsRef.current,metersRef.current,elapsedRef.current,segmentRef.current,snapshot,activityRef.current);
    pointsRef.current=merged.points;metersRef.current=merged.meters;elapsedRef.current=merged.elapsedMs;segmentRef.current=merged.segment;beganRef.current=null;
    for(const p of snapshot.points)if(Number.isSafeInteger(p.at))nativeCursor.current=Math.max(nativeCursor.current,p.at);
    setPoints(merged.points);setMeters(merged.meters);setElapsed(merged.elapsedMs);
    const last=merged.points.at(-1);if(last)setLastAccuracy(last.accuracy);
    if(activityRef.current==='bike'){const now=Date.now();setBikeSpeed(old=>{if(snapshot.state!=='recording'||snapshot.signalWeak)return suspendBikeSpeed(old);let next=old;for(const p of snapshot.points){if(p.at>(next.fix?.at??0)&&p.at>=now-6000)next=updateBikeSpeed(next,p,now);}return next;});}
    if(merged.points.length!==previous||Date.now()-draftWriteAt.current>=5000)persist();
  }
  async function pollNative(force=false){
    const current=nativeSession.current;if(!current||nativePoll.current||nativeControl.current||!alive.current||(!force&&Date.now()-nativePollAt.current<900))return;
    nativePollAt.current=Date.now();nativePoll.current=true;
    try{
      const snapshot=await nativeDriver.snapshot({uid:userId,after:nativeCursor.current});
      if(!alive.current||nativeSession.current!==current||nativeControl.current)return;
      if(!snapshot.exists||snapshot.runId!==current.id||(snapshot.activity??'run')!==activityRef.current){
        if(Date.now()-current.requestedAt<5000)return;
        setError('Не удалось подтвердить фоновую запись. Остановите её через уведомление Android или попробуйте «Пауза».');return;
      }
      applyNativeSnapshot(snapshot);
      if(snapshot.state==='recording'){setBackgroundActive(true);if(pointsRef.current.length)changeMode('running');setError(snapshot.signalWeak?'Надёжный GPS-сигнал временно недоступен. Ожидаем новые координаты, разрыв не увеличивает дистанцию.':'');}
      else if(snapshot.state==='paused'){
        nativeSession.current=null;stopRef.current=null;setBackgroundActive(false);hold();if(snapshot.reason==='start_failed')screenOnly.current=true;setError(nativePauseMessage(snapshot.reason));
      }
    }catch{if(alive.current&&nativeSession.current===current)setError('Не удалось обновить GPS-черновик. Проверьте уведомление Android; запись может продолжаться.');}
    finally{nativePoll.current=false;}
  }
  async function pauseCurrent():Promise<boolean>{
    if(nativeControl.current)return false;
    const current=nativeSession.current;if(!current)return hold();
    nativeControl.current=true;setNativeAction(true);
    try{
      const snapshot=await nativeDriver.pause({uid:userId,runId:current.id,after:pointsRef.current.at(-1)?.at||0});
      if(!alive.current)return false;
      if(snapshot.exists&&(snapshot.runId!==current.id||snapshot.state!=='paused'||(snapshot.activity??'run')!==activityRef.current))throw new Error('Запись ещё не остановлена');
      if(snapshot.exists)applyNativeSnapshot(snapshot);
      nativeSession.current=null;stopRef.current=null;setBackgroundActive(false);return hold();
    }catch{if(alive.current)setError('Не удалось подтвердить остановку GPS. Нажмите «Пауза» в системном уведомлении, затем повторите.');return false;}
    finally{nativeControl.current=false;if(alive.current)setNativeAction(false);}
  }
  async function clearMatchingNative(id:string):Promise<boolean>{
    if(!nativeAvailable)return true;
    try{const snapshot=await nativeDriver.snapshot({uid:userId,after:Date.now()});if(!snapshot.exists||snapshot.runId!==id)return true;if(snapshot.state!=='paused')return false;await nativeDriver.clear({uid:userId,runId:id});return true;}catch{return false;}
  }
  function hold(){
    elapsedRef.current=elapsedNow();beganRef.current=null;setElapsed(elapsedRef.current);
    stop();setBikeSpeed(suspendBikeSpeed);changeMode('paused');return persist();
  }
  useEffect(()=>{
    if(!nativeAvailable)return;
    let cancelled=false;
    void (async()=>{
      try{
        await nativeDriver.stopOther({keepUid:userId});if(cancelled)return;
        let snapshot=await nativeDriver.snapshot({uid:userId});if(cancelled||!snapshot.exists)return;
        if(snapshot.state!=='paused')snapshot=await nativeDriver.pause({uid:userId,runId:snapshot.runId,after:0});
        if(cancelled||!snapshot.exists||snapshot.state!=='paused')return;
        if(readPersonalRuns(userId).some(r=>r.id===snapshot.runId)){await nativeDriver.clear({uid:userId,runId:snapshot.runId});return;}
        if(runIdRef.current&&runIdRef.current!==snapshot.runId){setError('Найден другой GPS-черновик на Android. Сохраните или удалите открытый черновик, затем снова откройте SB78 RUN.');return;}
        if(!pointsRef.current.length&&!snapshot.points.length){await nativeDriver.clear({uid:userId,runId:snapshot.runId});return;}
        const restoredActivity=snapshot.activity==='bike'?'bike':'run';
        if(runIdRef.current&&activityRef.current!==restoredActivity){setError('Android-черновик относится к другому виду активности. Запись не объединена.');return;}
        activityRef.current=restoredActivity;setActivity(restoredActivity);
        runIdRef.current=snapshot.runId;routeIdRef.current=snapshot.routeId||routeIdRef.current;
        if(restoredActivity==='run'&&snapshot.courseId&&snapshot.courseRevision){officialSelection.current={id:snapshot.courseId,revision:snapshot.courseRevision};const course=findRunCourse(snapshot.courseId);if(course&&course.revision===snapshot.courseRevision)setOfficial(course);}
        if(snapshot.routeId)setRoute(readPersonalRuns(userId).find(r=>r.id===snapshot.routeId));
        applyNativeSnapshot(snapshot);setView('start');setRestored(true);
        if(modeRef.current==='result'&&resultRef.current){const restoredResult=makeSnapshot(resultRef.current.early);setResult(restoredResult);resultRef.current=restoredResult;persist('result',restoredResult);}
        else{changeMode('paused');persist();}
      }catch{if(!cancelled)setError('Не удалось прочитать Android GPS-черновик. Локальные результаты сохранены; повторите открытие SB78 RUN.');}
      finally{if(!cancelled)setNativeRecovering(false);}
    })();return()=>{cancelled=true;};
  },[userId,nativeAvailable]);
  useEffect(()=>{
    const saveBeforeLeaving=()=>{
      if(nativeSession.current){persist();return;}

      if(modeRef.current==='running'||modeRef.current==='locating')hold();
      else if(modeRef.current==='result'&&!savedRef.current&&resultRef.current)persist('result',resultRef.current);
    };
    const suspend=()=>{if(permissionPrompt.current)return;if(nativeSession.current){persist();return;}if(modeRef.current==='running'||modeRef.current==='locating'){saveBeforeLeaving();setError('Запись приостановлена: приложение было свёрнуто. Продолжите, когда будете готовы.');}};
    const hidden=()=>{if(document.hidden)suspend();else void pollNative(true);};
    let disposed=false;const nativeHandles: {remove:()=>Promise<void>}[]=[];
    if(allowNative&&Capacitor.isNativePlatform()){
      void CapacitorApp.addListener('pause',suspend).then(handle=>{if(disposed)void handle.remove();else nativeHandles.push(handle);}).catch(()=>{});
      void CapacitorApp.addListener('resume',()=>void pollNative(true)).then(handle=>{if(disposed)void handle.remove();else nativeHandles.push(handle);}).catch(()=>{});
    }
    const timer=window.setInterval(()=>{
      if(nativeSession.current){void pollNative();return;}
      if(beganRef.current!==null){if(elapsedNow()>=MAX_RUN_MS||(pointsRef.current[0]&&Date.now()-pointsRef.current[0].at>=MAX_RUN_MS)){hold();setError('Достигнут предел продолжительности 24 часа. Завершите активность.');return;}setElapsed(elapsedNow());if(pointsRef.current.length&&Date.now()-draftWriteAt.current>=5000)persist();}
    },500);
    document.addEventListener('visibilitychange',hidden);window.addEventListener('pagehide',saveBeforeLeaving);
    return ()=>{disposed=true;for(const handle of nativeHandles)void handle.remove().catch(()=>{});window.clearInterval(timer);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',saveBeforeLeaving);stop();};
  },[userId]);

  useEffect(()=>{
    setCardPreview(null);setPreviewError('');setPreviewLoading(false);
    if(mode!=='result'||!result||(cardBackground==='photo'&&!cardPhoto)||(cardBackground==='map'&&!mapConsent))return;
    let active=true;let url:string|undefined;const controller=new AbortController();setPreviewLoading(true);
    void makeRunCard(result,cardBackground,cardPhoto,cardFormat,controller.signal).then(blob=>{if(active){url=URL.createObjectURL(blob);setCardPreview({url,blob});}})
      .catch(e=>{if(active)setPreviewError(e instanceof Error?e.message:'Не удалось подготовить предпросмотр');})
      .finally(()=>{if(active)setPreviewLoading(false);});
    return()=>{active=false;controller.abort();if(url)URL.revokeObjectURL(url);};
  },[mode,result,cardBackground,cardPhoto,cardFormat,mapConsent,previewAttempt]);

  async function start(){
    if(nativeRecovering||nativeControl.current||nativeSession.current)return;
    setBackgroundActive(false);
    if(pointsRef.current[0]&&Date.now()-pointsRef.current[0].at>=MAX_RUN_MS){setError('Достигнут предел продолжительности 24 часа. Завершите активность.');return;}
    if(pointsRef.current.length>=MAX_RUN_POINTS){setError('Достигнут предел GPS-точек. Завершите и сохраните активность.');return;}
    stop();setError('');setRestored(false);setLastAccuracy(undefined);setBikeSpeed(suspendBikeSpeed);changeMode('locating');
    const token=generation.current;active.current=true;segmentRef.current++;
    const onPosition=(p:{coords:{latitude:number;longitude:number;accuracy:number;speed?:number|null};timestamp:number})=>{
      if(!active.current||token!==generation.current)return;
      setLastAccuracy(Number.isFinite(p.coords.accuracy)?p.coords.accuracy:undefined);
      if(activityRef.current==='bike'){const fix={lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy,at:p.timestamp,speed:p.coords.speed,segment:segmentRef.current};const now=Date.now();setBikeSpeed(old=>updateBikeSpeed(old,fix,now));}
      const accepted=acceptRunPoint(pointsRef.current,{lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy,at:p.timestamp},segmentRef.current,activityRef.current);
      if(!accepted)return;
      segmentRef.current=accepted.point.segment??segmentRef.current;
      pointsRef.current=[...pointsRef.current,accepted.point];metersRef.current+=accepted.meters;
      setPoints(pointsRef.current);setMeters(metersRef.current);setError('');
      if(beganRef.current===null){beganRef.current=performance.now();changeMode('running');persist();}
      else if(Date.now()-draftWriteAt.current>=5000)persist();
      if(pointsRef.current.length>=MAX_RUN_POINTS){hold();setError('Достигнут предел GPS-точек. Завершите и сохраните активность.');}
    };
    const onError=(error?:unknown,fatal=false)=>{
      if(token!==generation.current)return;
      if(activityRef.current==='bike')setBikeSpeed(suspendBikeSpeed);
      const code=(error as {code?:string|number})?.code;
      if(fatal||code===1||code==='OS-PLUG-GLOC-0003'||code==='OS-PLUG-GLOC-0007'){
        hold();setError('GPS недоступен. Проверьте разрешение на точное местоположение и повторите.');
      }else setError('GPS-сигнал временно недоступен. Ожидаем новые координаты; неточные точки не учитываются.');
    };
    try{
      if(allowNative&&Capacitor.isNativePlatform()){
        permissionPrompt.current=true;
        let permissions=await Geolocation.checkPermissions();
        if(permissions.location!=='granted')permissions=await Geolocation.requestPermissions({permissions:['location']});
        if(permissions.location!=='granted')throw {code:1};if(token!==generation.current)return;
        if(nativeAvailable&&!screenOnly.current&&(activityRef.current==='run'||await androidRunGpsSupportsBike())){
          if(token!==generation.current)return;
          let allowBackground=false;
          try{allowBackground=(await nativeDriver.enableNotification()).granted;}catch{/* Older/native permission failures fall back to screen-only. */}
          if(token!==generation.current)return;
          permissionPrompt.current=false;if(document.hidden){hold();setError('Откройте приложение и повторите запуск GPS.');return;}
          if(!allowBackground)screenOnly.current=true;
          if(allowBackground){
            if(!runIdRef.current)runIdRef.current=globalThis.crypto?.randomUUID?.()||String(Date.now());
            const runId=runIdRef.current,current={id:runId,generation:token,requestedAt:Date.now()};
            nativeSession.current=current;nativeCursor.current=pointsRef.current.at(-1)?.at||0;
            stopRef.current=()=>{void nativeDriver.pause({uid:userId,runId,after:Date.now()}).catch(()=>{});};
            try{
              await nativeDriver.start({uid:userId,runId,activity:activityRef.current,segment:segmentRef.current,firstAt:pointsRef.current[0]?.at||0,elapsedMs:Math.round(elapsedRef.current),routeId:routeIdRef.current,courseId:officialSelection.current?.id,courseRevision:officialSelection.current?.revision});
              if(token!==generation.current||nativeSession.current!==current)return;
              void pollNative(true);return;
            }catch{
              if(token!==generation.current||nativeSession.current!==current)return;
              // Do not create a second watcher if native start may already have been delivered.
              const stopped=await pauseCurrent();if(stopped||!nativeSession.current){screenOnly.current=true;setError('Фоновая запись не запустилась. Нажмите «Продолжить» для записи на открытом экране.');}return;
            }
          }
        }
        permissionPrompt.current=false;if(token!==generation.current)return;if(document.hidden){hold();setError('Откройте приложение и повторите запуск GPS.');return;}
        const id=await Geolocation.watchPosition({enableHighAccuracy:true,timeout:20000,maximumAge:0},(position,err)=>{if(position)onPosition(position);else if(err)onError(err);});
        const cancel=()=>{void Geolocation.clearWatch({id}).catch(()=>{});};if(token!==generation.current)cancel();else stopRef.current=cancel;
      }else{
        if(!navigator.geolocation)throw new Error('GPS');
        const id=navigator.geolocation.watchPosition(onPosition,onError,{enableHighAccuracy:true,timeout:20000,maximumAge:0});
        const cancel=()=>navigator.geolocation.clearWatch(id);if(token!==generation.current)cancel();else stopRef.current=cancel;
      }
    }catch(error){onError(error,true);}finally{permissionPrompt.current=false;}
  }
  async function chooseRoute(next?:PersonalRun){
    if(next?.serverSaved&&next.points.length<2){setSyncBusy(true);try{const full=await loadRunTrack(userId,next.id);if(!alive.current)return;next=mergeRunHistory([next],[full],[],[])[0];if(!next||next.points.length<2)throw new Error('GPS-трек недоступен.');}catch(e){if(alive.current)setError(e instanceof Error?e.message:'Не удалось загрузить маршрут.');return;}finally{if(alive.current)setSyncBusy(false);}}
    if(alive.current){if(next){activityRef.current=gpsActivityOf(next);setActivity(activityRef.current);}setOfficial(undefined);officialSelection.current=undefined;setRankingOptIn(false);setRoute(next);routeIdRef.current=next?.id;setView('start');}
  }
  async function finish(earlyOfficial=false){
    const paused=await pauseCurrent();if(!paused&&nativeSession.current)return;if(!pointsRef.current.length){setError('Нет надёжных данных GPS для сохранения. Можно начать заново.');return;}
    const early=earlyOfficial||Boolean(routeIdRef.current&&(!route||!completedPersonalRoute(route,pointsRef.current,metersRef.current)));
    const run=makeSnapshot(early);setResult(run);resultRef.current=run;changeMode('result');persist('result',run);
  }
  async function save(){
    if(!result||saved||savingLock.current)return;savingLock.current=true;setSaving(true);
    try{
      const selectedRun={...result,...(result.courseId&&rankingOptIn&&runSyncEnabled(userId)&&!result.early?{rankingConsent:RUN_RANKING_CONSENT_VERSION}:{rankingConsent:undefined})};
      if(!savePersonalRun(userId,{...selectedRun,syncState:'local-only'})){setError('Не удалось сохранить на устройстве. Освободите место и повторите.');return;}
      if(runSyncEnabled(userId)){
        try{await queueRunUpload(userId,selectedRun);savePersonalRun(userId,{...selectedRun,syncState:'pending'});}
        catch{if(alive.current)setSyncNotice('Не удалось записать очередь синхронизации. Результат сохранён только на этом устройстве.');}
      }
      clearPendingRun(userId);savedRef.current=true;
      if(!await clearMatchingNative(result.id)&&alive.current)setSyncNotice('Результат сохранён. Android-черновик будет очищен при следующем открытии.');
      if(alive.current){setSaved(true);setDraftError(false);setHistory(readPersonalRuns(userId));onSavedRef.current();void refreshHistory();}
    }finally{savingLock.current=false;if(alive.current)setSaving(false);}
  }
  function reset(){
    stop();nativeSession.current=null;setBackgroundActive(false);screenOnly.current=false;nativeCursor.current=0;setCardPhoto(undefined);setCardBackground('city');setMapConsent(false);setCardPreview(null);setCardFormat('square');pointsRef.current=[];metersRef.current=0;elapsedRef.current=0;beganRef.current=null;segmentRef.current=0;runIdRef.current='';routeIdRef.current=undefined;
    setBikeSpeed(emptyBikeSpeed());setPoints([]);setMeters(0);setElapsed(0);setResult(undefined);setRoute(undefined);setOfficial(undefined);officialSelection.current=undefined;setRankingOptIn(false);setSaved(false);setError('');setDraftError(false);setRestored(false);setLastAccuracy(undefined);changeMode('ready');
  }
  async function discard(){
    if(nativeControl.current||!window.confirm('Удалить незавершённую активность и её GPS-данные с этого устройства?'))return;
    if(nativeSession.current&&!await pauseCurrent())return;
    if(runIdRef.current&&!await clearMatchingNative(runIdRef.current)){setError('Не удалось удалить Android-черновик. Повторите попытку.');return;}
    if(clearPendingRun(userId)){reset();}else setError('Не удалось удалить черновик. Повторите попытку.');
  }
  function canShareCard(){
    if(!cardPreview||(cardBackground==='map'&&!mapConsent)||!navigator.share||!navigator.canShare)return false;
    try{return navigator.canShare({files:[new File([cardPreview.blob],`SB78-${bike?'bike':'run'}.png`,{type:'image/png'})]});}catch{return false;}
  }
  async function exportCard(share=false){
    if(!cardPreview||creatingCard||(cardBackground==='map'&&!mapConsent))return;setCreatingCard(true);setError('');
    try{
      const file=new File([cardPreview.blob],`SB78-${bike?'bike':'run'}.png`,{type:'image/png'});
      if(share&&canShareCard()){
        try{await navigator.share({files:[file],title:`SB78 ${gpsBrand(activity)}`});return;}catch(e){if((e as DOMException).name==='AbortError')return;}
      }
      const url=URL.createObjectURL(file);const a=document.createElement('a');a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),3000);
    }catch(e){setError(e instanceof Error?e.message:'Не удалось подготовить карточку');}finally{setCreatingCard(false);}
  }
  async function removeRun(run:PersonalRun){
    let remote=run.serverSaved||run.syncState==='pending';
    try{remote=remote||(await readRunOperations(userId)).some(op=>op.id===run.id);}catch{/* local-only history remains usable without IndexedDB */}
    if(!window.confirm(remote?'Удалить активность и GPS-трек с устройства и из личной истории аккаунта и рейтинга трассы, если результат опубликован?':'Удалить личную активность и её GPS-трек с этого устройства?'))return;
    try{if(remote)await queueRunDeletion(userId,run.id);if(!deletePersonalRun(userId,run.id))throw new Error('Не удалось удалить пробежку на устройстве.');
      if(alive.current){setHistory(previous=>previous.filter(r=>r.id!==run.id));onSavedRef.current();if(remote)void refreshHistory();}
    }catch(e){if(alive.current)setError(e instanceof Error?e.message:'Не удалось поставить удаление в очередь.');}
  }
  async function close(){
    if(savingLock.current||nativeControl.current||nativeRecovering)return;
    let ok=true;if(['locating','running','paused'].includes(modeRef.current))ok=await pauseCurrent();
    if(nativeSession.current)return;
    if(modeRef.current==='result'&&!saved&&result)ok=persist('result',result);
    if(!ok&&!window.confirm('Черновик не удалось сохранить. Всё равно закрыть и потерять данные?'))return;
    stop();onClose();
  }
  return <Modal variant="elite" isOpen portal={stageLayout} fullScreenOnMobile={stageLayout} onClose={close} title={`SB78 ${gpsBrand(activity)}`} subtitle={bike?'Персональная велоактивность':'Персональная беговая активность'}>
   <div className="sb-run-panel">
    {nativeRecovering&&<p role="status" className="sb-elite-muted text-xs">Проверяем сохранённый GPS-черновик Android…</p>}
    {restored&&<p role="status" className="sb-elite-card sb-run-draft-note">{bike?'Восстановили незавершённую велопрогулку.':'Восстановили незавершённую пробежку.'} GPS не включён — продолжите или сохраните результат.</p>}
    {mode==='ready'&&<>
      <div className="sb-elite-segments sb-gps-activity-switch" aria-label="Вид GPS-активности"><button type="button" aria-pressed={!bike} disabled={nativeRecovering} onClick={()=>changeActivity('run')}><Footprints size={17}/> Бег</button><button type="button" aria-pressed={bike} disabled={nativeRecovering} onClick={()=>changeActivity('bike')}><Bike size={19}/> Велопрогулка</button></div>
      <div className={`sb-elite-segments ${bike||city!=='spb'?'':'sb-run-segments'}`}><button type="button" aria-pressed={view==='start'} onClick={()=>setView('start')}>{bike?'Поездка':'Пробежка'}</button><button type="button" aria-pressed={view==='routes'} onClick={()=>setView('routes')}>Мои маршруты</button>{!bike&&city==='spb'&&<button type="button" aria-pressed={view==='official'} onClick={()=>setView('official')}>Трассы SB78</button>}</div>
      {renderIntro?.(view)}
      {view==='start'?<div className="sb-elite-card sb-run-intro">{bike?<Bike size={36}/>:<Footprints size={36}/>}<h3 className="sb-elite-heading">{official?official.name:route?'Повторить маршрут':bike?'Свободная велопрогулка':'Свободная пробежка'}</h3><p>{bike?'Время, дистанция и средняя скорость по GPS.':'Время, дистанция, средняя скорость и темп по GPS.'} {backgroundCapable?'На Android GPS может продолжаться при блокировке экрана через системное уведомление. Разрешите уведомления, чтобы использовать фон.':'Запись работает на открытом экране.'} Черновик остаётся на устройстве. Историю можно хранить только здесь или синхронизировать с аккаунтом.</p>{(route||official)&&<><Trace points={[]} target={official?coursePoints(official):route?.points}/><button type="button" className="sb-elite-card sb-run-history" onClick={()=>void chooseRoute()}>{bike?'Свободная велопрогулка':'Свободная пробежка'}</button></>}<button className="sb-elite-action" type="button" onClick={()=>void start()} disabled={nativeRecovering||nativeAction}><Play size={18}/> Начать запись GPS</button></div>:view==='routes'?<>
        <p className="sb-elite-muted text-sm">Повторяйте свои сохранённые GPS-треки. {bike?'Веломаршруты хранятся отдельно и не участвуют в беговом рейтинге.':'Личные маршруты не участвуют в рейтинге трасс SB78.'}</p>
        {visibleHistory.map(r=><div key={r.id} className="sb-run-history-row"><button className="sb-elite-card sb-run-history" type="button" disabled={syncBusy||(!r.serverSaved&&r.points.length<2)||r.meters<=0} onClick={()=>void chooseRoute(r)}><Route size={24}/><span><strong>{km(r.meters)} км</strong><small>{new Date(r.endedAt).toLocaleDateString('ru-RU')} · {formatRunTime(r.durationMs)}{formatAverageSpeed(r.durationMs,r.meters,gpsActivityOf(r))?` · ${formatAverageSpeed(r.durationMs,r.meters,gpsActivityOf(r))} км/ч`:''}{!bike&&formatRunPace(r.durationMs,r.meters)?` · ${formatRunPace(r.durationMs,r.meters)} /км`:''}</small><small>{r.serverSaved?'В аккаунте':r.syncState==='pending'?'Ожидает отправки':'На устройстве'}{bike&&formatBikePeak(r.maxSpeedKmh)?` · Макс. GPS ${formatBikePeak(r.maxSpeedKmh)} км/ч`:''}{formatActiveKcal(r)?` · ${formatActiveKcal(r)} ккал`:''}</small></span><ChevronRight/></button><button type="button" className="sb-elite-card sb-run-delete" aria-label="Удалить сохранённый маршрут" onClick={()=>void removeRun(r)}><Trash2 size={18}/></button></div>)}
        {cursor&&syncEnabled&&<button type="button" className="sb-elite-card sb-run-history" onClick={()=>void loadMore()} disabled={syncBusy}>Загрузить ещё</button>}
        {!visibleHistory.length&&<div className="sb-elite-card sb-run-intro"><Route size={32}/><p>{bike?'Пока нет записанных велопрогулок.':'Пока нет записанных пробежек.'}</p><button type="button" className="sb-elite-action" onClick={()=>setView('start')}>{bike?'Первая велопрогулка':'Первая пробежка'}</button></div>}
      </>:<>
        <p className="sb-elite-muted text-sm">Трассы Санкт-Петербурга. Рейтинг открывается только после проверки точной геометрии, дистанции и пешеходного доступа.</p>
        {RUN_COURSES.map(course=><article key={course.id} className="sb-elite-card sb-run-course">
          <button type="button" className="sb-run-course-title" onClick={()=>showCourse(course)} aria-expanded={expandedCourse===course.id}><MapPin size={23}/><span><small>{course.district}</small><strong>{course.name}</strong><small>{course.status==='survey_required'?'Свободная пробежка · GPS':`${km(course.meters)} км · ${course.status==='mapped'?'Предварительная трасса':'Проверенная трасса'}`}</small></span><ChevronRight size={20}/></button>
          {expandedCourse===course.id&&<div className="sb-run-course-detail"><p>{course.description}</p>{course.status==='survey_required'?<><p className="sb-elite-muted text-xs">Можно начать пробежку в парке и сохранить личный результат. Фиксированной линии трассы и рейтинга пока нет.</p><button className="sb-elite-action" type="button" onClick={()=>chooseOfficial(course)}><Play size={18}/>Начать пробежку в парке</button>{course.sources.map(source=><a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.title} ↗</a>)}</>:<>
            {course.status==='mapped'&&<p className="sb-elite-muted text-xs">Предварительный маршрут по существующей картографии. Соблюдайте доступность дорожек и переходов; дистанция ориентировочная. Рейтинг учитывает только полное прохождение в заданном направлении.</p>}{course.meetingPoint&&<p>{course.meetingPoint}</p>}<Trace points={[]} target={coursePoints(course)}/><div className="sb-run-course-photos">{course.images.map(img=><figure key={img.src}><img src={img.src} alt={img.alt} loading="lazy"/>{img.kind==='illustration'&&<figcaption>Иллюстрация</figcaption>}</figure>)}</div>
            <button className="sb-elite-action" type="button" onClick={()=>chooseOfficial(course)}><Play size={18}/>Начать индивидуальную пробежку</button>
            {onCreateCourseTraining&&course.status==='verified'&&<button className="sb-elite-card sb-run-history" type="button" onClick={()=>onCreateCourseTraining(course)}><Users size={18}/>Создать совместную тренировку</button>}
            <button className="sb-elite-card sb-run-history" type="button" onClick={()=>void showRanking(course)}><Trophy size={18}/>Таблица лидеров</button>
            {ranking?.id===course.id&&(ranking.error?<p role="alert">{ranking.error}</p>:!ranking.data?<p role="status">Загружаем рейтинг…</p>:!ranking.data.available?<p>Рейтинг пока закрыт.</p>:ranking.data.entries.length===0?<p>Пока нет проверенных результатов.</p>:<ol className="sb-run-leaders">{ranking.data.entries.map(entry=><li key={entry.alias}><span>{entry.rank}. {entry.alias}{entry.isMine?' (вы)':''}</span><strong>{formatRunTime(entry.elapsedMs)}</strong></li>)}</ol>)}
          </>}</div>}
        </article>)}
      </>}
    </>}
    {['locating','running','paused'].includes(mode)&&<>
      <p role="status" className="sb-run-status">{mode==='locating'?'Ищем надёжный GPS-сигнал…':mode==='paused'?'На паузе':'Идёт запись GPS'}{lastAccuracy!==undefined&&` · ±${Math.round(lastAccuracy)} м`}</p>
      {bike?<BikeSpeedometer speed={bikeSpeed} tracePeak={tracePeak} mode={mode==='paused'?'paused':mode==='locating'?'locating':'running'} meters={meters} duration={elapsed} accuracy={lastAccuracy} weight={weight}/>:<RunScore meters={meters} duration={elapsed} activity={activity} energyWeightKg={weight}/>}<Trace points={points} target={official?coursePoints(official):route?.points}/>
      <div className="sb-run-buttons">{mode==='paused'?<button className="sb-elite-action" type="button" onClick={()=>void start()} disabled={nativeRecovering||nativeAction}><Play/>Продолжить</button>:<button className="sb-elite-card" type="button" onClick={()=>void pauseCurrent()} disabled={nativeAction||nativeRecovering}><Pause/>Пауза</button>}<button className="sb-elite-card" type="button" onClick={()=>void finish()} disabled={nativeAction||nativeRecovering}><Square/>Завершить</button></div>
      {official&&<button type="button" className="sb-run-discard" onClick={()=>void finish(true)} disabled={nativeAction||nativeRecovering}>Завершить досрочно</button>}
      <p className="sb-elite-muted text-xs">{backgroundActive?'Android записывает GPS в фоне. Остановить запись можно здесь или в системном уведомлении. При остановке системы последние сохранённые точки останутся на устройстве.':nativeSession.current?'Проверяем запуск службы Android…':'При сворачивании запись ставится на паузу, а черновик сохраняется на устройстве.'}</p>
      {mode==='paused'&&<button type="button" className="sb-run-discard" onClick={()=>void discard()} disabled={nativeAction||nativeRecovering}><Trash2 size={16}/> Удалить черновик</button>}
    </>}
    {mode==='result'&&result&&<>
      <RunScore meters={result.meters} duration={result.durationMs} activity={gpsActivityOf(result)} energyWeightKg={result.energyWeightKg} maxSpeedKmh={result.maxSpeedKmh} finished/><div className="sb-elite-card sb-run-card-options sb-gps-energy"><label>Масса тела для оценки ккал · необязательно<input type="text" inputMode="decimal" maxLength={6} aria-label="Масса тела, кг" placeholder="кг" value={weightInput} disabled={saving} onChange={e=>updateEnergyWeight(e.target.value)}/></label>{weightInput.trim()&&!weight&&<p role="alert" className="sb-elite-muted text-xs">Укажите массу от 30 до 250 кг или оставьте поле пустым.</p>}<p className="sb-elite-muted text-xs">Ориентировочные активные ккал по средней скорости и времени, без расхода в покое. {bike?'Для обычного велосипеда; уклон, ветер и электропривод не учтены.':'Не учитывает индивидуальную физиологию, рельеф и нагрузку.'} Масса сохраняется только на этом устройстве и не добавляется на карточку.</p></div><Trace points={result.points}/>
      <p className="sb-elite-muted text-sm">{result.courseId?(result.rankingEligible?'Результат добавлен в рейтинг трассы.':result.courseStatus==='passed'?'Трасса проверена сервером; результат остаётся личным.':result.courseStatus==='duplicate'?'Этот трек уже учтён. Повторный результат сохранён лично.':result.serverSaved?'Трасса не прошла проверку рейтинга. Результат сохранён лично.':'Рейтинг возможен только после серверной проверки полного маршрута.'):bike?'Личная велопрогулка. Не участвует в беговом рейтинге.':'Личная пробежка. Не участвует в рейтингах.'} Серверные награды за GPS не начисляются.</p>
      {result.routeId&&<p className="sb-elite-muted text-sm">{result.early?'Маршрут завершён досрочно — только личный результат.':'Маршрут пройден по данным этого устройства.'}</p>}
      {result.courseId&&['verified','mapped'].includes(findRunCourse(result.courseId)?.status??'')&&!result.early&&!saved&&<div className="sb-elite-card sb-run-card-options sb-run-sync-options"><label><span>Участвовать в рейтинге трассы</span><input type="checkbox" checked={rankingOptIn&&syncEnabled} disabled={!syncEnabled||saving} onChange={e=>setRankingOptIn(e.target.checked)}/></label><p className="sb-elite-muted text-xs">{syncEnabled?'При успешной проверке будут видны только псевдоним и общее время с паузами. GPS-трек не публикуется.':'Для участия сначала включите личную историю в аккаунте.'}</p></div>}
      <button type="button" className="sb-elite-action" onClick={()=>void save()} disabled={saved||saving}>{saved?(result.serverSaved?'Сохранено в аккаунте':'Сохранено на устройстве'):saving?'Сохраняем…':'Сохранить результат'}</button>
      <div className="sb-elite-card sb-run-card-options"><label>Формат карточки<select aria-label="Формат карточки" value={cardFormat} onChange={e=>{setCardPreview(null);setCardFormat(e.target.value as RunCardFormat);}}><option value="square">Квадрат · 1:1</option><option value="story">История · 9:16</option><option value="landscape">Горизонтальный · 16:9</option></select></label><label>Фон карточки<select aria-label="Фон карточки" value={cardBackground} onChange={e=>chooseCardBackground(e.target.value as RunCardBackground)}><option value="city">Фото города</option><option value="photo">Своя фотография</option><option value="transparent">Прозрачный фон</option>{allowExternalMap&&<option value="map" disabled={!drawableCardRoute}>Карта + GPS-трек</option>}<option value="trace" disabled={!drawableCardRoute}>Неоновая схема GPS</option></select></label>{cardBackground==='photo'&&<input type="file" accept="image/*" aria-label="Фотография для карточки" onChange={e=>{setCardPreview(null);setCardPhoto(e.target.files?.[0]);}}/>}
        {cardBackground==='map'&&<div className="sb-run-map-privacy"><p className="sb-elite-muted text-xs">Карта покажет реальное место активности, улицы, старт и финиш. Сервису карты передаётся область просмотра, а не GPS-трек. Не делитесь карточкой, если не хотите раскрывать своё местоположение.</p><button type="button" className="sb-elite-card sb-run-history" onClick={()=>showRouteMap(!mapConsent)}>{mapConsent?'Скрыть точный маршрут':'Показать мой маршрут на карте'}</button></div>}
        {previewLoading&&<p role="status" className="sb-elite-muted text-xs">{cardBackground==='map'?'Загружаем карту и рисуем GPS-маршрут…':'Подготавливаем предпросмотр…'}</p>}{previewError&&<><p role="alert" className="sb-elite-muted text-xs">{previewError}</p>{cardBackground==='map'&&mapConsent&&<button type="button" className="sb-elite-card sb-run-history" onClick={()=>setPreviewAttempt(value=>value+1)}>Повторить загрузку карты</button>}</>}{cardPreview&&<div className="sb-run-card-preview"><img src={cardPreview.url} alt={bike?'Предпросмотр карточки велопрогулки':'Предпросмотр карточки пробежки'}/></div>}
        <div className="sb-run-card-actions"><button type="button" className="sb-elite-card sb-run-history" onClick={()=>void exportCard()} disabled={creatingCard||previewLoading||!cardPreview}><Download size={18}/>Скачать PNG</button>{canShareCard()&&<button type="button" className="sb-elite-card sb-run-history" onClick={()=>void exportCard(true)} disabled={creatingCard||previewLoading||!cardPreview}><Share2 size={18}/>Поделиться</button>}</div><p className="sb-elite-muted text-xs">{cardBackground==='map'?'В PNG виден GPS-трек и картография местности; маршрут не отправляется поставщику карты.':cardBackground==='trace'?'На схеме — фактическая форма трека без названий улиц и карты. География по форме может быть узнаваема.':'Координаты и точный маршрут в карточку не добавляются.'}</p></div>
      {saved?<button type="button" className="sb-elite-card sb-run-history" onClick={reset}>{bike?'Новая велопрогулка':'Новая пробежка'} <ChevronRight/></button>:<button type="button" className="sb-run-discard" onClick={()=>void discard()} disabled={nativeAction||nativeRecovering}><Trash2 size={16}/> Удалить несохранённый результат</button>}
    </>}
    {mode==='ready'&&view==='start'&&<div className="sb-elite-card sb-run-card-options sb-gps-energy"><label>Масса тела для оценки ккал · необязательно<input type="text" inputMode="decimal" maxLength={6} aria-label="Масса тела, кг" placeholder="кг" value={weightInput} disabled={saving} onChange={e=>updateEnergyWeight(e.target.value)}/></label>{weightInput.trim()&&!weight&&<p role="alert" className="sb-elite-muted text-xs">Укажите массу от 30 до 250 кг или оставьте поле пустым.</p>}<p className="sb-elite-muted text-xs">Ориентировочные активные ккал по средней скорости и времени, без расхода в покое. {bike?'Для обычного велосипеда; уклон, ветер и электропривод не учтены.':'Не учитывает индивидуальную физиологию, рельеф и нагрузку.'} Масса сохраняется только на этом устройстве и не добавляется на карточку.</p></div>}
    {(mode==='ready'||mode==='result')&&<div className="sb-elite-card sb-run-card-options sb-run-sync-options"><label><span>Личная история в аккаунте</span><input type="checkbox" checked={syncEnabled} disabled={saving} onChange={e=>toggleSync(e.target.checked)}/></label><p className="sb-elite-muted text-xs">По вашему выбору новые GPS-треки передаются в закрытую историю аккаунта. GPS-треки доступны только владельцу. Публикация результата трассы требует отдельного согласия и серверной проверки; никаких наград за GPS. Старые локальные результаты не отправляются автоматически.</p>{pendingCount>0&&<p role="status" className="sb-elite-muted text-xs">Ожидают синхронизации: {pendingCount}</p>}{(syncEnabled||pendingCount>0)&&<button className="sb-elite-card sb-run-history" type="button" disabled={syncBusy} onClick={()=>void refreshHistory()}>{syncBusy?'Обновляем…':'Обновить историю'}</button>}{syncNotice&&<p role="status" className="sb-elite-muted text-xs">{syncNotice}</p>}</div>}
    {draftError&&<p role="alert" className="sb-run-error">Не удалось записать черновик. Не закрывайте приложение, пока не сохраните результат.</p>}
    {error&&<p role="alert" className="sb-run-error">{error}</p>}
   </div>
  </Modal>;
}
