import {useEffect,useRef,useState} from 'react';
import {defaultAppLimits,limitSpecs,parseAppLimits,type AppLimitKey,type AppLimits} from '../../shared/app-limits.js';
import type {RussianAdminClient} from '../services/russianAdmin';
const labels:Record<AppLimitKey,string>={trainings:'Создание тренировок',feed:'Публикации в ленте',stories:'Истории',friends:'Новые заявки в друзья'};
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
export function RussianAdminAppLimits({source,onExpired,onGuardChange}:{source:RussianAdminClient;onExpired:()=>void;onGuardChange:(v:boolean)=>void}){
 const [saved,setSaved]=useState<AppLimits|null>(null),[draft,setDraft]=useState<AppLimits|null>(null),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[refresh,setRefresh]=useState(0);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 useEffect(()=>{const c=new AbortController();setError('');setSaved(null);setDraft(null);source.appLimits(c.signal).then(v=>{if(!c.signal.aborted){setSaved(v);setDraft(v);}}).catch(e=>{if(!c.signal.aborted){if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Не удалось загрузить лимиты.');}});return()=>c.abort();},[source,onExpired,refresh]);
 const dirty=!!saved&&!!draft&&JSON.stringify(saved)!==JSON.stringify(draft),guard=dirty||busy;
 useEffect(()=>{onGuardChange(guard);return()=>onGuardChange(false);},[guard,onGuardChange]);
 useEffect(()=>{if(!guard)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[guard]);
 let valid=false;try{if(draft){parseAppLimits(draft);valid=true;}}catch{}
 async function publish(){
  if(!draft||!dirty||!valid||reason.trim().length<5||lock.current||!window.confirm('Изменить лимиты для всех пользователей? Они начнут действовать на сервере сразу после публикации.'))return;
  const c=life.current;if(!c)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{const v=await source.saveAppLimits(draft,reason,c.signal);if(!c.signal.aborted){setSaved(v);setDraft(v);setReason('');setNotice('Лимиты опубликованы и действуют на сервере.');}}
  catch(e){if(!c.signal.aborted){if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Не удалось опубликовать лимиты.');}}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 return <section className="sb-elite-card p-4 space-y-3" aria-label="Настройки суточных лимитов"><h2 className="text-xl font-black">Лимиты активности</h2><p>Количество новых действий за последние 24 часа на один аккаунт. Лимиты одинаковы для бесплатного и Premium-доступа. Уже созданные записи не удаляются. Защита от спама, проверка профиля, жалобы, безопасность и лимиты симпатий здесь не отключаются.</p>
 {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {!draft?<button className="sb-profile-outline" onClick={()=>setRefresh(x=>x+1)}>Загрузить лимиты</button>:<>
 <p className="text-sm">Версия: {saved?.revision??0}. {dirty?'Есть неопубликованные изменения.':''}</p>
 <div className="grid gap-3 sm:grid-cols-2">{(Object.keys(limitSpecs) as AppLimitKey[]).map(k=><label key={k} className="block rounded-xl border border-slate-700 p-3">{labels[k]}<input aria-label={labels[k]} type="number" className={field} min={limitSpecs[k].min} max={limitSpecs[k].max} value={Number.isFinite(draft.limits[k])?draft.limits[k]:''} disabled={busy} onChange={e=>setDraft({...draft,limits:{...draft.limits,[k]:e.target.valueAsNumber}})}/><small>Допустимо: {limitSpecs[k].min}–{limitSpecs[k].max}; стандарт: {limitSpecs[k].default}</small></label>)}</div>
 <button className="sb-profile-outline" disabled={busy} onClick={()=>setDraft({...draft,limits:defaultAppLimits.limits})}>Стандартные лимиты</button>
 <label className="block">Причина изменения<input className={field} maxLength={300} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}/></label>
 <button className="sb-elite-action" disabled={busy||!dirty||!valid||reason.trim().length<5} onClick={()=>void publish()}>{busy?'Публикуем…':'Опубликовать лимиты'}</button> <button className="sb-profile-outline" disabled={busy||!dirty} onClick={()=>{setDraft(saved);setReason('');}}>Отменить изменения</button>
 <button className="sb-profile-outline" disabled={busy||dirty} onClick={()=>{setNotice('');setRefresh(n=>n+1);}}>Обновить с сервера</button>
 </>}
 </section>;
}
