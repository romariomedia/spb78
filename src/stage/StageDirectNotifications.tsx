import {useEffect,useRef,useState} from 'react';
import type {RussianModules} from '../services/russianModules';
type Item=Awaited<ReturnType<RussianModules['messaging']['notifications']>>[number];
const labels={friend_request:'Новая заявка в друзья',friend_accepted:'Заявка принята',match:'Взаимная симпатия'};
export function StageDirectNotifications({modules,name}:{modules:RussianModules;name:(id:string)=>string}){
 const [items,setItems]=useState<Item[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;setItems([]);setError('');setBusy(true);lock.current=true;modules.messaging.notifications(c.signal).then(r=>{if(!c.signal.aborted)setItems(r);}).catch(e=>{if(!c.signal.aborted)setError(e instanceof Error?e.message:'Не удалось загрузить уведомления.');}).finally(()=>{if(!c.signal.aborted){lock.current=false;setBusy(false);}});return()=>{c.abort();life.current=null;lock.current=false;};},[modules]);
 async function act(id?:string){const c=life.current;if(!c||lock.current)return;lock.current=true;setBusy(true);setError('');try{if(id)await modules.messaging.readNotification(id,c.signal);const r=await modules.messaging.notifications(c.signal);if(!c.signal.aborted)setItems(r);}catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Не удалось обновить уведомления.');}finally{if(!c.signal.aborted){lock.current=false;setBusy(false);}}}
 return <details><summary>Уведомления · {items.filter(n=>!n.readAt).length} новых</summary>{error&&<p role="alert">{error}</p>}<button disabled={busy} onClick={()=>void act()}>Обновить уведомления</button>{!busy&&!items.length&&<p>Нет уведомлений.</p>}{items.map(n=><article className="post" key={n.id}><b>{labels[n.kind]}</b><p>{name(n.actorId)} · {new Date(n.createdAt).toLocaleString('ru-RU')}</p>{!n.readAt&&<button disabled={busy} onClick={()=>void act(n.id)}>Прочитано</button>}</article>)}</details>;
}
