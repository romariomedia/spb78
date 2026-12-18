import {useState} from 'react';
import {CheckCircle2,Clock3,LifeBuoy} from 'lucide-react';
import type {RewardItem,BoxFulfillmentReason} from '../lib/types';
import './BoxFulfillmentCard.css';
import {fulfillmentLabels,fulfillmentReasons} from '../lib/boxFulfillment';
export function BoxFulfillmentCard({item,busy,onUpdate,onUsage}:{item:RewardItem;busy:boolean;onUpdate:(action:'received'|'reported',reason?:BoxFulfillmentReason)=>void;onUsage?:(confirmed:boolean)=>void}){
 const [report,setReport]=useState(false),[reason,setReason]=useState<BoxFulfillmentReason>('partner_refused');
 const f=item.fulfillment;if(!f)return null;
 const premium=item.category==='premium',Icon=f.status==='received'?CheckCircle2:f.status==='needs_help'?LifeBuoy:Clock3;
 const status=premium?(f.status==='received'?'Подарочные дни активированы':'Ожидает активации'):fulfillmentLabels[f.status];
 return <div className="sb-elite-card sb-fulfillment-card" data-status={f.status}>
  <div className="sb-fulfillment-header"><Icon size={18}/><strong>{status}</strong></div>
  {f.status==='received'&&<small>Подтверждено {f.actor==='owner'?'вами':f.actor==='admin'?'администратором':'сервисом'} · {new Date(f.updatedAt).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'})}</small>}
  {f.reason&&<p className="text-sm">{fulfillmentReasons[f.reason]}. Обращение сохранено и доступно администратору.</p>}
  {f.message&&<p className="text-sm break-words"><strong>Ответ поддержки:</strong> {f.message}</p>}
  {premium?<p className="text-xs">Подарочные дни активируются в разделе «Промокоды и подарочные дни».</p>:<div className="sb-fulfillment-actions">
   {f.status!=='received'&&<button type="button" className="sb-profile-outline" disabled={busy} onClick={()=>{if(window.confirm('Подтвердите, что подарок действительно получен. Если вы им уже воспользовались, это можно отметить отдельно.')){setReport(false);onUpdate('received');}}}>Подтвердить получение</button>}
   {f.status==='received'&&item.usage&&onUsage&&<div className="sb-fulfillment-actions">
    <strong className="text-sm">{item.usage.confirmed?'Использование отмечено':'Уже воспользовались подарком?'}</strong>
    <p className="text-xs">Отметьте посещение матча, использование скидки, сертификата или экипировки. Это добровольно, не влияет на награды и помогает команде выбирать полезные подарки.</p>
    <button className="sb-profile-outline" type="button" disabled={busy} onClick={()=>{if(window.confirm(item.usage?.confirmed?'Отменить отметку об использовании?':'Подтвердите, что уже воспользовались подарком.'))onUsage(!item.usage?.confirmed);}}>{item.usage.confirmed?'Отменить отметку':'Я воспользовался подарком'}</button>
   </div>}
   {f.status!=='needs_help'&&<button type="button" className="sb-profile-outline w-full" disabled={busy} onClick={()=>setReport(v=>!v)}>{report?'Отменить обращение':'Сообщить о проблеме'}</button>}
   {report&&f.status!=='needs_help'&&<div className="sb-fulfillment-actions"><label className="text-sm">Что произошло?<select className="sb-fulfillment-select" disabled={busy} value={reason} onChange={e=>setReason(e.target.value as BoxFulfillmentReason)}>{Object.entries(fulfillmentReasons).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label><p className="text-xs">Обращение не отменяет награду и не выдаёт новый BOX. Мы проверим ситуацию.</p><button className="sb-elite-action" type="button" disabled={busy} onClick={()=>{setReport(false);onUpdate('reported',reason);}}>Отправить обращение</button></div>}
  </div>}
 </div>;
}
