import type {ChatMessage,ChatThread} from '../lib/types';
import type {RussianModules} from '../services/russianModules';
export type StageDirectMessage=Awaited<ReturnType<RussianModules['messaging']['history']>>['messages'][number];
export type StageDirectChat=Awaited<ReturnType<RussianModules['messaging']['list']>>[number];
export function directMessage(m:StageDirectMessage,chatId:string,byId:ReadonlyMap<string,StageDirectMessage>):ChatMessage{
 const reply=m.replyToId?byId.get(m.replyToId):undefined;
 return {id:m.id,chatId,senderId:m.senderId,text:m.text??'',createdAt:m.createdAt,timestamp:Date.parse(m.createdAt),read:m.readAt!==null,...(m.deletedAt?{deletedAt:Date.parse(m.deletedAt)}:{}),...(!m.deletedAt&&reply&&!reply.deletedAt?{replyTo:{messageId:reply.id,senderId:reply.senderId,text:reply.text??''}}:{})};
}
export function directThread(c:StageDirectChat,uid:string):ChatThread{
 const last=c.lastMessage?directMessage(c.lastMessage,c.chatId,new Map()):undefined;
 return {id:c.chatId,kind:'direct',companionId:c.targetUserId,participantIds:[uid,c.targetUserId],trainerBookingApproved:c.isTrainer,createdAt:c.updatedAt,updatedAt:c.updatedAt,lastMessageAt:last?.timestamp??Date.parse(c.updatedAt),lastMessage:last,messages:[],unreadCount:{[uid]:c.unreadCount}};
}
export function conversationThread(chatId:string,uid:string,target:string,rows:StageDirectMessage[],existing?:ChatThread):ChatThread{
 const byId=new Map(rows.map(m=>[m.id,m])),messages=[...byId.values()].sort((a,b)=>Date.parse(a.createdAt)-Date.parse(b.createdAt)||a.id.localeCompare(b.id)).map(m=>directMessage(m,chatId,byId));
 return {...existing,id:chatId,kind:'direct',companionId:target,participantIds:[uid,target],messages,lastMessage:messages.at(-1),lastMessageAt:messages.at(-1)?.timestamp??0,createdAt:existing?.createdAt??messages[0]?.createdAt??''};
}
