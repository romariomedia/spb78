import {createRussianSessionTransport} from './russianSessionTransport';
import {object,string,identifier,prefixed,boolean,count,number,timestamp,nullableDate,array,invalidSocial,type RussianClientOptions} from './russianSocialValues';
const chatId=(v:unknown)=>prefixed(v,'direct'),messageId=(v:unknown)=>prefixed(v,'dm');
function message(v:unknown,uid:string,target?:string){
 const r=object(v),senderId=identifier(r.senderId),deletedAt=nullableDate(r.deletedAt);
 if(target&&senderId!==uid&&senderId!==target||deletedAt&&r.text!==null||!deletedAt&&r.text===null)throw invalidSocial();
 return {id:messageId(r.id),senderId,text:deletedAt?null:string(r.text,2000),createdAt:timestamp(r.createdAt),deletedAt,readAt:nullableDate(r.readAt),replyToId:r.replyToId===null?null:messageId(r.replyToId)};
}
export type RussianNotificationPreferences={messages:boolean;friends:boolean;trainings:boolean;rewards:boolean;quiet:boolean;quietStart:number;quietEnd:number};
function notificationSettings(v:unknown):RussianNotificationPreferences{
 const r=object(v),hour=(v:unknown)=>{const n=number(v,0,23);if(!Number.isInteger(n))throw invalidSocial();return n;};
 return {messages:boolean(r.messages),friends:boolean(r.friends),trainings:boolean(r.trainings),rewards:r.rewards===undefined?true:boolean(r.rewards),quiet:boolean(r.quiet),quietStart:hour(r.quietStart),quietEnd:hour(r.quietEnd)};
}
export type BoxNoticeKind='assigned'|'expiring'|'expired'|'support_answered'|'received'|'reported';
export type RussianNotification={id:string;createdAt:string;readAt:string|null}&({kind:'reward';rewardKind:BoxNoticeKind;rewardId:string}|{kind:'friend_request'|'friend_accepted'|'match';actorId:string;requestId:string|null});
const uuid=(v:unknown)=>{const s=identifier(v);if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s))throw invalidSocial();return s;};
export function createRussianMessagingClient(options:RussianClientOptions){
 const {uid,sessionId}=options,api=createRussianSessionTransport(options);
 const get=async(path:string,signal?:AbortSignal)=>object(await api.get(uid,sessionId,path,signal));
 const target=(v:string)=>{if(identifier(v)===uid)throw invalidSocial();return v;};
 const send=async(path:string,body:Record<string,unknown>,signal?:AbortSignal)=>object(await api.post(uid,sessionId,path,body,signal));
 return Object.freeze({
  async list(signal?:AbortSignal){
   const r=await get('/chats/direct/list',signal);
   return array(r.chats,10000,v=>{const c=object(v),other=target(identifier(c.targetUserId));return {chatId:chatId(c.chatId),targetUserId:other,updatedAt:timestamp(c.updatedAt),unreadCount:count(c.unreadCount),isFriend:boolean(c.isFriend),isMatch:boolean(c.isMatch),isTrainer:boolean(c.isTrainer),lastMessage:c.lastMessage===null?null:message(c.lastMessage,uid,other)};});
  },
  async history(targetUserId:string,beforeId:string|null=null,signal?:AbortSignal){
   const r=await send('/chats/direct/history',{targetUserId:target(targetUserId),...(beforeId===null?{}:{beforeId:messageId(beforeId)})},signal),messages=array(r.messages,50,v=>message(v,uid,targetUserId)),nextCursor=r.nextCursor===null?null:messageId(r.nextCursor);
   if(new Set(messages.map(m=>m.id)).size!==messages.length||nextCursor&&(nextCursor!==messages.at(-1)?.id||nextCursor===beforeId))throw invalidSocial();
   return {chatId:chatId(r.chatId),messages,nextCursor};
  },
  // Caller must keep this requestId with the draft until confirmed; no
  // automatic retry or newly generated key after an uncertain send.
  async send(targetUserId:string,input:{requestId:string;text:string;replyToId?:string},signal?:AbortSignal){
   const r=await send('/chats/direct/send',{targetUserId:target(targetUserId),requestId:identifier(input.requestId),text:string(input.text.trim(),2000),...(input.replyToId?{replyToId:messageId(input.replyToId)}:{})},signal),m=message(r.message,uid,targetUserId);
   if(m.senderId!==uid||!m.deletedAt&&(m.text!==input.text.trim()||m.replyToId!==(input.replyToId??null)))throw invalidSocial();return {chatId:chatId(r.chatId),message:m};
  },
  async remove(targetUserId:string,id:string,signal?:AbortSignal){const r=await send('/chats/direct/remove',{targetUserId:target(targetUserId),messageId:messageId(id)},signal),m=message(r.message,uid,targetUserId);if(m.id!==id||m.senderId!==uid||!m.deletedAt)throw invalidSocial();return m;},
  async read(targetUserId:string,id:string,signal?:AbortSignal){const r=await send('/chats/direct/read',{targetUserId:target(targetUserId),messageId:messageId(id)},signal);if(r.readThrough!==id)throw invalidSocial();return chatId(r.chatId);},
  async unread(targetUserId:string,signal?:AbortSignal){const r=await send('/chats/direct/unread',{targetUserId:target(targetUserId)},signal);chatId(r.chatId);return count(r.unreadCount);},
  async typing(targetUserId:string,typing:boolean,signal?:AbortSignal){const r=await send('/chats/direct/typing',{targetUserId:target(targetUserId),typing:boolean(typing)},signal);if(r.typing!==typing)throw invalidSocial();return chatId(r.chatId);},
  async typingStatus(targetUserId:string,signal?:AbortSignal){const r=await send('/chats/direct/typing-status',{targetUserId:target(targetUserId)},signal);chatId(r.chatId);return boolean(r.typing);},
  async notificationSettings(signal?:AbortSignal){return notificationSettings((await get('/notifications/settings',signal)).settings);},
  async updateNotificationSettings(patch:Partial<RussianNotificationPreferences>,signal?:AbortSignal){
   const keys=['messages','friends','trainings','rewards','quiet','quietStart','quietEnd'];
   if(!patch||!Object.keys(patch).length||Object.entries(patch).some(([k,v])=>!keys.includes(k)||(['quietStart','quietEnd'].includes(k)?typeof v!=='number'||!Number.isInteger(v)||v<0||v>23:typeof v!=='boolean')))throw invalidSocial();
   const settings=notificationSettings((await send('/notifications/settings',{patch},signal)).settings);
   if(Object.entries(patch).some(([k,v])=>settings[k as keyof RussianNotificationPreferences]!==v))throw invalidSocial();
   return settings;
  },
  async notifications(signal?:AbortSignal){
   const r=await get('/notifications/list',signal);
   return array<RussianNotification>(r.notifications,100,v=>{const n=object(v),kind=n.kind,id=identifier(n.id),createdAt=timestamp(n.createdAt),readAt=nullableDate(n.readAt);
    if(kind==='reward'){const rewardKind=n.rewardKind;if(rewardKind!=='assigned'&&rewardKind!=='expiring'&&rewardKind!=='expired'&&rewardKind!=='support_answered'&&rewardKind!=='received'&&rewardKind!=='reported'||!id.startsWith('boxn_'))throw invalidSocial();uuid(id.slice(5));return {id,kind,rewardKind,rewardId:uuid(n.rewardId),createdAt,readAt};}
    if(kind!=='friend_request'&&kind!=='friend_accepted'&&kind!=='match'||id.startsWith('boxn_'))throw invalidSocial();return {id,actorId:identifier(n.actorId),kind,requestId:n.requestId===null?null:identifier(n.requestId),createdAt,readAt};});
  },
  async readNotification(id:string,signal?:AbortSignal){const r=await send('/notifications/read',{notificationId:identifier(id)},signal);if(r.id!==id)throw invalidSocial();return timestamp(r.readAt);}
 });
}
