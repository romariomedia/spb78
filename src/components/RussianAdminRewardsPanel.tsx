import {useEffect,useRef,useState} from 'react';
import type {RussianAdminClient,RewardCategory,VerificationStatus,ClaimType,VerificationRow,ReviewOperation} from '../services/russianAdmin';
type Props={source:RussianAdminClient;onExpired:()=>void};
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
const labels:Record<RewardCategory,string>={ticket:'Билет',gear:'Экипировка',coupon:'Скидка',premium:'Дни Premium',certificate:'Сертификат'};
export function RussianAdminRewardsPanel({source,onExpired}:Props){
 const [data,setData]=useState<Awaited<ReturnType<RussianAdminClient['rewardsState']>>|null>(null),[rev,setRev]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [tier,setTier]=useState(7),[category,setCategory]=useState<RewardCategory>('premium'),[title,setTitle]=useState(''),[description,setDescription]=useState(''),[location,setLocation]=useState(''),[days,setDays]=useState(5),[confirmed,setConfirmed]=useState(false);
 const [owner,setOwner]=useState(''),[promoTitle,setPromoTitle]=useState(''),[promoDays,setPromoDays]=useState(7);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 const fail=(e:unknown)=>{if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Ошибка операции.');};
 useEffect(()=>{let live=true;const c=new AbortController();setData(null);source.rewardsState(c.signal).then(r=>{if(live)setData(r);}).catch(e=>{if(live)fail(e);});return()=>{live=false;c.abort();};},[source,rev]);
 async function act(fn:(s:AbortSignal)=>Promise<string>){
  const c=life.current;if(!c||lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{const message=await fn(c.signal);if(!c.signal.aborted){setNotice(message);setRev(x=>x+1);}}
  catch(e){if(!c.signal.aborted)fail(e);}finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 return <section className="sb-elite-card p-4 space-y-4"><h2 className="text-xl font-black">Награды и BOX</h2>
  {error&&<p role="alert" className="text-rose-300">{error}</p>}{notice&&<p role="status" className="text-lime-300 break-all">{notice}</p>}
  <button className="sb-profile-outline" disabled={busy} onClick={()=>setRev(x=>x+1)}>Обновить</button>
  {data&&<div className="space-y-2"><p>BOX: {data.enabled?'разрешён настройкой':'отключён'} · выдача не ранее 1 января 2027</p>
   <div className="grid grid-cols-3 gap-2">{data.stock.map(x=><div key={x.tier} className="rounded-xl border border-slate-700 p-2"><strong>{x.tier} тренировок</strong><p className="text-sm">Остаток: {x.available} / {x.total}</p></div>)}</div>
   <button className="sb-profile-outline" disabled={busy} onClick={()=>{if(window.confirm('Изменить доступность BOX?'))void act(async s=>{await source.setBoxEnabled(!data.enabled,s);return 'Настройка сохранена.';});}}>{data.enabled?'Отключить':'Разрешить'} BOX</button></div>}
  <h3 className="font-bold">Добавить одну награду</h3><fieldset disabled={busy} className="space-y-2"><select className={field} value={tier} onChange={e=>setTier(Number(e.target.value))}>{[7,14,28].map(x=><option key={x} value={x}>{x} тренировок</option>)}</select><select className={field} value={category} onChange={e=>{setCategory(e.target.value as RewardCategory);setConfirmed(false);}}>{Object.entries(labels).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select>
   <input className={field} maxLength={160} placeholder="Название" value={title} onChange={e=>{setTitle(e.target.value);setConfirmed(false);}}/><textarea className={field} maxLength={600} placeholder="Условия получения" value={description} onChange={e=>{setDescription(e.target.value);setConfirmed(false);}}/><input className={field} maxLength={160} placeholder="Место получения" value={location} onChange={e=>{setLocation(e.target.value);setConfirmed(false);}}/>
   {category==='premium'&&<label>Дней Premium<input className={field} type="number" min={1} max={365} value={days} onChange={e=>{setDays(Number(e.target.value));setConfirmed(false);}}/></label>}
   <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Подтверждаю наличие одной награды и возможность её выдачи.</label></fieldset>
  <button className="sb-elite-action" disabled={busy||!confirmed||!title.trim()||!description.trim()||!location.trim()} onClick={()=>void act(async s=>{const r=await source.addStock({tier,category,title,description,location,premiumDays:days,confirmedAvailable:confirmed},s);if(!s.aborted)setConfirmed(false);return (r.created?'Награда добавлена: ':'Награда уже учтена: ')+r.id;})}>Добавить награду</button>
  <h3 className="font-bold">Именной промокод</h3><fieldset className="space-y-2" disabled={busy}><input className={field} placeholder="ID аккаунта" maxLength={128} value={owner} onChange={e=>setOwner(e.target.value)}/><input className={field} placeholder="Назначение промокода" maxLength={160} value={promoTitle} onChange={e=>setPromoTitle(e.target.value)}/><label>Дней Premium<input className={field} type="number" min={1} max={365} value={promoDays} onChange={e=>setPromoDays(Number(e.target.value))}/></label></fieldset>
  <button className="sb-elite-action" disabled={busy||!owner.trim()||!promoTitle.trim()} onClick={()=>{if(window.confirm('Выдать именной промокод указанному аккаунту?'))void act(async s=>{const r=await source.issuePromo({userId:owner.trim(),days:promoDays,title:promoTitle},s);return 'Промокод: '+r.code;});}}>Выдать промокод</button>
 </section>;
}
export function RussianAdminVerificationPanel({source,onExpired}:Props){
 const [status,setStatus]=useState<VerificationStatus>('pending'),[claimType,setClaimType]=useState<ClaimType>('all'),[cursor,setCursor]=useState<string|null>(null),[rev,setRev]=useState(0);
 const [page,setPage]=useState<Awaited<ReturnType<RussianAdminClient['verificationQueue']>>|null>(null),[selected,setSelected]=useState<VerificationRow|null>(null),[note,setNote]=useState(''),[level,setLevel]=useState<'start'|'pro'>('start'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[preview,setPreview]=useState<string|null>(null);
 const life=useRef<AbortController|null>(null),lock=useRef(false),previewRef=useRef<string|null>(null);
 function closePreview(){if(previewRef.current)URL.revokeObjectURL(previewRef.current);previewRef.current=null;setPreview(null);}
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;if(previewRef.current)URL.revokeObjectURL(previewRef.current);previewRef.current=null;};},[source]);
 const fail=(e:unknown)=>{if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Ошибка проверки.');};
 useEffect(()=>{const c=new AbortController();let live=true;closePreview();setSelected(null);setPage(null);source.verificationQueue({status,claimType,cursor},c.signal).then(r=>{if(live)setPage(r);}).catch(e=>{if(live)fail(e);});return()=>{live=false;c.abort();};},[source,status,claimType,cursor,rev]);
 async function act(fn:(s:AbortSignal)=>Promise<void>){const c=life.current;if(!c||lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn(c.signal);}catch(e){if(!c.signal.aborted)fail(e);}finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}}
 function review(operation:ReviewOperation){if(!selected||!window.confirm('Подтвердить решение по заявке?'))return;const row=selected;void act(async s=>{await source.review(row,operation,note,level,s);if(!s.aborted){closePreview();setSelected(null);setRev(x=>x+1);}});}
 return <section className="sb-elite-card p-4 space-y-3"><h2 className="text-xl font-black">Верификация СПОРТИВНОГО ID</h2>
  {error&&<p role="alert" className="text-rose-300">{error}</p>}<fieldset disabled={busy} className="grid grid-cols-2 gap-2"><select className={field} value={status} onChange={e=>{setCursor(null);setStatus(e.target.value as VerificationStatus);}}>{(['pending','approved','rejected','revoked','cancelled','all'] as const).map((v,i)=><option key={v} value={v}>{['На проверке','Одобрено','Отклонено','Отозвано','Отменено','Все'][i]}</option>)}</select><select className={field} value={claimType} onChange={e=>{setCursor(null);setClaimType(e.target.value as ClaimType);}}>{(['all','rank','achievement','trainer'] as const).map((v,i)=><option key={v} value={v}>{['Все типы','Разряды','Достижения','Тренеры'][i]}</option>)}</select></fieldset>
  <button className="sb-profile-outline" disabled={busy} onClick={()=>setRev(x=>x+1)}>Обновить очередь</button>
  {page?.requests.length===0&&<p>Заявок на этой странице нет.</p>}
  {page?.requests.map(r=><article key={r.userId+':'+r.id} className="rounded-xl border border-slate-700 p-3"><strong>{r.userName}</strong><p className="text-sm">{r.title||r.claimType} · {r.sport}</p><p className="text-xs">{r.status} · {new Date(r.createdAt).toLocaleDateString('ru-RU')}</p><button className="sb-profile-outline" disabled={busy} onClick={()=>{closePreview();setSelected(r);setNote('');setLevel(r.trainerLevel==='pro'?'pro':'start');}}>Открыть заявку</button></article>)}
  {selected&&<article className="rounded-xl border border-lime-300/30 p-3 space-y-2"><h3 className="font-bold">{selected.userName} · {selected.title||selected.claimType}</h3><p className="text-sm whitespace-pre-wrap">{selected.note}</p>{selected.officialUrl&&<p className="text-xs break-all">Указанный источник: {selected.officialUrl}</p>}<p className="text-xs">Материалов: {selected.evidenceIds.length}</p>
   {selected.evidenceIds.map((id,i)=><button key={id} className="sb-profile-outline" disabled={busy} onClick={()=>void act(async s=>{const b=await source.evidence(selected,id,s);if(!s.aborted){closePreview();const u=URL.createObjectURL(b);previewRef.current=u;setPreview(u);}})}>Материал {i+1}</button>)}
   {preview&&<div><img className="max-h-96 object-contain" src={preview} alt="Закрытый материал заявки"/><button className="sb-profile-outline" onClick={closePreview}>Закрыть материал</button></div>}
   {selected.claimType==='trainer'&&<select className={field} disabled={busy} value={level} onChange={e=>setLevel(e.target.value as 'start'|'pro')}><option value="start">Start</option><option value="pro">Pro</option></select>}
   <textarea className={field} disabled={busy} maxLength={800} placeholder="Комментарий решения" value={note} onChange={e=>setNote(e.target.value)}/>
   {selected.status==='pending'&&<div className="flex gap-2"><button className="sb-elite-action" disabled={busy} onClick={()=>review('approve')}>Одобрить</button><button className="sb-profile-outline" disabled={busy||note.trim().length<3} onClick={()=>review('reject')}>Отклонить</button></div>}
   {selected.status==='approved'&&<div className="flex flex-wrap gap-2"><button className="sb-profile-outline" disabled={busy||note.trim().length<3} onClick={()=>review('revoke')}>Отозвать</button>{selected.claimType==='trainer'&&<button className="sb-profile-outline" disabled={busy||note.trim().length<10} onClick={()=>review('setTrainerLevel')}>Изменить уровень</button>}</div>}
   <button className="sb-profile-outline" disabled={busy} onClick={()=>{closePreview();setSelected(null);}}>Закрыть заявку</button></article>}
  <div className="flex gap-2">{cursor&&<button className="sb-profile-outline" disabled={busy} onClick={()=>setCursor(null)}>В начало</button>}{page?.nextCursor&&<button className="sb-profile-outline" disabled={busy} onClick={()=>setCursor(page.nextCursor)}>Следующая страница</button>}</div>
 </section>;
}
