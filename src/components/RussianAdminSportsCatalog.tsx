import {useEffect,useRef,useState} from 'react';
import {ArrowDown,ArrowUp} from 'lucide-react';
import {parseSportsCatalog,validSportName,type SportsCatalog} from '../../shared/app-sports-catalog.js';
import type {RussianAdminClient} from '../services/russianAdmin';
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
export function RussianAdminSportsCatalog({source,onExpired,onGuardChange}:{source:RussianAdminClient;onExpired:()=>void;onGuardChange:(v:boolean)=>void}){
 const [saved,setSaved]=useState<SportsCatalog|null>(null),[draft,setDraft]=useState<SportsCatalog|null>(null),[name,setName]=useState(''),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[refresh,setRefresh]=useState(0);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 useEffect(()=>{const c=new AbortController();setError('');setSaved(null);setDraft(null);source.sportsCatalog(c.signal).then(v=>{if(!c.signal.aborted){setSaved(v);setDraft(v);}}).catch(e=>{if(!c.signal.aborted){if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Не удалось загрузить справочник.');}});return()=>c.abort();},[source,onExpired,refresh]);
 const dirty=!!saved&&!!draft&&JSON.stringify(saved)!==JSON.stringify(draft),guard=dirty||busy||!!name.trim();
 useEffect(()=>{onGuardChange(guard);return()=>onGuardChange(false);},[guard,onGuardChange]);
 useEffect(()=>{if(!guard)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[guard]);
 function add(){if(!draft)return;const cleaned=name.trim().normalize('NFC');try{if(!validSportName(cleaned))throw Error();const v=parseSportsCatalog({...draft,entries:[...draft.entries,{name:cleaned,active:true}]});setDraft(v);setName('');setError('');}catch{setError('Введите уникальное название (2–40 символов); максимум 80 дисциплин.');}}
 function move(index:number,delta:number){if(!draft)return;const entries=[...draft.entries],to=index+delta;if(to<0||to>=entries.length)return;[entries[index],entries[to]]=[entries[to]!,entries[index]!];setDraft({...draft,entries});}
 async function publish(){
  if(!draft||!dirty||reason.trim().length<5||lock.current||!window.confirm('Опубликовать справочник видов спорта? Названия уже опубликованных дисциплин сохранятся в истории.'))return;
  const c=life.current;if(!c)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{const v=await source.saveSportsCatalog(draft,reason,c.signal);if(!c.signal.aborted){setSaved(v);setDraft(v);setReason('');setNotice('Справочник опубликован. Новые пункты появятся в совместимом приложении при обновлении данных.');}}
  catch(e){if(!c.signal.aborted){if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Не удалось опубликовать справочник.');}}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 return <section className="sb-elite-card p-4 space-y-3" aria-label="Справочник видов спорта"><h2 className="text-xl font-black">Виды спорта</h2><p>Добавляйте дисциплины, меняйте порядок и скрывайте неактуальные пункты в новых списках. Старые тренировки, профили, подтверждённые тренеры и бронирования сохраняются. Бег и активный отдых всегда доступны.</p>
 {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {!draft?<button className="sb-profile-outline" onClick={()=>setRefresh(x=>x+1)}>Загрузить справочник</button>:<>
 <p className="text-sm">Версия: {saved?.revision??0}. Активно: {draft.entries.filter(e=>e.active).length} / {draft.entries.length}. {dirty?'Есть неопубликованные изменения.':''}</p>
 <div className="flex flex-wrap gap-2"><label className="flex-1 min-w-0">Новая дисциплина<input className={field} maxLength={40} disabled={busy} value={name} onChange={e=>setName(e.target.value)}/></label><button className="sb-elite-action self-end" disabled={busy||!name.trim()} onClick={add}>Добавить</button></div>
 <ol className="space-y-2">{draft.entries.map((entry,i)=><li className="flex flex-wrap items-center justify-between gap-2 border border-slate-700 rounded-xl p-2" key={entry.name}><label className="flex min-w-0 flex-1 items-center gap-2 break-words"><input type="checkbox" checked={entry.active} disabled={busy||['Бег','Активный отдых'].includes(entry.name)} onChange={e=>setDraft({...draft,entries:draft.entries.map((v,j)=>j===i?{...v,active:e.target.checked}:v)})}/>{entry.name}</label><div className="flex gap-1"><button className="sb-profile-outline" disabled={busy||i===0} aria-label={'Поднять: '+entry.name} onClick={()=>move(i,-1)}><ArrowUp size={16}/></button><button className="sb-profile-outline" disabled={busy||i===draft.entries.length-1} aria-label={'Опустить: '+entry.name} onClick={()=>move(i,1)}><ArrowDown size={16}/></button>{!saved?.entries.some(v=>v.name===entry.name)&&<button className="sb-profile-outline" disabled={busy} aria-label={'Удалить черновик: '+entry.name} onClick={()=>setDraft({...draft,entries:draft.entries.filter(v=>v.name!==entry.name)})}>×</button>}</div></li>)}</ol>
 <p className="text-xs">Переименование опубликованного пункта не поддерживается: добавьте новое название и скройте старое, чтобы не потерять историю. Максимум 80 названий, включая скрытые.</p>
 <label className="block">Причина изменения<input className={field} maxLength={300} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}/></label>
 <button className="sb-elite-action" disabled={busy||!dirty||reason.trim().length<5} onClick={()=>void publish()}>{busy?'Публикуем…':'Опубликовать справочник'}</button> <button className="sb-profile-outline" disabled={busy||!dirty} onClick={()=>{setDraft(saved);setName('');setReason('');}}>Отменить изменения</button>
 <button className="sb-profile-outline" disabled={busy||guard} onClick={()=>{setNotice('');setRefresh(n=>n+1);}}>Обновить с сервера</button>
 </>}
 </section>;
}
