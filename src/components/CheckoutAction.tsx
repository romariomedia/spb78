import {useEffect,useRef,useState} from 'react';
import {type CheckoutHandoff} from '../../shared/checkout-handoff.js';
import {openCheckoutBrowser} from '../services/checkoutBrowser';

type Props={label:string;amountRub:number;disabled?:boolean;prepare:(requestId:string,signal:AbortSignal)=>Promise<CheckoutHandoff>;onReturn?:()=>void};
// No payment is made here; the browser is opened only after the user sees the
// server-confirmed amount. No token, order link or success is persisted locally.
export function CheckoutAction({label,amountRub,disabled=false,prepare,onReturn}:Props){
 const [order,setOrder]=useState<CheckoutHandoff|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[opened,setOpened]=useState(false);
 const request=useRef<string|null>(null),flight=useRef<AbortController|null>(null),opening=useRef(false);
 useEffect(()=>()=>{flight.current?.abort();},[]);
 async function start(){
  if(disabled||flight.current)return;
  const c=new AbortController();flight.current=c;setBusy(true);setError('');setOpened(false);
  try{
   const next=await prepare(request.current??=crypto.randomUUID(),c.signal);
   if(!c.signal.aborted)setOrder(next);
  }catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Не удалось подготовить оплату.');}
  finally{if(flight.current===c)flight.current=null;if(!c.signal.aborted)setBusy(false);}
 }
 async function open(){
  if(!order||disabled||opening.current)return;
  if(Date.parse(order.expiresAt)<=Date.now()){setError('Срок ссылки истёк. Обновите тариф и создайте новый счёт.');setOrder(null);request.current=null;return;}
  opening.current=true;setError('');
  try{await openCheckoutBrowser(order.url);setOpened(true);}catch(e){setError(e instanceof Error?e.message:'Не удалось открыть оплату.');}finally{opening.current=false;}
 }
 return <div className="space-y-2 min-w-0">
  {!order?<button type="button" className="sb-elite-action" disabled={disabled||busy} onClick={()=>void start()}>{busy?'Подготавливаем…':label}</button>:<>
   <p className="text-sm break-words">К оплате: {order.amountRub.toLocaleString('ru-RU')} ₽. Подписка будет активирована только после подтверждения платежа.</p>
   <button type="button" className="sb-elite-action" disabled={disabled||order.amountRub!==amountRub} onClick={()=>void open()}>Открыть страницу оплаты</button>
   <button type="button" className="sb-profile-outline" disabled={busy} onClick={()=>{setOrder(null);setOpened(false);setError('');}}>Назад</button>
   {opened&&<><p className="text-xs">После оплаты вернитесь в приложение и обновите статус.</p>{onReturn&&<button type="button" className="sb-profile-outline" onClick={onReturn}>Обновить статус</button>}</>}
  </>}
  {error&&<p role="alert" className="text-xs break-words">{error}</p>}
 </div>;
}
