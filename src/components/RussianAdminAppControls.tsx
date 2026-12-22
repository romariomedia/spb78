import {useEffect,useRef,useState} from 'react';
import {defaultUiControls,uiControlKeys,type UiControlKey,type UiControls} from '../../shared/app-ui-controls.js';
import type {RussianAdminClient} from '../services/russianAdmin';
const labels:Record<UiControlKey,string>={
 trainers:'Каталог тренеров',recovery:'Восстановление',leisure:'Активный отдых',rinks:'Катки',events:'Афиша в городе',homeEvents:'Афиша и быстрый переход на главной',homePartners:'Витрина партнёров в ленте',homeUpcoming:'Ближайшие тренировки на главной'
};
export function RussianAdminAppControls({source,onExpired,onGuardChange}:{source:RussianAdminClient;onExpired:()=>void;onGuardChange:(v:boolean)=>void}){
 const [saved,setSaved]=useState<UiControls|null>(null),[draft,setDraft]=useState<UiControls|null>(null),[city,setCity]=useState<'spb'|'khb'>('spb'),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[revision,setRevision]=useState(0);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 useEffect(()=>{const c=new AbortController();setError('');setSaved(null);setDraft(null);source.appControls(c.signal).then(v=>{if(!c.signal.aborted){setSaved(v);setDraft(v);}}).catch(e=>{if(!c.signal.aborted){if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Не удалось загрузить настройки.');}});return()=>c.abort();},[source,onExpired,revision]);
 const dirty=!!saved&&!!draft&&JSON.stringify(saved.cities)!==JSON.stringify(draft.cities),guard=dirty||busy;
 useEffect(()=>{onGuardChange(guard);return()=>onGuardChange(false);},[guard,onGuardChange]);
 useEffect(()=>{if(!guard)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[guard]);
 async function publish(){
  if(!draft||!dirty||reason.trim().length<5||lock.current||!window.confirm('Опубликовать видимость витрин для обоих городов? Настройки применятся без обновления APK.'))return;
  const c=life.current;if(!c)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{const v=await source.saveAppControls(draft,reason,c.signal);if(!c.signal.aborted){setSaved(v);setDraft(v);setReason('');setNotice('Настройки опубликованы. Приложения получат изменения при открытии или в течение двух минут онлайн.');}}
  catch(e){if(!c.signal.aborted){if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Не удалось опубликовать настройки.');}}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 return <section className="sb-elite-card p-4 space-y-3" aria-label="Управление витринами приложения"><h2 className="text-xl font-black">Управление приложением</h2><p>Настройте видимость дополнительных разделов отдельно по городам. Это оформление, а не ограничения доступа: тренировки, общение, профиль, жалобы и прямые ссылки работают независимо.</p>
 {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {!draft?<button className="sb-profile-outline" onClick={()=>setRevision(n=>n+1)}>Обновить настройки</button>:<>
 <p className="text-sm">Опубликованная версия: {saved?.revision===0?'стандартная':saved?.revision}. {dirty?'Есть неопубликованные изменения.':''}</p>
 <label className="block">Город<select aria-label="Город" className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3" value={city} disabled={busy} onChange={e=>setCity(e.target.value as 'spb'|'khb')}><option value="spb">Санкт-Петербург</option><option value="khb">Хабаровск</option></select></label>
 <div className="grid gap-2 sm:grid-cols-2">{uiControlKeys.map(key=><label key={key} className="flex items-center justify-between gap-3 rounded-xl border border-slate-700 p-3"><span>{labels[key]}</span><input type="checkbox" checked={draft.cities[city][key]} disabled={busy} onChange={e=>setDraft({...draft,cities:{...draft.cities,[city]:{...draft.cities[city],[key]:e.target.checked}}})}/></label>)}</div>
 <p className="text-sm">Если скрыта афиша города, её быстрый переход на главной также скрывается. Открытые страницы и бронирования не удаляются.</p>
 <button className="sb-profile-outline" disabled={busy} onClick={()=>setDraft({...draft,cities:{...draft.cities,[city]:{...defaultUiControls.cities[city]}}})}>Стандартные настройки города</button> <button className="sb-profile-outline" disabled={busy||!dirty} onClick={()=>{setDraft(saved);setReason('');}}>Отменить изменения</button>
 <label className="block">Причина изменения<input value={reason} maxLength={300} disabled={busy} onChange={e=>setReason(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3"/></label>
 <button className="sb-elite-action" disabled={busy||!dirty||reason.trim().length<5} onClick={()=>void publish()}>{busy?'Публикуем…':'Опубликовать настройки'}</button> <button className="sb-profile-outline" disabled={busy||dirty} onClick={()=>{setNotice('');setRevision(n=>n+1);}}>Обновить с сервера</button>
 </>}
 </section>;
}
