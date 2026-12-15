import {useEffect,useRef,useState} from 'react';
import type {RussianModules} from '../services/russianModules';
import type {ComplaintInput} from '../services/russianComplaints';
const reasons:ReadonlyArray<readonly [ComplaintInput['reason'],string]>=[['unsafe','Небезопасное поведение'],['harassment','Оскорбления / давление'],['spam','Спам'],['fake','Поддельный профиль'],['other','Другое']];
export function StageDirectReport({modules,target,chatId,initialOpen=false}:{modules:RussianModules;target:string;chatId:string;initialOpen?:boolean}){
 const [open,setOpen]=useState(initialOpen),[reason,setReason]=useState<ComplaintInput['reason']>('harassment'),[details,setDetails]=useState(''),[busy,setBusy]=useState(false),[sent,setSent]=useState(false),[error,setError]=useState('');
 const live=useRef(false),lock=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 async function submit(){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await modules.complaint({targetUserId:target,chatId,reason,details});if(live.current){setSent(true);setOpen(false);setDetails('');}}catch(e){if(live.current)setError(e instanceof Error?e.message:'Не удалось отправить жалобу.');}finally{lock.current=false;if(live.current)setBusy(false);}}
 return <div>{sent?<p role="status">Жалоба передана модератору.</p>:open?<div className="space-y-2"><p className="muted">Модератор получит до пяти последних сообщений диалога и ваш комментарий.</p><label>Причина<select disabled={busy} value={reason} onChange={e=>setReason(e.target.value as ComplaintInput['reason'])}>{reasons.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><textarea aria-label="Комментарий к жалобе" maxLength={800} disabled={busy} value={details} onChange={e=>setDetails(e.target.value)}/>{error&&<p role="alert">{error}</p>}<button disabled={busy} onClick={()=>void submit()}>{busy?'Отправка…':'Отправить жалобу'}</button><button disabled={busy} onClick={()=>{setOpen(false);setError('');}}>Отмена</button></div>:<button onClick={()=>setOpen(true)}>Пожаловаться на диалог</button>}</div>;
}
