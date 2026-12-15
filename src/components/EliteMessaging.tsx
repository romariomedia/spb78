import {useState,type ReactNode} from 'react';
import {ArrowRight,Bell,Dumbbell,Heart,Inbox,MessageCircle,Settings2,Ticket,UserCheck,Gift} from 'lucide-react';
import type {AppNotification} from '../lib/types';
import {visibleNotifications} from '../lib/eliteMessaging';
import {NotificationSettings} from './NotificationSettings';
export {EliteChatsHeader,EliteChatPaywall,EliteChatList,EliteChatConversation} from './EliteChatViews';
const notificationIcon=(type:AppNotification['type'])=>type==='message'?MessageCircle:type==='friend_request'||type==='friend_accepted'?UserCheck:type==='match'?Heart:type.startsWith('training')||type==='checkin'?Dumbbell:type.startsWith('event')?Ticket:type==='reward'?Gift:Bell;
export function EliteNotifications({items,offline,onRead,onReadAll,settings,ownerId,settingsContent}:{items:AppNotification[];offline:boolean;onRead:(n:AppNotification)=>void;onReadAll:()=>void;settings?:boolean;ownerId?:string;settingsContent?:ReactNode}){
 const [tab,setTab]=useState<'inbox'|'settings'>('inbox'),[unreadOnly,setUnreadOnly]=useState(false);
 const unread=items.filter(n=>!n.read).length;
 return <div className="sb-notifications"><nav className="sb-elite-segments" aria-label="Центр уведомлений"><button type="button" aria-pressed={tab==='inbox'} onClick={()=>setTab('inbox')}><Inbox size={16}/>Входящие</button>{settings&&<button type="button" aria-pressed={tab==='settings'} onClick={()=>setTab('settings')}><Settings2 size={16}/>Настройки</button>}</nav>
 {tab==='settings'&&settings?(settingsContent??<NotificationSettings key={ownerId}/>):<>
 {offline&&<p role="status" className="sb-chat-note">Связь с уведомлениями потеряна. Пробуем восстановить…</p>}
 <div className="sb-notification-summary"><span>Входящие <strong>{items.length}</strong></span>{unread>0&&<button type="button" onClick={onReadAll}>Прочитать все</button>}</div>
 <div className="sb-chat-filters" aria-label="Фильтр уведомлений"><button type="button" aria-pressed={!unreadOnly} onClick={()=>setUnreadOnly(false)}>Все</button><button type="button" aria-pressed={unreadOnly} onClick={()=>setUnreadOnly(true)}>Непрочитанные {unread>0&&<span>{unread}</span>}</button></div>
 <div className="sb-notification-list">{visibleNotifications(items,unreadOnly).map(n=>{const Icon=notificationIcon(n.type);return <button type="button" key={n.id} className={'sb-elite-card sb-notification-row'+(!n.read?' is-unread':'')} onClick={()=>onRead(n)}><span className="sb-notification-icon" style={{position:"relative",overflow:"visible"}}><img src="/notification-brand-v1.png" alt="" width={40} height={40} style={{width:"100%",height:"100%",objectFit:"contain",borderRadius:8}}/><span aria-hidden="true" style={{position:"absolute",right:-3,bottom:-3,display:"grid",placeItems:"center",width:19,height:19,borderRadius:"50%",background:"#121710",color:"#b5f34a",border:"1px solid #53633a"}}><Icon size={12}/></span></span><span className="sb-notification-copy"><strong>{n.title}</strong><small>{n.time}</small><p>{n.message}</p>{n.link&&<b>Открыть <ArrowRight size={14}/></b>}</span>{!n.read&&<span className="sb-notification-dot" aria-label="Непрочитанное"/>}</button>})}</div>
 {!visibleNotifications(items,unreadOnly).length&&<div className="sb-elite-card sb-chat-empty"><Bell size={30}/><h2 className="sb-elite-heading">{unreadOnly?'Всё прочитано':'Пока тихо'}</h2><p>Новые сообщения, заявки и приглашения появятся здесь.</p></div>}
 <p className="sb-chat-note">Серверная история: до 100 уведомлений за 30 дней. Push зависят от разрешений и доступности сети.</p>
 </>}</div>;
}
