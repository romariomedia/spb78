import {createRussianSessionTransport} from './russianSessionTransport';
import {array,boolean,identifier,invalidSocial,number,object,string,timestamp,type RussianClientOptions} from './russianSocialValues';
import type {DirectoryKind} from '../../shared/city-directory-policy.js';
export type CityReportReason='unsafe'|'harassment'|'spam'|'fake'|'other';
export type MeetingDraft={title:string;date:string;time:string;capacity:number;participantGender:'any'|'male'|'female';meetingPoint:string;description:string;transport:string;costs:string};
type Cursor={id:string;at:string};
function meeting(v:unknown){
 const r=object(v),kind=r.kind,status=r.status;if(kind!=='event'&&kind!=='rink'&&kind!=='destination'||status!=='open'&&status!=='cancelled')throw invalidSocial();
 const capacity=number(r.capacity,2,100),count=number(r.count,0,capacity);if(!Number.isInteger(count)||!Number.isInteger(capacity))throw invalidSocial();
 const city=r.city??'spb';if(city!=='spb'&&city!=='khb')throw invalidSocial();
 return {id:identifier(r.id,180),city,kind,catalogId:identifier(r.catalogId,180),title:string(r.title,180),startsAt:number(r.startsAt,1,4102444800000),capacity,count,joined:boolean(r.joined),owner:boolean(r.owner),archived:boolean(r.archived),status,participants:array(r.participants??[],100,v=>{const p=object(v);return {id:identifier(p.id,180),name:string(p.name,180),avatarAssetId:p.avatarAssetId===null?null:identifier(p.avatarAssetId,36)};}),meetingPoint:string(r.meetingPoint??'',300,true),description:string(r.description??'',2000,true),transport:string(r.transport??'',300,true),costs:string(r.costs??'',300,true)};
}
function unreadCount(v:unknown){const n=number(v,0,2147483647);if(!Number.isInteger(n))throw invalidSocial();return n;}
function message(v:unknown){const r=object(v);return {id:identifier(r.id,180),text:string(r.text,2000),createdAt:timestamp(r.createdAt),mine:boolean(r.mine)};}
export function createRussianCityMeetingClient(options:RussianClientOptions){
 const api=createRussianSessionTransport(options);
 const call=async(path:string,body:Record<string,unknown>,s?:AbortSignal)=>object(await api.post(options.uid,options.sessionId,'/city/meetings/'+path,body,s));
 return Object.freeze({
 async inbox(s?:AbortSignal){const r=await call('inbox',{},s),meetings=array(r.meetings,100,v=>({...meeting(v),unreadCount:unreadCount(object(v).unreadCount)}));if(meetings.some(x=>!x.joined||x.archived))throw invalidSocial();return {meetings,hasMore:boolean(r.hasMore)};},
 async archive(s?:AbortSignal){const r=await call('archive',{},s),meetings=array(r.meetings,100,meeting);if(meetings.some(x=>!x.joined||!x.archived))throw invalidSocial();return {meetings,hasMore:boolean(r.hasMore)};},
 async list(kind:DirectoryKind,catalogId:string,s?:AbortSignal){const r=await call('list',{kind,catalogId},s),meetings=array(r.meetings,100,meeting);if(meetings.some(x=>x.kind!==kind||x.catalogId!==catalogId))throw invalidSocial();return {meetings,canAttend:boolean(r.canAttend)};},
 async create(kind:DirectoryKind,catalogId:string,draft:MeetingDraft,requestId:string,s?:AbortSignal){const r=meeting((await call('create',{...draft,kind,catalogId,requestId},s)).meeting);if(r.kind!==kind||r.catalogId!==catalogId||!r.owner||!r.joined)throw invalidSocial();return r;},
 async attend(catalogId:string,joined:boolean,s?:AbortSignal){const v=(await call('attend',{catalogId,joined},s)).meeting;if(v===null&&!joined)return null;const r=meeting(v);if(r.kind!=='event'||r.catalogId!==catalogId||r.joined!==joined)throw invalidSocial();return r;},
 async membership(meetingId:string,joined:boolean,s?:AbortSignal){const r=meeting((await call('membership',{meetingId,joined},s)).meeting);if(r.id!==meetingId||r.joined!==joined)throw invalidSocial();return r;},
 async cancel(meetingId:string,s?:AbortSignal){const r=meeting((await call('cancel',{meetingId},s)).meeting);if(r.id!==meetingId||r.status!=='cancelled'||!r.owner)throw invalidSocial();return r;},
 async history(meetingId:string,cursor:Cursor|null,s?:AbortSignal){const r=await call('history',{meetingId,cursor},s),messages=array(r.messages,50,message),c=r.nextCursor===null?null:object(r.nextCursor);const readThroughId=r.readThroughId===null?null:identifier(r.readThroughId,180);const nextCursor=c?{id:identifier(c.id,180),at:timestamp(c.at)}:null;if(new Set(messages.map(m=>m.id)).size!==messages.length||readThroughId&&!messages.some(m=>m.id===readThroughId)||nextCursor&&(nextCursor.id!==messages[0]?.id||Date.parse(nextCursor.at)!==Date.parse(messages[0].createdAt)||nextCursor.id===cursor?.id))throw invalidSocial();return {messages,readThroughId,archived:boolean(r.archived),nextCursor};},
 async report(meetingId:string,messageId:string,reason:CityReportReason,details:string,s?:AbortSignal){const r=await call('report',{meetingId,messageId,reason,details},s);if(r.ok!==true||typeof r.reportId!=='string'||!/^[a-f0-9]{64}$/.test(r.reportId))throw invalidSocial();},
 async read(meetingId:string,messageId:string,s?:AbortSignal){const r=await call('read',{meetingId,messageId},s);if(r.meetingId!==meetingId)throw invalidSocial();return unreadCount(r.unreadCount);},
 async send(meetingId:string,requestId:string,text:string,s?:AbortSignal){const r=message((await call('send',{meetingId,requestId,text},s)).message);if(!r.mine||r.text!==text.trim())throw invalidSocial();return r;}
 });
}
