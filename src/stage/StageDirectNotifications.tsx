import type {RussianNativePush} from '../services/russianNativePush';
import {StageNotificationPreferences} from './StageNotificationPreferences';
import {Settings2} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {EliteNotificationsView} from '../components/EliteNotificationsView';
import type {AppNotification} from '../lib/types';
import type {RussianModules} from '../services/russianModules';
import {useStageVisibleRefresh} from './useStageVisibleRefresh';
type Item=Awaited<ReturnType<RussianModules['messaging']['notifications']>>[number];
const labels={friend_request:'Новая заявка в друзья',friend_accepted:'Заявка принята',match:'Взаимная симпатия'};
export function StageDirectNotifications({modules,onUnread,nativePush}:{modules:RussianModules;nativePush:RussianNativePush;onUnread?:(n:number)=>void}){
 const [settingsOpen,setSettingsOpen]=useState(false);
 const [items,setItems]=useState<Item[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[loaded,setLoaded]=useState(false);
 const life=useRef<AbortController|null>(null),lock=useRef(false),revision=useRef(0),notify=useRef(onUnread);notify.current=onUnread;
 function apply(rows:Item[]){setItems(rows);notify.current?.(rows.filter(n=>!n.readAt).length);setLoaded(true);}
 useEffect(()=>{const c=new AbortController();life.current=c;void act([]);return()=>{c.abort();life.current=null;lock.current=false;};},[modules]);
 async function act(ids:string[]){const c=life.current;if(!c||lock.current)return;revision.current++;lock.current=true;setBusy(true);setError('');try{
  for(const id of ids){const readAt=await modules.messaging.readNotification(id,c.signal);if(c.signal.aborted)return;setItems(old=>old.map(n=>n.id===id?{...n,readAt}:n));}
  const rows=await modules.messaging.notifications(c.signal);if(!c.signal.aborted)apply(rows);
 }catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Не удалось обновить уведомления.');}finally{if(!c.signal.aborted){lock.current=false;setBusy(false);}}}
 useStageVisibleRefresh(true,modules.scopeKey+':notifications',15000,async s=>{if(lock.current)return;const r=revision.current;try{const rows=await modules.messaging.notifications(s);if(!s.aborted&&!lock.current&&revision.current===r){apply(rows);setError('');}}catch{if(!s.aborted&&revision.current===r)setError('Не удалось обновить уведомления.');}});
 useEffect(()=>{if(loaded)notify.current?.(items.filter(n=>!n.readAt).length);},[items,loaded]);
 const display:AppNotification[]=items.map(n=>({id:n.id,title:labels[n.kind],message:n.kind==='match'?'Вы на одной волне! Откройте раздел «Совпадения».':n.kind==='friend_request'?'Откройте раздел «Друзья», чтобы ответить на заявку.':'Заявка в друзья принята.',type:n.kind,time:new Date(n.createdAt).toLocaleString('ru-RU'),read:!!n.readAt}));
 return <section className="space-y-3"><h2 className="sb-elite-heading">УВЕДОМЛЕНИЯ</h2>{error&&<p role="alert">{error}</p>}<div className="flex gap-2"><button disabled={busy} onClick={()=>void act([])}>Обновить</button><button type="button" className="sb-profile-outline" aria-expanded={settingsOpen} onClick={()=>setSettingsOpen(v=>!v)}><Settings2 size={17}/> Настройки</button></div>{settingsOpen&&<StageNotificationPreferences modules={modules} nativePush={nativePush}/>}{!loaded?<p role="status">{error?'Список уведомлений пока недоступен. Нажмите «Обновить».':'Загружаем уведомления…'}</p>:<EliteNotificationsView items={display} offline={!!error} disabled={busy} onRead={n=>void act(n.read?[]:[n.id])} onReadAll={()=>void act(items.filter(n=>!n.readAt).map(n=>n.id))} historyNote="До 100 последних уведомлений о друзьях и совпадениях. Push зависят от разрешений и доступности сети."/>}</section>;
}
