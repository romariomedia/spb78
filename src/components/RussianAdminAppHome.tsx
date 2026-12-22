import {useEffect,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,Info,AlertTriangle} from 'lucide-react';
import {defaultAppHome,homeBlocks,parseAppHome,type AppHome,type HomeBlock,type HomeNotice} from '../../shared/app-home.js';
import {CITIES,type CityId} from '../../shared/cities.js';
import type {RussianAdminClient} from '../services/russianAdmin';
const labels:Record<HomeBlock,string>={activity:'Моя активность',actions:'Начать пробежку / Создать тренировку',shortcuts:'Быстрые разделы',upcoming:'Ближайшие тренировки'};
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
const cityTime=(ms:number,city:CityId)=>new Date(ms+(city==='spb'?3:10)*3600000).toISOString().slice(0,16);
const parseCityTime=(s:string,city:CityId)=>Date.parse(s+':00'+CITIES[city].offset);
const newNotice=():HomeNotice=>{const t=Math.floor(Date.now()/60000)*60000;return {title:'',body:'',kind:'info',startsAt:t,endsAt:t+7*86400000};};
type Props={source:RussianAdminClient;onExpired:()=>void;onGuardChange:(v:boolean)=>void};
export function RussianAdminAppHome({source,onExpired,onGuardChange}:Props){
 const [saved,setSaved]=useState<AppHome|null>(null),[draft,setDraft]=useState<AppHome|null>(null),[city,setCity]=useState<CityId>('spb'),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[refresh,setRefresh]=useState(0);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 useEffect(()=>{const c=new AbortController();setError('');setSaved(null);setDraft(null);source.appHome(c.signal).then(v=>{if(!c.signal.aborted){setSaved(v);setDraft(v);}}).catch(e=>{if(!c.signal.aborted){if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Не удалось загрузить настройки.');}});return()=>c.abort();},[source,onExpired,refresh]);
 const dirty=!!saved&&!!draft&&JSON.stringify(saved)!==JSON.stringify(draft),guard=dirty||busy;
 useEffect(()=>{onGuardChange(guard);return()=>onGuardChange(false);},[guard,onGuardChange]);
 useEffect(()=>{if(!guard)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[guard]);
 const n=draft?.notices[city]??null;
 const setN=(value:HomeNotice|null)=>setDraft(old=>old?{...old,notices:{...old.notices,[city]:value}}:old);
 const move=(index:number,delta:number)=>setDraft(old=>{if(!old)return old;const arr=[...old.layout[city]],to=index+delta;if(to<0||to>=arr.length)return old;[arr[index],arr[to]]=[arr[to]!,arr[index]!];return {...old,layout:{...old.layout,[city]:arr}};});
 let valid=false;try{if(draft){parseAppHome(draft);valid=true;}}catch{}
 async function publish(){
  if(!draft||!dirty||!valid||reason.trim().length<5||lock.current||!window.confirm('Опубликовать порядок главной и объявления для обоих городов?'))return;
  const c=life.current;if(!c)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{const v=await source.saveAppHome(draft,reason,c.signal);if(!c.signal.aborted){setSaved(v);setDraft(v);setReason('');setNotice('Настройки главной опубликованы. Изменения появятся при открытии или в течение двух минут онлайн.');}}
  catch(e){if(!c.signal.aborted){if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Не удалось опубликовать.');}}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 return <section className="sb-elite-card p-4 space-y-4" aria-label="Настройки главной и объявления"><h2 className="text-xl font-black">Главная и объявления</h2><p>Меняйте порядок блоков и публикуйте городские объявления без новой версии приложения. Главный баннер, истории, лента и основные переходы остаются доступны. Объявление не отправляет push или письмо.</p>
 {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {!draft?<button className="sb-profile-outline" onClick={()=>setRefresh(x=>x+1)}>Загрузить настройки</button>:<>
 <p className="text-sm">Версия: {saved?.revision??0}. {dirty?'Есть неопубликованные изменения.':''}</p>
 <label className="block">Город<select aria-label="Город" className={field} disabled={busy} value={city} onChange={e=>setCity(e.target.value as CityId)}>{Object.entries(CITIES).map(([k,c])=><option value={k} key={k}>{c.name}</option>)}</select></label>
 <div className="grid gap-3 md:grid-cols-2"><div className="space-y-2"><h3 className="font-bold">Порядок блоков</h3><ol className="space-y-2">{draft.layout[city].map((key,i)=><li className="flex items-center justify-between gap-2 border border-slate-700 rounded-xl p-2" key={key}><span className="min-w-0 break-words">{i+1}. {labels[key]}</span><div className="flex shrink-0 gap-1"><button type="button" className="sb-profile-outline" disabled={busy||i===0} aria-label={'Поднять: '+labels[key]} onClick={()=>move(i,-1)}><ArrowUp size={16}/></button><button type="button" className="sb-profile-outline" disabled={busy||i===homeBlocks.length-1} aria-label={'Опустить: '+labels[key]} onClick={()=>move(i,1)}><ArrowDown size={16}/></button></div></li>)}</ol>
 <button className="sb-profile-outline" disabled={busy} onClick={()=>setDraft({...draft,layout:{...draft.layout,[city]:defaultAppHome.layout[city]}})}>Стандартный порядок</button></div>
 <div className="space-y-2"><h3 className="font-bold">Объявление на главной</h3>{!n?<button className="sb-elite-action" disabled={busy} onClick={()=>setN(newNotice())}>Создать объявление</button>:<>
 <label className="block">Заголовок<input className={field} value={n.title} maxLength={80} disabled={busy} onChange={e=>setN({...n,title:e.target.value})}/></label>
 <label className="block">Сообщение<textarea className={field} value={n.body} maxLength={480} rows={4} disabled={busy} onChange={e=>setN({...n,body:e.target.value})}/></label>
 <label className="block">Тип<select className={field} value={n.kind} disabled={busy} onChange={e=>setN({...n,kind:e.target.value as HomeNotice['kind']})}><option value="info">Информация</option><option value="important">Важное</option></select></label>
 <label className="block">Начало (местное время)<input className={field} type="datetime-local" value={Number.isFinite(n.startsAt)?cityTime(n.startsAt,city):''} disabled={busy} onChange={e=>setN({...n,startsAt:parseCityTime(e.target.value,city)})}/></label>
 <label className="block">Окончание (местное время)<input className={field} type="datetime-local" value={Number.isFinite(n.endsAt)?cityTime(n.endsAt,city):''} disabled={busy} onChange={e=>setN({...n,endsAt:parseCityTime(e.target.value,city)})}/></label>
 <p className="text-xs">Период до 90 дней. По окончании сообщение автоматически скрывается.</p>
 <div className="rounded-xl border border-slate-700 p-3 break-words"><p className="text-xs">Предпросмотр</p><div className="flex gap-2">{n.kind==='info'?<Info size={20} className="shrink-0 text-lime-400"/>:<AlertTriangle size={20} className="shrink-0 text-amber-400"/>}<div className="min-w-0"><strong>{n.title||'Заголовок'}</strong><p className="whitespace-pre-wrap">{n.body||'Сообщение'}</p></div></div></div>
 <button className="sb-profile-outline" disabled={busy} onClick={()=>setN(null)}>Снять объявление</button></>}</div></div>
 <label className="block">Причина изменения<input className={field} maxLength={300} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}/></label>
 <button className="sb-elite-action" disabled={busy||!dirty||!valid||reason.trim().length<5} onClick={()=>void publish()}>{busy?'Публикуем…':'Опубликовать главную'}</button> <button className="sb-profile-outline" disabled={busy||!dirty} onClick={()=>{setDraft(saved);setReason('');}}>Отменить изменения</button> <button className="sb-profile-outline" disabled={dirty||busy} onClick={()=>{setNotice('');setRefresh(n=>n+1);}}>Обновить с сервера</button>
 </>}
 </section>;
}
