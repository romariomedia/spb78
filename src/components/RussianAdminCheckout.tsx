import {useEffect,useRef,useState} from 'react';
import type {RussianAdminClient} from '../services/russianAdmin';
type State=Awaited<ReturnType<RussianAdminClient['checkoutSettings']>>;
export function RussianAdminCheckout({source,onExpired,disabled}:{source:RussianAdminClient;onExpired:()=>void;disabled:boolean}){
 const [state,setState]=useState<State|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;setState(null);setError('');source.checkoutSettings(c.signal).then(v=>{if(!c.signal.aborted)setState(v);}).catch(()=>{if(!c.signal.aborted){if(!source.getSession())onExpired();else setError('Не удалось проверить доступность оплаты.');}});return()=>{c.abort();life.current=null;};},[source,onExpired,revision]);
 async function switchFlag(key:'premium'|'business'){
  const c=life.current;if(!state||!c||lock.current||disabled||(!state[key]&&!state.providerReady))return;
  const enable=!state[key],label=key==='premium'?'Premium':'бизнес-размещений';
  if(!window.confirm((enable?'Разрешить':'Остановить')+' новые платежи для '+label+'?'))return;
  lock.current=true;setBusy(true);setError('');
  try{const next=await source.saveCheckoutSettings({revision:state.revision,premium:key==='premium'?enable:state.premium,business:key==='business'?enable:state.business},c.signal);if(!c.signal.aborted)setState(next);}
  catch{if(!c.signal.aborted){if(!source.getSession())onExpired();else{setState(null);setError('Не удалось подтвердить изменение. Обновите статус перед повтором.');}}}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 return <div className="sb-elite-card p-3 space-y-3" aria-label="Онлайн-оплата">
  <h3 className="font-bold">Онлайн-оплата</h3>
  <p className="text-sm">{state?.providerReady?'Платёжный шлюз подтвердил готовность.':'Платёжный шлюз не готов. Новые платежи заблокированы.'}</p>
  {state&&(['premium','business'] as const).map(key=><div key={key} className="flex flex-wrap gap-2 items-center justify-between"><span>{key==='premium'?'Premium':'Бизнес-размещения'} · {state[key]&&state.providerReady?'разрешено после запуска':'отключено'}</span><button type="button" className="sb-profile-outline" disabled={disabled||busy||(!state[key]&&!state.providerReady)} onClick={()=>void switchFlag(key)}>{state[key]?'Остановить':'Разрешить оплату'}</button></div>)}
  <p className="text-xs">Остановка новых платежей не отменяет оплаченное. До завершения бета-периода покупка недоступна.</p>
  <button type="button" className="sb-profile-outline" disabled={busy} onClick={()=>setRevision(x=>x+1)}>Проверить шлюз</button>
  {error&&<p role="alert" className="text-rose-300">{error}</p>}
 </div>;
}
