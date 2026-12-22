import {useEffect,useRef,useState} from 'react';
import type {NpdReceiptRow,RussianAdminClient} from '../services/russianAdmin';
const money=(n:number)=>new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB'}).format(n/100);
const date=(v:string)=>new Date(v).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'});
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
export function RussianAdminNpdRegistry({source,onExpired,onGuardChange}:{source:RussianAdminClient;onExpired:()=>void;onGuardChange:(blocked:boolean)=>void}){
 const [filter,setFilter]=useState<'attention'|'all'|'recorded'>('attention'),[cursor,setCursor]=useState<string|null>(null),[rev,setRev]=useState(0);
 const [data,setData]=useState<Awaited<ReturnType<RussianAdminClient['npdReceipts']>>|null>(null),[selected,setSelected]=useState<NpdReceiptRow|null>(null);
 const [reference,setReference]=useState(''),[delivered,setDelivered]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 useEffect(()=>{onGuardChange(!!selected||busy);return()=>onGuardChange(false);},[selected,busy,onGuardChange]);
 function fail(e:unknown){if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Реестр недоступен.');}
 useEffect(()=>{const c=new AbortController();setData(null);setError('');source.npdReceipts({filter,cursor},c.signal).then(p=>{if(!c.signal.aborted)setData(p);}).catch(e=>{if(!c.signal.aborted)fail(e);});return()=>c.abort();},[source,filter,cursor,rev]);
 const valid=/^[A-Za-z0-9_-]{6,128}$/.test(reference.trim());
 async function save(){
  const c=life.current;if(!c||!selected||!valid||lock.current||!window.confirm('Подтвердить только фактический документ НПД и указанный статус передачи? Это не создаёт чек в ФНС.'))return;
  lock.current=true;setBusy(true);setError('');setNotice('');
  try{await source.recordNpdReceipt({id:selected.id,revision:selected.receipt?.revision??0,reference:reference.trim(),delivered,confirmed:true},c.signal);
   if(!c.signal.aborted){setSelected(null);setNotice('Подтверждение внесено в журнал.');setCursor(null);setRev(x=>x+1);}
  }catch(e){if(!c.signal.aborted)fail(e);}finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 return <section aria-label="Реестр платежей и чеков НПД" className="space-y-3 rounded-xl border border-slate-700 p-3">
  <h3 className="font-bold text-lg">Платежи и чеки НПД</h3>
  <p className="text-xs text-slate-300">Только подтверждённые боевые операции. Тестовые платежи исключены. Фиксация номера чека или документа корректировки не формирует чек в ФНС и не отправляет его покупателю. Автоматический партнёр НПД пока не подключён.</p>
  <div className="flex flex-wrap gap-2"><select aria-label="Фильтр чеков НПД" className={field} disabled={busy||!!selected} value={filter} onChange={e=>{setFilter(e.target.value as typeof filter);setCursor(null);}}><option value="attention">Нужен чек или подтверждение отправки</option><option value="recorded">Отправка отмечена</option><option value="all">Все операции</option></select>
   <button className="sb-profile-outline" disabled={busy||!!selected} onClick={()=>setRev(x=>x+1)}>Обновить реестр</button></div>
  {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
  {selected&&<article className="rounded-xl border border-lime-300/30 p-3 space-y-2"><strong>{selected.kind==='refund'?'Корректировка после возврата':'Чек из «Мой налог»'} · {money(selected.amountKopecks)}</strong>
   <label className="block text-xs">Номер документа<input className={field} maxLength={128} value={reference} disabled={busy} onChange={e=>setReference(e.target.value)}/></label>
   <label className="flex gap-2 text-sm"><input type="checkbox" checked={delivered} disabled={busy} onChange={e=>setDelivered(e.target.checked)}/>Подтверждаю, что документ уже передан покупателю</label>
   <button className="sb-elite-action" disabled={busy||!valid} onClick={()=>void save()}>Записать подтверждение</button>
   <button className="sb-profile-outline" disabled={busy} onClick={()=>setSelected(null)}>Отмена</button>
  </article>}
  {!data&&!error?<p role="status">Загрузка реестра…</p>:data?.items.length===0?<p>Нет операций с выбранным статусом.</p>:data?.items.map(r=><article key={r.id} className="rounded-xl border border-slate-700 p-3 space-y-2">
   <strong>{r.kind==='refund'?'Возврат':'Оплата'} · {r.product==='premium'?'Premium':'Бизнес'} · {money(r.amountKopecks)}</strong>
   <p className="text-xs text-slate-300">{r.provider==='yookassa'?'ЮKassa':r.provider==='robokassa'?'Robokassa':'Банковский перевод'} · {r.buyer==='individual'?'Физлицо':'Организация / ИП'} · {date(r.occurredAt)} МСК</p>
   <p className="text-xs break-all">Операция: {r.operationId}</p>{r.parentFactId&&<p className="text-xs break-all">Исходная оплата: {r.parentFactId}</p>}
   <p className="text-sm">{r.receipt?.delivered?'Передача подтверждена администратором':r.receipt?'Документ записан, передача не подтверждена':r.kind==='refund'?'Требуется корректировка чека':'Требуется чек НПД'}</p>
   {r.receipt&&<p className="text-xs break-all">Документ: {r.receipt.reference} · {date(r.receipt.recordedAt)} · версия {r.receipt.revision}</p>}
   {!r.receipt?.delivered&&<button className="sb-profile-outline" disabled={busy||!!selected} onClick={()=>{setSelected(r);setReference(r.receipt?.reference??'');setDelivered(false);setError('');setNotice('');}}>Зафиксировать документ</button>}
  </article>)}
  <div className="flex gap-2">{cursor&&<button className="sb-profile-outline" disabled={busy||!!selected} onClick={()=>setCursor(null)}>В начало</button>}{data?.nextCursor&&<button className="sb-profile-outline" disabled={busy||!!selected} onClick={()=>setCursor(data.nextCursor)}>Далее</button>}</div>
 </section>;
}
