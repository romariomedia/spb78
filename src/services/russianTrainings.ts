import {createRussianSessionTransport} from './russianSessionTransport';
import {object,string,identifier,boolean,number,count,timestamp,array,uniqueIds,invalidSocial,type RussianClientOptions} from './russianSocialValues';
import {trainingStart,type CityId} from '../../shared/cities.js';
export type TrainingDraft={title:string;sport:string;description:string;participantsMax:number;lat:number;lng:number;dateKey:string;time:string;districtId?:string;address?:string;participantGender?:'any'|'male'|'female';level?:'amateur'|'semi-pro'|'pro';venueId?:string;venueName?:string;venueRentalConfirmed?:boolean};
export type GroupCursor={before:string;beforeId:string};
export type TrainingLocationEvidence={source:'android_native';mocked:boolean;accuracyMeters:number;ageMs:number};
export type TrainingAppAttestation={version:1;chain:string[];signature:string};
export type TrainingCheckinChallenge={challenge:string;appProofRequired:boolean};
export function parseTrainingAppAttestation(v:unknown):TrainingAppAttestation{
 const a=object(v),b64=(x:unknown,max:number)=>{if(typeof x!=='string'||x.length<4||x.length>max||x.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(x))throw invalidSocial();return x;};
 if(a.version!==1||!Array.isArray(a.chain)||a.chain.length<2||a.chain.length>6||Object.keys(a).sort().join(',')!=='chain,signature,version')throw invalidSocial();
 const chain=a.chain.map(x=>b64(x,8000));if(chain.reduce((n,x)=>n+x.length,0)>12000)throw invalidSocial();
 return {version:1,chain,signature:b64(a.signature,128)};
}
const draftKeys=['title','sport','description','participantsMax','lat','lng','dateKey','time','districtId','address','participantGender','level','venueId','venueName','venueRentalConfirmed'];
const integer=(v:unknown,min:number,max:number)=>{const n=number(v,min,max);if(!Number.isSafeInteger(n))throw invalidSocial();return n;};
const requestId=(v:unknown)=>{const s=identifier(v,100);if(s.length<8)throw invalidSocial();return s;};
const tid=(v:unknown)=>identifier(v,160);
function draft(d:TrainingDraft){
 if(!d||typeof d!=='object'||Object.keys(d).some(k=>!draftKeys.includes(k)))throw Error('Недопустимые поля тренировки.');
 const title=string(d.title.trim(),120);if(title.length<2)throw invalidSocial();
 const participantGender=d.participantGender??'any',level=d.level??'amateur';
 if(!['any','male','female'].includes(participantGender)||!['amateur','semi-pro','pro'].includes(level))throw invalidSocial();
 const value={title,sport:string(d.sport,120,true),description:string(d.description,2000,true),participantsMax:integer(d.participantsMax,2,100),lat:number(d.lat,-90,90),lng:number(d.lng,-180,180),dateKey:string(d.dateKey,10),time:string(d.time,5),districtId:string(d.districtId??'',120,true),address:string(d.address??'',300,true),participantGender,level,venueId:string(d.venueId??'',120,true),venueName:string(d.venueName??'',160,true),venueRentalConfirmed:d.venueRentalConfirmed===true};
 if(!Number.isFinite(trainingStart(value)))throw Error('Проверьте дату и время.');
 if(value.venueId&&!value.venueRentalConfirmed)throw Error('Подтвердите условия аренды площадки.');
 return value;
}
function training(v:unknown){
 const r=object(v),cityId=r.cityId,status=r.status,participantGender=r.participantGender,level=r.level;
 if(cityId!=='spb'&&cityId!=='khb'||status!=='active'&&status!=='completed'&&status!=='cancelled'||participantGender!=='any'&&participantGender!=='male'&&participantGender!=='female'||level!=='amateur'&&level!=='semi-pro'&&level!=='pro')throw invalidSocial();
 const participantsMax=integer(r.participantsMax,2,100),participantIds=uniqueIds(r.participantIds,100),isCompleted=boolean(r.isCompleted),isOfficial=boolean(r.isOfficial);
 if(participantIds.length>participantsMax||isCompleted!==(status==='completed'))throw invalidSocial();
 const result={id:tid(r.id),createdBy:r.createdBy===null?null:identifier(r.createdBy),cityId,status,participantGender,level,participantsMax,participantIds,isCompleted,isOfficial,officialOrganizer:r.officialOrganizer==null?undefined:string(r.officialOrganizer,120),title:string(r.title,120),sport:string(r.sport,120,true),description:string(r.description,2000,true),lat:number(r.lat,-90,90),lng:number(r.lng,-180,180),dateKey:string(r.dateKey,10),time:string(r.time,5),districtId:string(r.districtId??'',120,true),locationName:string(r.locationName,220),address:string(r.address??'',300,true),venueId:string(r.venueId??'',120,true),venueName:string(r.venueName??'',160,true),venueRentalConfirmed:boolean(r.venueRentalConfirmed??false),completedAt:r.completedAt==null?undefined:timestamp(r.completedAt)};
 if(!Number.isFinite(trainingStart(result)))throw invalidSocial();return result;
}
function groupMessage(v:unknown){
 const r=object(v);return {id:identifier(r.id,180),senderId:r.senderId===null?null:identifier(r.senderId),text:string(r.text,2000),createdAt:timestamp(r.createdAt)};
}
export function createRussianTrainingClient(options:RussianClientOptions){
 const {uid,sessionId}=options,api=createRussianSessionTransport(options);
 const post=async(path:string,body:Record<string,unknown>,signal?:AbortSignal)=>object(await api.post(uid,sessionId,path,body,signal));
 const action=async(path:string,id:string,body:Record<string,unknown>,signal?:AbortSignal)=>{const r=training((await post(path,{trainingId:tid(id),...body},signal)).training);if(r.id!==id)throw invalidSocial();return r;};
 return Object.freeze({
  async weeklyCredits(signal?:AbortSignal){
   const r=object(await api.get(uid,sessionId,'/trainings/weekly-credits',signal)),complete=boolean(r.complete),knownCompleted=integer(r.knownCompleted,0,8),since=timestamp(r.since),asOf=timestamp(r.asOf);
   if(Date.parse(asOf)-Date.parse(since)!==7*86400000|| (complete?r.completed!==knownCompleted:r.completed!==null))throw invalidSocial();
   return {completed:complete?knownCompleted:null,knownCompleted,complete,since,asOf};
  },
  async home(cityId:CityId,signal?:AbortSignal){
   if(cityId!=='spb'&&cityId!=='khb')throw invalidSocial();
   const r=await post('/trainings/home',{cityId},signal),rows=array(r.trainings,4,training);
   if(new Set(rows.map(t=>t.id)).size!==rows.length||rows.some(t=>t.cityId!==cityId||t.status!=='active')||rows.some((t,i)=>i>0&&trainingStart(t)<trainingStart(rows[i-1]!)))throw invalidSocial();
   return rows;
  },
  async list(cityId:CityId,history=false,signal?:AbortSignal){
   if(cityId!=='spb'&&cityId!=='khb'||typeof history!=='boolean')throw invalidSocial();
   const r=await post('/trainings/list',{cityId,history},signal),rows=array(r.trainings,100,training);
   if(new Set(rows.map(t=>t.id)).size!==rows.length||rows.some(t=>t.cityId!==cityId||(history?t.status==='active'||!t.participantIds.includes(uid):t.status!=='active')))throw invalidSocial();return rows;
  },
  async detail(cityId:CityId,id:string,signal?:AbortSignal){
   if(cityId!=='spb'&&cityId!=='khb')throw invalidSocial();
   const target=tid(id),r=await post('/trainings/list',{cityId,history:false,trainingId:target},signal),rows=array(r.trainings,1,training);
   if(rows.some(t=>t.id!==target||((t.cityId!==cityId||t.status!=='active')&&!t.participantIds.includes(uid))))throw invalidSocial();return rows[0]??null;
  },
  async create(input:TrainingDraft,key:string,signal?:AbortSignal){
   const r=training((await post('/trainings/create',{training:draft(input),requestId:requestId(key)},signal)).training);
   if(r.createdBy!==uid||r.isOfficial||!r.participantIds.includes(uid))throw invalidSocial();return r;
  },
  async update(id:string,input:TrainingDraft,signal?:AbortSignal){
   const r=await action('/trainings/update',id,{training:draft(input)},signal);if(r.createdBy!==uid||r.isOfficial||r.status!=='active')throw invalidSocial();return r;
  },
  async membership(id:string,joined:boolean,signal?:AbortSignal){
   const r=await post('/trainings/membership',{trainingId:tid(id),joined:boolean(joined)},signal),participantIds=uniqueIds(r.participantIds,100);
   if(r.joined!==joined||participantIds.includes(uid)!==joined)throw invalidSocial();return {joined,participantIds};
  },
  async checkinChallenge(id:string,signal?:AbortSignal){
   const r=await post('/trainings/checkin-challenge',{trainingId:tid(id)},signal);
   if(r.trainingId!==id||typeof r.challenge!=='string'||!/^[a-f0-9]{64}$/.test(r.challenge)||r.expiresInMs!==90000)throw invalidSocial();
   if(r.appProofRequired!==undefined&&typeof r.appProofRequired!=='boolean')throw invalidSocial();
   return {challenge:r.challenge,appProofRequired:r.appProofRequired===true} satisfies TrainingCheckinChallenge;
  },
  async checkin(id:string,challenge:string,lat:number,lng:number,signal?:AbortSignal,evidence?:TrainingLocationEvidence,proof?:TrainingAppAttestation){
   if(typeof challenge!=='string'||!/^[a-f0-9]{64}$/.test(challenge))throw invalidSocial();
   if(evidence!==undefined&&evidence.source!=='android_native')throw invalidSocial();
   const locationEvidence=evidence===undefined?undefined:{source:evidence.source,mocked:boolean(evidence.mocked),accuracyMeters:number(evidence.accuracyMeters,0.01,100),ageMs:integer(evidence.ageMs,0,10000)};
   if(proof!==undefined&&!locationEvidence)throw invalidSocial();
   const attestation=proof===undefined?undefined:parseTrainingAppAttestation(proof);
   const r=await post('/trainings/checkin',{trainingId:tid(id),challenge,lat:number(lat,-90,90),lng:number(lng,-180,180),...(locationEvidence?{locationEvidence}:{}),...(attestation?{attestation}:{})},signal),c=object(r.checkIn),distanceMeters=integer(c.distanceMeters,0,300);
   if(c.trainingId!==id||c.userId!==uid||c.verified!==true||r.distanceMeters!==distanceMeters)throw invalidSocial();
   return {trainingId:id,userId:uid,timestamp:integer(c.timestamp,0,Number.MAX_SAFE_INTEGER),verified:true as const,distanceMeters};
  },
  async complete(id:string,signal?:AbortSignal){const r=await action('/trainings/complete',id,{},signal);if(r.status!=='completed'||r.createdBy!==uid||r.isOfficial)throw invalidSocial();return r;},
  async cancel(id:string,signal?:AbortSignal){const r=await action('/trainings/cancel',id,{},signal);if(r.status!=='cancelled'||r.createdBy!==uid||r.isOfficial)throw invalidSocial();return r;},
  async credit(id:string,source:'organizer-completion'|'participant-completion',signal?:AbortSignal){
   if(source!=='organizer-completion'&&source!=='participant-completion')throw invalidSocial();
   const r=await post('/trainings/credit',{trainingId:tid(id),source},signal),c=object(r.credit);
   if(c.userId!==uid||c.trainingId!==id||c.source!==source)throw invalidSocial();
   return {total:integer(r.total,1,Number.MAX_SAFE_INTEGER),credit:{id:identifier(c.id,180),userId:uid,trainingId:id,source,dayKey:string(c.dayKey,10),timestamp:count(c.timestamp),trainingTitle:string(c.trainingTitle,220),sport:string(c.sport,120,true)}};
  },
  async rate(id:string,input:{targetUserId:string;stars:number;comment?:string;tags?:string[]},signal?:AbortSignal){
   const target=identifier(input.targetUserId);if(target===uid)throw invalidSocial();
   const stars=integer(input.stars,1,5),r=object((await post('/trainings/rate',{trainingId:tid(id),targetUserId:target,stars,comment:string(input.comment??'',500,true),tags:array(input.tags??[],10,x=>string(x,80))},signal)).rating);
   if(r.trainingId!==id||r.reviewerId!==uid||r.targetUserId!==target||r.stars!==stars||r.kind!=='organizer_to_participant'&&r.kind!=='participant_to_organizer')throw invalidSocial();
   return {trainingId:id,reviewerId:uid,targetUserId:target,stars,kind:r.kind,comment:string(r.comment,500,true),tags:array(r.tags,10,x=>string(x,80,true)),timestamp:count(r.timestamp)};
  },
  async inbox(archived=false,signal?:AbortSignal){
   const r=await post('/trainings/inbox',{archived:boolean(archived)},signal),groups=array(r.groups,100,v=>{const g=object(v);if(g.archived!==archived)throw invalidSocial();return {id:tid(g.id),title:string(g.title,120),sport:string(g.sport,120,true),archived,participantCount:integer(g.participantCount,1,100),unreadCount:count(g.unreadCount),updatedAt:timestamp(g.updatedAt),startsAt:timestamp(g.startsAt)};});
   if(new Set(groups.map(g=>g.id)).size!==groups.length)throw invalidSocial();
   return {groups,hasMore:boolean(r.hasMore)};
  },
  async messages(id:string,cursor:GroupCursor|null=null,signal?:AbortSignal){
   const r=await post('/trainings/messages',{trainingId:tid(id),...(cursor?{before:timestamp(cursor.before),beforeId:identifier(cursor.beforeId,180)}:{})},signal);
   if(r.chatId!=='training_'+id)throw invalidSocial();
   const messages=array(r.messages,50,groupMessage),c=r.nextCursor===null?null:object(r.nextCursor),nextCursor=c?{before:timestamp(c.before),beforeId:identifier(c.beforeId,180)}:null;
   if(new Set(messages.map(m=>m.id)).size!==messages.length||nextCursor&&(nextCursor.beforeId!==messages[0]?.id||Date.parse(nextCursor.before)!==Date.parse(messages[0].createdAt)||nextCursor.beforeId===cursor?.beforeId))throw invalidSocial();
   const readThroughId=r.readThroughId===null?null:identifier(r.readThroughId,180);if(readThroughId&&!messages.some(m=>m.id===readThroughId)||!readThroughId&&messages.length)throw invalidSocial();
   return {chatId:r.chatId as string,archived:boolean(r.archived),messages,nextCursor,readThroughId};
  },
  async report(id:string,messageId:string,reason:'unsafe'|'harassment'|'spam'|'fake'|'other',details:string,signal?:AbortSignal){
   if(!['unsafe','harassment','spam','fake','other'].includes(reason))throw invalidSocial();
   const r=await post('/trainings/report',{trainingId:tid(id),messageId:identifier(messageId,180),reason,details:string(details.trim(),800,true)},signal);
   if(r.ok!==true||typeof r.reportId!=='string'||!/^[a-f0-9]{64}$/.test(r.reportId))throw invalidSocial();
  },
  async read(id:string,messageId:string,signal?:AbortSignal){
   const r=await post('/trainings/read',{trainingId:tid(id),messageId:identifier(messageId,180)},signal);
   if(r.trainingId!==id||r.readThrough!==messageId)throw invalidSocial();return count(r.unreadCount);
  },
  async sendMessage(id:string,key:string,text:string,signal?:AbortSignal){
   const content=string(text.trim(),2000),r=groupMessage((await post('/trainings/send-message',{trainingId:tid(id),requestId:requestId(key),text:content},signal)).message);
   if(r.senderId!==uid||r.text!==content)throw invalidSocial();return r;
  }
 });
}
