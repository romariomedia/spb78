import {ascentLevel,ASCENT_MAX_LEVEL} from '../../shared/ascent-policy.js';
import {createRussianSessionTransport,RussianClientError} from './russianSessionTransport';
import {object,string,boolean,count,number,timestamp,nullableDate,array,invalidSocial,type RussianClientOptions} from './russianSocialValues';
export const PASSPORT_PUBLIC_VERSION='SB78-SPORT-ID-PUBLIC-2026-10-26';
const levels=['beginner','amateur','advanced','competitive','pro'] as const;
const tiers=['bronze','silver','gold'] as const;
type Tier=typeof tiers[number];
export type PassportDraft={mainSport:string;level:typeof levels[number];rankTitle:string;yearsExperience:number;declaredAchievements:{id:string;title:string;date:string;sport:string;placement:string}[]};
export type EvidenceInput={officialUrl?:string;note?:string;evidenceIds:string[]};
export const uuid=(v:unknown)=>{const s=string(v,36);if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s))throw invalidSocial();return s;};
export const hash=(v:unknown)=>{const s=string(v,64);if(!/^[a-f0-9]{64}$/.test(s))throw invalidSocial();return s;};
export const slug=(v:unknown)=>{const s=string(v,32);if(!/^[a-f0-9]{32}$/.test(s))throw invalidSocial();return s;};
const tier=(v:unknown):Tier=>{if(v!=='bronze'&&v!=='silver'&&v!=='gold')throw invalidSocial();return v;};
const verification=(v:unknown)=>{if(v!=='declared'&&v!=='verified')throw invalidSocial();return v;};
const day=(v:unknown)=>{const s=string(v,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)throw invalidSocial();return s;};
function achievement(v:unknown){const r=object(v);return {id:string(r.id,80),title:string(r.title,180),date:string(r.date,10,true),sport:string(r.sport,80,true),placement:string(r.placement,80,true)};}
function draft(v:PassportDraft){
 const r=object(v);if(Object.keys(r).some(k=>!['mainSport','level','rankTitle','yearsExperience','declaredAchievements'].includes(k)))throw Error('Недопустимые поля СПОРТИВНОГО ID.');
 if(!levels.includes(v.level))throw invalidSocial();
 const declaredAchievements=array(v.declaredAchievements,30,x=>{const a=object(x);if(Object.keys(a).some(k=>!['id','title','date','sport','placement'].includes(k)))throw invalidSocial();const value=achievement(a);if(value.title.trim().length<2)throw invalidSocial();return value;});
 if(new Set(declaredAchievements.map(x=>x.id)).size!==declaredAchievements.length)throw invalidSocial();
 return {mainSport:string(v.mainSport,80,true),level:v.level,rankTitle:string(v.rankTitle,120,true),yearsExperience:number(count(v.yearsExperience),0,80),declaredAchievements};
}
function passport(v:unknown){
 const r=object(v),level=r.level as PassportDraft['level'],publicEnabled=boolean(r.publicEnabled);
 if(!levels.includes(level))throw invalidSocial();
 const publicSlug=publicEnabled?slug(r.publicSlug):string(r.publicSlug,0,true);
 const declaredAchievements=array(r.declaredAchievements,30,x=>({...achievement(x),verification:verification(object(x).verification)}));
 if(new Set(declaredAchievements.map(x=>x.id)).size!==declaredAchievements.length)throw invalidSocial();
 return {mainSport:string(r.mainSport,80,true),level,levelLabel:string(r.levelLabel,100),rankTitle:string(r.rankTitle,120,true),rankVerification:verification(r.rankVerification),yearsExperience:number(count(r.yearsExperience),0,80),declaredAchievements,publicEnabled,publicSlug};
}
function totals(v:unknown){const r=object(v);return {bronze:count(r.bronze),silver:count(r.silver),gold:count(r.gold)};}
function progress(v:unknown){
 const r=object(v);return {tier:tier(r.tier),cycleDays:count(r.cycleDays),cycleWorkouts:count(r.cycleWorkouts),totals:totals(r.totals),cyclesCompleted:totals(r.cyclesCompleted),lastClaimDayKey:r.lastClaimDayKey==null?null:day(r.lastClaimDayKey),lastWorkoutDayKey:r.lastWorkoutDayKey==null?null:day(r.lastWorkoutDayKey),hasWorkoutEver:boolean(r.hasWorkoutEver??false)};
}
const medalCount=(p:ReturnType<typeof progress>)=>tiers.reduce((s,t)=>s+p.totals[t],0);
export type AscentMerchStatus='pending'|'ready'|'fulfilled';
export type AscentState={medals:number;workouts:number;level:number;eligible:boolean;rewardEnabled:boolean;reward:{grantedAt:string;premiumUntil:string;merchStatus:AscentMerchStatus}|null};
export function parseAscentState(value:unknown):AscentState{
 const r=object(value),medals=count(r.medals),workouts=count(r.workouts),level=number(count(r.level),1,ASCENT_MAX_LEVEL),eligible=boolean(r.eligible),rewardEnabled=boolean(r.rewardEnabled);
 if(level!==ascentLevel(medals,workouts)||eligible&&level!==ASCENT_MAX_LEVEL)throw invalidSocial();
 const raw=r.reward===null?null:object(r.reward);let reward:AscentState['reward']=null;
 if(raw){const merchStatus=raw.merchStatus;if(merchStatus!=='pending'&&merchStatus!=='ready'&&merchStatus!=='fulfilled')throw invalidSocial();const grantedAt=timestamp(raw.grantedAt),premiumUntil=timestamp(raw.premiumUntil);if(Date.parse(premiumUntil)<=Date.parse(grantedAt)||level!==ASCENT_MAX_LEVEL)throw invalidSocial();reward={grantedAt,premiumUntil,merchStatus};}
 return {medals,workouts,level,eligible,rewardEnabled,reward};
}

const rewardCode=(v:unknown)=>{const s=string(v,19);if(!/^SB-[A-F0-9]{16}$/.test(s))throw invalidSocial();return s;};
export function evidenceInput(input:EvidenceInput,trainer=false){
 const ids=array(input.evidenceIds,5,uuid),officialUrl=string(input.officialUrl??'',1500,true).trim(),note=string(input.note??'',800,true).trim();
 if(new Set(ids).size!==ids.length||trainer&&(!ids.length||note.length<5)||!ids.length&&!officialUrl)throw Error('Добавьте подтверждающие материалы.');
 if(officialUrl){const u=new URL(officialUrl);if(u.protocol!=='https:'||u.username||u.password)throw Error('Используйте HTTPS-ссылку на источник.');}
 return {evidenceIds:ids,officialUrl,note};
}
export function verificationRequest(v:unknown){
 const r=object(v),claimType=r.claimType,status=r.status;
 if(claimType!=='rank'&&claimType!=='achievement'&&claimType!=='trainer'||status!=='pending'&&status!=='approved'&&status!=='rejected'&&status!=='revoked'&&status!=='cancelled')throw invalidSocial();
 const evidenceIds=array(r.evidenceIds??[],5,uuid);if(new Set(evidenceIds).size!==evidenceIds.length)throw invalidSocial();
 return {id:hash(r.id),requestVersion:uuid(r.requestVersion),claimType,claimId:string(r.claimId,100),status,title:string(r.title,180),sport:string(r.sport,1000,true),note:string(r.note??'',800,true),officialUrl:string(r.officialUrl??'',1500,true),evidenceIds,createdAt:timestamp(r.createdAt),reviewNote:string(r.reviewNote??'',800,true),trainerLevel:string(r.trainerLevel??'',20,true)};
}
export function createRussianSportIdClient(options:RussianClientOptions){
 const {uid,sessionId,request}=options,api=createRussianSessionTransport(options);
 const get=async(path:string,signal?:AbortSignal)=>object(await api.get(uid,sessionId,path,signal));
 const post=async(path:string,body:Record<string,unknown>,signal?:AbortSignal)=>object(await api.post(uid,sessionId,path,body,signal));
 return Object.freeze({
  async state(signal?:AbortSignal){const r=await get('/sport-id/state',signal),p=progress(r.progress),medals=count(r.medals);if(medalCount(p)!==medals)throw invalidSocial();const ascent=r.ascent===undefined?null:parseAscentState(r.ascent);if(ascent&&ascent.medals!==medals)throw invalidSocial();return {profile:passport(r.profile),progress:p,medals,totalWorkouts:count(r.totalWorkouts),premiumUntil:nullableDate(r.premiumUntil),ascent};},
  async claimAscent(signal?:AbortSignal){const r=await post('/sport-id/ascent/claim',{},signal),ascent=parseAscentState(r.ascent),premiumUntil=nullableDate(r.premiumUntil);if(ascent.reward&&!premiumUntil||!ascent.reward&&ascent.eligible&&ascent.rewardEnabled)throw invalidSocial();return {ascent,premiumUntil};},
  async save(input:PassportDraft,signal?:AbortSignal){return passport((await post('/sport-id/profile',draft(input),signal)).profile);},
  async publication(enabled:boolean,confirmed=false,signal?:AbortSignal){
   if(typeof enabled!=='boolean'||enabled&&confirmed!==true)throw Error('Подтвердите отдельное согласие на публичный паспорт.');
   const r=await post('/sport-id/publication',enabled?{operation:'grant',confirmed:true,version:PASSPORT_PUBLIC_VERSION}:{operation:'revoke'},signal);
   if(r.publicEnabled!==enabled||r.version!==PASSPORT_PUBLIC_VERSION)throw invalidSocial();return {publicEnabled:enabled,publicSlug:enabled?slug(r.publicSlug):string(r.publicSlug,0,true)};
  },
  async requests(signal?:AbortSignal){const r=await get('/sport-id/verification/requests',signal),requests=array(r.requests,100,verificationRequest);if(new Set(requests.map(x=>x.id)).size!==requests.length)throw invalidSocial();return requests;},
  async requestVerification(input:EvidenceInput&{claimType:'rank'|'achievement';claimId?:string},signal?:AbortSignal){
   if(input.claimType!=='rank'&&input.claimType!=='achievement')throw invalidSocial();
   const claimId=input.claimType==='rank'?'rank':string(input.claimId,100),r=verificationRequest((await post('/sport-id/verification/request',{claimType:input.claimType,claimId,...evidenceInput(input)},signal)).request);
   if(r.claimType!==input.claimType||r.claimId!==claimId||r.status!=='pending')throw invalidSocial();return r;
  },
  // Private JPEG/PNG/WebP evidence only. Host must supply trusted transport.
  async uploadEvidence(file:Blob,signal?:AbortSignal){
   if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<1||file.size>10*1024*1024)throw Error('Документ: JPEG, PNG или WebP до 10 МБ.');
   const c=new AbortController(),abort=()=>c.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,30000);
   const check=async()=>{if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');const s=await api.requireSession(uid,sessionId);if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');return s;};
   try{
    const s=await check(),response=await request('/sport-id/verification/evidence',{method:'POST',headers:{Authorization:'Bearer '+s.accessToken,'Content-Type':file.type},body:file,signal:c.signal,cache:'no-store',redirect:'error'});
    await check();if(!response.headers.get('content-type')?.toLowerCase().includes('application/json'))throw invalidSocial();const r=object(await response.json());await check();
    if(!response.ok)throw new RussianClientError(response.status,typeof r.error==='string'?r.error:'UNAVAILABLE');
    if(r.mediaType!=='image'||r.mimeType!=='image/jpeg'||'publicUrl' in r||'url' in r)throw invalidSocial();
    return {id:uuid(r.id),bytes:number(count(r.bytes),1,10*1024*1024),mimeType:'image/jpeg' as const};
   }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  },
  async claim(signal?:AbortSignal){
   const r=await post('/sport-id/claim',{},signal),p=progress(r.progress),medals=count(r.medals),streak=count(r.streak),rewardGiven=boolean(r.rewardGiven),promoted=boolean(r.promoted),newTier=tier(r.newTier);
   if(medals!==medalCount(p)||streak!==p.cycleDays||newTier!==p.tier||!rewardGiven&&(promoted||r.promo!==null))throw invalidSocial();
   const promo=r.promo===null?null:object(r.promo);
   if(promo&&(promo.ownerId!==uid||promo.source!=='streak'))throw invalidSocial();
   return {progress:p,medals,streak,rewardGiven,promoted,newTier,tierEarned:r.tierEarned===undefined?undefined:tier(r.tierEarned),promo:promo?{code:rewardCode(promo.code),days:number(count(promo.days),1,365),createdAt:timestamp(promo.createdAt)}:null};
  },
  async rewards(signal?:AbortSignal){const r=await get('/sport-id/rewards',signal);return array(r.rewards,100,v=>{const x=object(v);return {code:rewardCode(x.code),tier:tier(x.tier),days:number(count(x.days),1,365),createdAt:timestamp(x.createdAt),redeemedAt:nullableDate(x.redeemedAt)};});},
  async redeem(code:string,signal?:AbortSignal){const r=await post('/sport-id/redeem',{code:rewardCode(code)},signal);if(r.code!==code)throw invalidSocial();return {code,days:number(count(r.days),1,365),premiumUntil:timestamp(r.premiumUntil)};}
 });
}
