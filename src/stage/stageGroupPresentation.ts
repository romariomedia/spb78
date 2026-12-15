import type {ChatThread,ChatMessage} from '../lib/types';
import type {RussianModules} from '../services/russianModules';
type TrainingGroup=Awaited<ReturnType<RussianModules['trainings']['inbox']>>['groups'][number];
type CityGroup=Awaited<ReturnType<RussianModules['cityMeetings']['archive']>>['meetings'][number]&{unreadCount?:number};
export type GroupEntry={source:'training'|'city';id:string;thread:ChatThread;archived:boolean};
export function trainingEntry(g:TrainingGroup,uid:string):GroupEntry{
 return {source:'training',id:g.id,archived:g.archived,thread:{id:'training:'+g.id,kind:'training',trainingId:g.id,trainingTitle:g.title,trainingSport:g.sport,participantIds:[uid],participantCount:g.participantCount,unreadCount:{[uid]:g.unreadCount},companionId:'',messages:[],lastMessageAt:Date.parse(g.updatedAt),createdAt:g.startsAt,...(g.archived?{archivedAt:g.updatedAt}:{})}};
}
export function cityEntry(g:CityGroup,uid:string):GroupEntry{
 const createdAt=new Date(g.startsAt).toISOString();
 return {source:'city',id:g.id,archived:g.archived,thread:{id:'city:'+g.id,kind:'event',eventId:g.id,eventTitle:g.title,eventSport:g.kind==='event'?'Болельщики':g.kind==='rink'?'Катки':'Активный отдых',participantIds:[uid],participantCount:g.count,companionId:'',messages:[],lastMessageAt:g.startsAt,createdAt,...(g.archived?{archivedAt:createdAt}:{}),...(g.unreadCount!==undefined?{unreadCount:{[uid]:g.unreadCount}}:{})}};
}
export function groupMessage(chatId:string,m:{id:string;text:string;createdAt:string},mine:boolean,uid:string):ChatMessage{
 return {id:m.id,chatId,senderId:mine?uid:'',text:m.text,createdAt:m.createdAt,timestamp:Date.parse(m.createdAt),read:false};
}
