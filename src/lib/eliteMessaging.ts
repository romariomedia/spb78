import {mergeChatHistoryResult} from '../../shared/chat-cache-policy.js';
import type {AppNotification,ChatCategory,ChatMessage,ChatThread,Training,UserProfile} from './types';
import {SPORTBUDDY_PUBLIC_URL,trainingShareCopy} from '../../shared/share-links.js';

export type ChatListFilter='all'|ChatCategory;
export const CHAT_CATEGORIES:readonly ChatListFilter[]=['all','matches','friends','trainings','events','trainers'];
export function chatCategoryFor(user:Pick<UserProfile,'id'|'friendIds'|'matchIds'|'blockedUserIds'>,thread:ChatThread):ChatCategory|null{
  if(!thread.participantIds?.includes(user.id))return null;
  if(thread.kind==='training')return 'trainings';
  if(thread.kind==='event')return 'events';
  if(!thread.companionId||thread.companionId===user.id||(user.blockedUserIds||[]).includes(thread.companionId))return null;
  if(thread.trainerBookingApproved===true)return 'trainers';
  if((user.friendIds||[]).includes(thread.companionId))return 'friends';
  if((user.matchIds||[]).includes(thread.companionId))return 'matches';
  return null;
}
export function chatThreadInFilter(user:Pick<UserProfile,'id'|'friendIds'|'matchIds'|'blockedUserIds'>,t:ChatThread,filter:ChatListFilter):boolean{
 const category=chatCategoryFor(user,t);if(!category)return false;
 if(filter==='all'||filter===category)return true;
 return ['friends','matches'].includes(filter)&&t.kind!=='training'&&t.kind!=='event'&&
   (filter==='friends'?(user.friendIds||[]):(user.matchIds||[])).includes(t.companionId);
}
export function visibleConversationThreads(user:UserProfile,threads:readonly ChatThread[],filter:ChatListFilter,search:string,users:readonly UserProfile[]):ChatThread[]{
 const profiles=new Map(users.map(u=>[u.id,u]));
 const query=search.trim().toLocaleLowerCase('ru-RU');
 return [...new Map(threads.map(t=>[t.id,t])).values()].filter(t=>{
   if(!chatThreadInFilter(user,t,filter))return false;
   if(!query)return true;
   const companion=profiles.get(t.companionId);
   const text=[t.trainingTitle,t.trainingSport,t.eventTitle,t.eventSport,companion?.name,companion?.sports?.join(' '),...(t.messages||[]).filter(m=>!m.deletedAt).map(m=>m.text)].filter(Boolean).join(' ').toLocaleLowerCase('ru-RU');
   return text.includes(query);
 }).sort((a,b)=>(b.lastMessageAt||0)-(a.lastMessageAt||0));
}
export function threadUnread(thread:ChatThread,uid:string):number{
 const count=thread.unreadCount?.[uid];
 if(typeof count==='number'&&Number.isFinite(count))return Math.max(0,Math.floor(count));
 return (thread.messages||[]).filter(m=>!m.deletedAt&&!m.read&&m.senderId!==uid).length;
}
export function chatReceipt(thread:ChatThread,message:ChatMessage,uid:string):string{
 if(thread.kind==='training'||thread.kind==='event'){
   const others=(thread.participantIds||[]).filter(id=>id!==uid);
   return others.length?`прочитали ${others.filter(id=>Number(thread.readAt?.[id]||0)>=message.timestamp).length}/${others.length}`:'отправлено';
 }
 return Number(thread.readAt?.[thread.companionId]||0)>=message.timestamp?'прочитано':'доставлено';
}
export function trainingInvitation(text:string,trainings:readonly Training[]):Training|null{
 if(!text)return null;
 const links=text.match(/https:\/\/[^\s<>"']+/gi)||[];
 for(const raw of links){
   try{
     const url=new URL(raw);if(url.origin!==SPORTBUDDY_PUBLIC_URL||url.username||url.password)continue;
     const match=/^\/share\/training\/([^/]+)$/.exec(url.pathname);
     if(!match||!match[1])continue;
     const id=decodeURIComponent(match[1]);if(!id||id.length>200||id.includes('/'))continue;
     const training=trainings.find(t=>t.id===id&&(!t.isOfficial||t.officialStatus==='published'||t.officialStatus==='completed'||t.officialStatus==='cancelled'));
     if(training)return training;
   }catch{/* malformed or external link is plain text */}
 }
 return null;
}
export function trainingInvitationText(training:Training):string{
 const payload=trainingShareCopy(training);return payload.text+'\n'+payload.url;
}
export function visibleNotifications(items:readonly AppNotification[],unreadOnly:boolean):AppNotification[]{
 return items.filter(n=>!unreadOnly||!n.read);
}

/** Keep only the server-confirmed message and preserve newer live history. */
export function appendConfirmedMessage(thread:ChatThread,message:ChatMessage):ChatThread{
 const messages=mergeChatHistoryResult(thread.messages||[],[message]);
 const confirmed=messages.find(m=>m.id===message.id)||message;
 if(message.timestamp<Number(thread.lastMessageAt||0))return {...thread,messages};
 return {...thread,messages,lastMessage:confirmed,lastMessageAt:message.timestamp};
}

/** The card is the accessible link; do not repeat the exact canonical URL as raw text. */
export function invitationDisplayText(text:string,training:Training):string{
 const canonical=trainingShareCopy(training).url;
 return text.replace(canonical,'').trim();
}
