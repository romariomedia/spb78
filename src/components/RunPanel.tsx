import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { Footprints, MapPin, Pause, Play, Route, Square, ChevronRight, Trash2, Download } from 'lucide-react';
import { Modal } from './Modal';
import { acceptRunPoint, completedPersonalRoute, deletePersonalRun, formatRunTime, readPersonalRuns, savePersonalRun, type PersonalRun, type RunPoint } from '../lib/runTracking';

import {makeRunCard,type RunCardBackground} from '../lib/runCard';

type Mode='ready'|'locating'|'running'|'paused'|'result';
type Props={userId:string; initialView:'start'|'routes'; onClose:()=>void; onSaved:()=>void};

function Trace({points, target}: {points:RunPoint[]; target?:RunPoint[]}) {
  const all=[...(target||[]),...points].filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng));
  if (all.length<2) return <div className="sb-run-trace sb-run-trace-empty"><MapPin size={26}/><span>GPS-трек появится после начала движения</span></div>;
  const center=all[0]!; const cos=Math.cos(center.lat*Math.PI/180);
  const xs=all.map(p=>(p.lng-center.lng)*cos), ys=all.map(p=>p.lat-center.lat);
  const minX=Math.min(...xs), maxX=Math.max(...xs), minY=Math.min(...ys), maxY=Math.max(...ys);
  const scale=Math.min(284/Math.max(maxX-minX,.00005),144/Math.max(maxY-minY,.00005));
  const path=(ps:RunPoint[])=>ps.map((p,i)=>`${i===0||p.segment!==ps[i-1]?.segment?'M':'L'}${(160+((p.lng-center.lng)*cos-(maxX+minX)/2)*scale).toFixed(2)} ${(90-(p.lat-center.lat-(maxY+minY)/2)*scale).toFixed(2)}`).join(' ');
  return <svg viewBox="0 0 320 180" className="sb-run-trace" role="img" aria-label="Схема записанного GPS-трека, не навигационная карта">
    {target?.length ? <path d={path(target)} fill="none" stroke="#a8b0ba" strokeWidth="3" strokeDasharray="4 6" strokeLinecap="round"/>:null}
    <path d={path(points)} fill="none" stroke="var(--sb-elite-accent)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}

export function RunPanel({userId, initialView, onClose, onSaved}:Props) {
  const [view,setView]=useState(initialView);
  const [mode,setMode]=useState<Mode>('ready');
  const [history,setHistory]=useState(()=>readPersonalRuns(userId));
  const [route,setRoute]=useState<PersonalRun>();
  const [result,setResult]=useState<PersonalRun>();
  const [error,setError]=useState('');
  const [saved,setSaved]=useState(false);
  const [cardBackground,setCardBackground]=useState<RunCardBackground>('city');
  const [cardPhoto,setCardPhoto]=useState<File>();
  const [creatingCard,setCreatingCard]=useState(false);
  const [points,setPoints]=useState<RunPoint[]>([]);
  const [meters,setMeters]=useState(0);
  const [elapsed,setElapsed]=useState(0);
  const [lastAccuracy,setLastAccuracy]=useState<number>();
  const pointsRef=useRef<RunPoint[]>([]), metersRef=useRef(0), elapsedRef=useRef(0), startedRef=useRef(0), segmentRef=useRef(0);
  const generation=useRef(0), active=useRef(false), stopRef=useRef<(()=>void)|null>(null);
  const modeRef=useRef<Mode>('ready');
  function changeMode(next:Mode){modeRef.current=next;setMode(next);}
  function stop(){active.current=false;generation.current++;stopRef.current?.();stopRef.current=null;}
  function hold(){if(startedRef.current){elapsedRef.current+=Date.now()-startedRef.current;startedRef.current=0;}setElapsed(elapsedRef.current);stop();changeMode('paused');}
  useEffect(()=>()=>{active.current=false;generation.current++;stopRef.current?.();},[]);
  useEffect(()=>{const id=setInterval(()=>{if(startedRef.current)setElapsed(elapsedRef.current+Date.now()-startedRef.current);},500); return ()=>clearInterval(id);},[]);
  useEffect(()=>{const onHidden=()=>{if(document.hidden && (modeRef.current==='running'||modeRef.current==='locating')){hold();setError('Запись приостановлена: приложение было свёрнуто. Продолжите, когда будете готовы.');}};document.addEventListener('visibilitychange',onHidden);return()=>document.removeEventListener('visibilitychange',onHidden);},[]);
  async function start(){
    stop(); setError('');setLastAccuracy(undefined);changeMode('locating');const token=generation.current;active.current=true;segmentRef.current++;
    const onPosition=(p:{coords:{latitude:number;longitude:number;accuracy:number};timestamp:number})=>{
      if(!active.current||token!==generation.current)return;
      setLastAccuracy(p.coords.accuracy);
      const accepted=acceptRunPoint(pointsRef.current,{lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy,at:p.timestamp},segmentRef.current);
      if(!accepted)return;
      segmentRef.current=accepted.point.segment??segmentRef.current;pointsRef.current=[...pointsRef.current,accepted.point];metersRef.current+=accepted.meters;setPoints(pointsRef.current);setMeters(metersRef.current);
      setError('');if(!startedRef.current){startedRef.current=Date.now();changeMode('running');}
    };
    const onError=(error?:unknown, fatal=false)=>{if(token!==generation.current)return;const code=(error as {code?:string|number})?.code;if(fatal||code===1||code==='OS-PLUG-GLOC-0003'){hold();setError('GPS недоступен. Проверьте разрешение на точное местоположение и повторите.');}else{setError('GPS-сигнал временно недоступен. Ожидаем новые координаты; неточные точки не учитываются.');}};
    try {
      if(Capacitor.isNativePlatform()){
        let p=await Geolocation.checkPermissions(); if(p.location!=='granted')p=await Geolocation.requestPermissions({permissions:['location']});
        if(p.location!=='granted')throw {code:1}; if(token!==generation.current)return;
        const id=await Geolocation.watchPosition({enableHighAccuracy:true,timeout:20000,maximumAge:0},(position,err)=>{if(position)onPosition(position);else if(err)onError(err);});
        const cancel=()=>{void Geolocation.clearWatch({id}).catch(()=>{});}; if(token!==generation.current)cancel();else stopRef.current=cancel;
      }else{
        if(!navigator.geolocation)throw new Error('GPS');
        const id=navigator.geolocation.watchPosition(onPosition,onError,{enableHighAccuracy:true,timeout:20000,maximumAge:0});
        const cancel=()=>navigator.geolocation.clearWatch(id);if(token!==generation.current)cancel();else stopRef.current=cancel;
      }
    }catch(error){onError(error,true);}
  }
  function finish(early:boolean){
    hold();if(!pointsRef.current.length){setError('Нет надёжных данных GPS для сохранения. Можно начать заново.');return;}
    const run:PersonalRun={id:globalThis.crypto?.randomUUID?.()||String(Date.now()),endedAt:Date.now(),durationMs:elapsedRef.current,meters:metersRef.current,points:pointsRef.current,routeId:route?.id,early:early&&Boolean(route&&!completedPersonalRoute(route,pointsRef.current,metersRef.current))};
    setResult(run);changeMode('result');
  }
  function save(){if(!result||saved)return;if(savePersonalRun(userId,result)){setSaved(true);setHistory(readPersonalRuns(userId));onSaved();}else setError('Не удалось сохранить на устройстве. Освободите место и повторите.');}
  function reset(){stop();setCardPhoto(undefined);setCardBackground('city');pointsRef.current=[];metersRef.current=0;elapsedRef.current=0;startedRef.current=0;setPoints([]);setMeters(0);setElapsed(0);setResult(undefined);setRoute(undefined);setSaved(false);setError('');changeMode('ready');}
  async function downloadCard(){if(!result||creatingCard)return;setCreatingCard(true);setError('');try{const blob=await makeRunCard(result,cardBackground,cardPhoto);const file=new File([blob],'SB78-run.png',{type:'image/png'});if(navigator.canShare?.({files:[file]})&&navigator.share){try{await navigator.share({files:[file],title:'SB78 RUN'});return;}catch(e){if((e as DOMException).name==='AbortError')return;}}const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=file.name;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),3000);}catch(e){setError(e instanceof Error?e.message:'Не удалось подготовить карточку');}finally{setCreatingCard(false);}}
  function removeRun(id:string){if(!window.confirm('Удалить личную пробежку и её GPS-трек с этого устройства?'))return;if(deletePersonalRun(userId,id)){setHistory(readPersonalRuns(userId));onSaved();}else setError('Не удалось удалить пробежку.');}
  function close(){if(['locating','running','paused'].includes(modeRef.current) && !window.confirm('Закрыть без сохранения текущей пробежки?'))return;if(modeRef.current==='result'&&!saved&&!window.confirm('Закрыть без сохранения результата?'))return;stop();onClose();}
  return <Modal variant="elite" isOpen onClose={close} title="SB78 RUN" subtitle="Персональная беговая активность">
    <div className="sb-run-panel">
      {mode==='ready'&&<><div className="sb-elite-segments"><button type="button" aria-pressed={view==='start'} onClick={()=>setView('start')}>Пробежка</button><button type="button" aria-pressed={view==='routes'} onClick={()=>setView('routes')}>Мои маршруты</button></div>
        {view==='start'? <div className="sb-elite-card sb-run-intro"><Footprints size={36}/><h3 className="sb-elite-heading">{route?'Повторить маршрут':'Свободная пробежка'}</h3><p>Время и дистанция по GPS. Запись работает на открытом экране. Результаты сохраняются только на этом устройстве.</p>{route&&<><Trace points={[]} target={route.points}/><button type="button" className="sb-elite-card sb-run-history" onClick={()=>setRoute(undefined)}>Свободная пробежка</button></>}<button className="sb-elite-action" type="button" onClick={()=>void start()}><Play size={18}/> Начать запись GPS</button></div>:
        <><p className="sb-elite-muted text-sm">Повторяйте свои сохранённые GPS-треки. Это личные маршруты; публичного рейтинга пока нет.</p>{history.map(r=><div key={r.id} className="sb-run-history-row"><button className="sb-elite-card sb-run-history" type="button" disabled={r.points.length<2||r.meters<=0} onClick={()=>{setRoute(r);setView('start');}}><Route size={24}/><span><strong>{(r.meters/1000).toLocaleString('ru-RU',{maximumFractionDigits:2})} км</strong><small>{new Date(r.endedAt).toLocaleDateString('ru-RU')} · {formatRunTime(r.durationMs)}</small></span><ChevronRight/></button><button type="button" className="sb-elite-card sb-run-delete" aria-label="Удалить сохранённый маршрут" onClick={()=>removeRun(r.id)}><Trash2 size={18}/></button></div>)}{history.length===0&&<div className="sb-elite-card sb-run-intro"><Route size={32}/><p>Пока нет записанных пробежек.</p><button type="button" className="sb-elite-action" onClick={()=>setView('start')}>Первая пробежка</button></div>}</>}
      </>}
      {['locating','running','paused'].includes(mode)&&<><p role="status" className="sb-run-status">{mode==='locating'?'Ищем надёжный GPS-сигнал…':mode==='paused'?'На паузе':'Идёт запись GPS'}{lastAccuracy!==undefined&&` · ±${Math.round(lastAccuracy)} м`}</p><div className="sb-elite-card sb-run-score"><strong>{(meters/1000).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})}<small> км</small></strong><span>{formatRunTime(elapsed)}</span></div><Trace points={points} target={route?.points}/><div className="sb-run-buttons">{mode==='paused'?<button className="sb-elite-action" type="button" onClick={()=>void start()}><Play/>Продолжить</button>:<button className="sb-elite-card" type="button" onClick={hold}><Pause/>Пауза</button>}<button className="sb-elite-card" type="button" onClick={()=>finish(Boolean(route))}><Square/>Завершить</button></div><p className="sb-elite-muted text-xs">Запись не работает в фоне; при сворачивании ставится на паузу.</p></>}
      {mode==='result'&&result&&<><div className="sb-elite-card sb-run-score"><h3 className="sb-elite-heading">SB<span>78</span> RUN</h3><strong>{(result.meters/1000).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})}<small> км</small></strong><span>{formatRunTime(result.durationMs)}</span></div><Trace points={result.points}/><p className="sb-elite-muted text-sm">Личная пробежка. Не участвует в рейтингах и не влияет на серверные медали.</p><button type="button" className="sb-elite-action" onClick={save} disabled={saved}>{saved?'Сохранено на устройстве':'Сохранить результат'}</button>{result.routeId&&<p className="sb-elite-muted text-sm">{result.early?'Маршрут завершён досрочно — только личный результат.':'Маршрут пройден по данным этого устройства.'}</p>}<div className="sb-elite-card sb-run-card-options"><label>Карточка результата<select value={cardBackground} onChange={e=>setCardBackground(e.target.value as RunCardBackground)}><option value="city">Фото города</option><option value="photo">Своя фотография</option><option value="transparent">Прозрачный фон</option></select></label>{cardBackground==='photo'&&<input type="file" accept="image/*" aria-label="Фотография для карточки" onChange={e=>setCardPhoto(e.target.files?.[0])}/>}<button type="button" className="sb-elite-card sb-run-history" onClick={()=>void downloadCard()} disabled={creatingCard||(cardBackground==='photo'&&!cardPhoto)}><Download size={18}/>{creatingCard?'Подготавливаем…':'Поделиться или скачать'}</button><p className="sb-elite-muted text-xs">Координаты и точный маршрут в карточку не добавляются.</p></div>{saved&&<button type="button" className="sb-elite-card sb-run-history" onClick={reset}>Новая пробежка <ChevronRight/></button>}</>}
      {error&&<p role="alert" className="sb-run-error">{error}</p>}
    </div>
  </Modal>;
}
