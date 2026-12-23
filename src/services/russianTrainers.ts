import {createRussianSessionTransport} from './russianSessionTransport';
import {PUBLIC_DISSEMINATION_VERSION} from '../../shared/public-consent-policy.js';
import {validSportName} from '../../shared/app-sports-catalog.js';
import {object,string,identifier,boolean,count,number,timestamp,nullableDate,array,invalidSocial,type RussianClientOptions} from './russianSocialValues';
import {uuid,hash,evidenceInput,verificationRequest,type EvidenceInput} from './russianSportId';
type Role='trainer'|'client';
const sports=(v:unknown)=>{const result=array(v,20,x=>string(x,80));if(new Set(result).size!==result.length||result.some(x=>!validSportName(x)))throw invalidSocial();return result;};
const price=(v:unknown)=>number(count(v),1,1000000);
const level=(v:unknown)=>{if(v!==''&&v!=='start'&&v!=='pro')throw invalidSocial();return v;};
function trainer(v:unknown){
 const r=object(v),enabled=boolean(r.enabled),status=r.status,trainerLevel=level(r.trainerLevel),disciplines=sports(r.sports);
 if(typeof status!=='string'||!['declared','pending','verified','rejected'].includes(status)||status==='verified'&&(!enabled||!trainerLevel||!disciplines.length))throw invalidSocial();
 return {enabled,status,trainerLevel,sports:disciplines,verifiedAt:r.verifiedAt?timestamp(r.verifiedAt):'',hourlyRate:r.hourlyRate==null?null:price(r.hourlyRate),serviceDescription:string(r.serviceDescription??'',1200,true)};
}
function ownState(v:unknown){
 const r=object(v),t=trainer(r.trainer),request=r.request===null?null:verificationRequest(r.request);
 if(request&&request.claimType!=='trainer'||t.status==='verified'&&request?.status!=='approved')throw invalidSocial();
 return {trainer:t,request};
}
function booking(v:unknown,uid:string){
 const r=object(v),trainerId=identifier(r.trainerId),clientId=identifier(r.clientId),status=r.status;
 if(trainerId===clientId||uid!==trainerId&&uid!==clientId||status!=='pending'&&status!=='accepted'&&status!=='rejected'&&status!=='cancelled'||r.currency!=='RUB'||r.durationMinutes!==60)throw invalidSocial();
 const chatId=string(r.chatId,71,true);
 if(status==='accepted'?!/^direct_[a-f0-9]{64}$/.test(chatId):chatId!=='')throw invalidSocial();
 return {id:hash(r.id),version:uuid(r.version),trainerId,clientId,trainerName:string(r.trainerName,120),clientName:string(r.clientName,120),sport:string(r.sport,80),hourlyRate:price(r.hourlyRate),currency:'RUB' as const,durationMinutes:60 as const,serviceDescription:string(r.serviceDescription,1200,true),preferredTime:string(r.preferredTime,200),note:string(r.note,600,true),status,chatId,createdAt:timestamp(r.createdAt),updatedAt:timestamp(r.updatedAt)};
}
export type TrainerBooking=ReturnType<typeof booking>;
export function createRussianTrainerClient(options:RussianClientOptions){
 const {uid,sessionId}=options,api=createRussianSessionTransport(options);
 const get=async(path:string,signal?:AbortSignal)=>object(await api.get(uid,sessionId,path,signal));
 const post=async(path:string,body:Record<string,unknown>,signal?:AbortSignal)=>object(await api.post(uid,sessionId,path,body,signal));
 const base='/sport-id/trainer',bookings=base+'/bookings';
 const mutation=async(body:Record<string,unknown>,signal?:AbortSignal)=>booking((await post(bookings+'/mutate',body,signal)).request,uid);
 return Object.freeze({
  async state(signal?:AbortSignal){return ownState(await get(base,signal));},
  async save(enabled:boolean,disciplines:string[],signal?:AbortSignal){const selected=sports(disciplines);if(typeof enabled!=='boolean'||enabled&&!selected.length)throw invalidSocial();const r=ownState(await post(base+'/save',{enabled,sports:enabled?selected:[]},signal));if(r.trainer.enabled!==enabled||r.trainer.sports.length!==(enabled?selected.length:0)||r.trainer.sports.some(x=>!selected.includes(x)))throw invalidSocial();return r;},
  async submit(input:EvidenceInput,signal?:AbortSignal){const r=ownState(await post(base+'/submit',evidenceInput(input,true),signal));if(r.trainer.status!=='pending'||r.request?.status!=='pending')throw invalidSocial();return r;},
  async cancelVerification(signal?:AbortSignal){const r=ownState(await post(base+'/cancel',{},signal));if(r.request?.status!=='cancelled'||r.trainer.status!=='declared')throw invalidSocial();return r;},
  async services(hourlyRate:number,serviceDescription:string,signal?:AbortSignal){const r=ownState(await post(base+'/services',{hourlyRate:price(hourlyRate),serviceDescription:string(serviceDescription,1200,true)},signal));if(r.trainer.hourlyRate!==hourlyRate)throw invalidSocial();return r;},
  async catalog(trainerLevel:'all'|'start'|'pro'='all',cursor:string|null=null,signal?:AbortSignal){
   if(!['all','start','pro'].includes(trainerLevel)||cursor!==null&&!/^[A-Za-z0-9_-]{1,512}$/.test(cursor))throw invalidSocial();
   const r=await post('/sport-id/trainers',{trainerLevel,cursor,limit:24},signal),trainers=array(r.trainers,24,v=>{
    const x=object(v),t=trainer(x.personalTrainer);
    if(x.publicConsentVersion!==PUBLIC_DISSEMINATION_VERSION||t.status!=='verified'||trainerLevel!=='all'&&t.trainerLevel!==trainerLevel)throw invalidSocial();
    return {id:identifier(x.id),name:x.name===undefined?undefined:string(x.name,180),avatarAssetId:x.avatarAssetId===undefined?undefined:uuid(x.avatarAssetId),locationName:x.locationName===undefined?undefined:string(x.locationName,220,true),personalTrainer:{...t,isPromoted:boolean(object(x.personalTrainer).isPromoted)}};
   }),nextCursor=r.nextCursor===null?null:string(r.nextCursor,512);
   if(nextCursor&&(!/^[A-Za-z0-9_-]+$/.test(nextCursor)||nextCursor===cursor)||new Set(trainers.map(x=>x.id)).size!==trainers.length)throw invalidSocial();return {trainers,nextCursor};
  },
  async bookings(role:Role,cursor:string|null=null,signal?:AbortSignal){
   if(role!=='trainer'&&role!=='client')throw invalidSocial();
   const r=await post(bookings+'/list',{role,cursor:cursor===null?null:hash(cursor),limit:20},signal),requests=array(r.requests,20,x=>booking(x,uid)),nextCursor=r.nextCursor===null?null:hash(r.nextCursor);
   if(requests.some(x=>role==='trainer'?x.trainerId!==uid:x.clientId!==uid)||new Set(requests.map(x=>x.id)).size!==requests.length||nextCursor&&(nextCursor===cursor||nextCursor!==requests.at(-1)?.id))throw invalidSocial();return {requests,nextCursor};
  },
  async book(input:{trainerId:string;sport:string;hourlyRate:number;preferredTime:string;note?:string},signal?:AbortSignal){
   const trainerId=identifier(input.trainerId);if(trainerId===uid||!validSportName(input.sport))throw invalidSocial();
   const r=await mutation({operation:'create',trainerId,sport:input.sport,hourlyRate:price(input.hourlyRate),preferredTime:string(input.preferredTime.trim(),200),note:string(input.note??'',600,true)},signal);
   // Existing pending/accepted requests may be returned instead of a new quote.
   // Always show the actual immutable server terms, never the submitted draft.
   if(r.trainerId!==trainerId||r.clientId!==uid||!['pending','accepted'].includes(r.status))throw invalidSocial();return r;
  },
  async decide(row:TrainerBooking,operation:'accept'|'reject'|'cancel',signal?:AbortSignal){
   if(!['accept','reject','cancel'].includes(operation)||row.status!=='pending'||(operation==='cancel'?row.clientId!==uid:row.trainerId!==uid))throw invalidSocial();
   const r=await mutation({operation,requestId:hash(row.id),version:uuid(row.version)},signal),expected={accept:'accepted',reject:'rejected',cancel:'cancelled'}[operation];
   if(r.id!==row.id||r.version!==row.version||r.status!==expected||r.clientId!==row.clientId||r.trainerId!==row.trainerId||r.hourlyRate!==row.hourlyRate||r.sport!==row.sport)throw invalidSocial();return r;
  },
  async notifications(signal?:AbortSignal){const r=await get(bookings+'/notifications',signal);return array(r.notifications,100,v=>{const x=object(v);if(!['pending','accepted','rejected','cancelled'].includes(String(x.status)))throw invalidSocial();return {id:uuid(x.id),requestId:hash(x.requestId),version:uuid(x.version),actorId:identifier(x.actorId),status:string(x.status,20),createdAt:timestamp(x.createdAt),readAt:nullableDate(x.readAt)};});},
  async readNotification(notificationId:string,signal?:AbortSignal){const r=await post(bookings+'/notifications/read',{notificationId:uuid(notificationId)},signal);if(r.id!==notificationId)throw invalidSocial();return timestamp(r.readAt);}
 });
}
