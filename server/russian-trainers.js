import {randomUUID} from 'node:crypto';
import {validSportName} from '../shared/app-sports-catalog.js';
import {readSportsCatalog} from './russian-presentation.js';
import {isTrainerLevel} from '../shared/trainer-levels.js';
import {claimFingerprint,claimFromPassport,verificationRequestId} from './sport-id-verification.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const claimKey={claimType:'trainer',claimId:'trainer'};
const blank=()=>({enabled:false,sports:[],status:'declared',trainerLevel:'',verifiedAt:''});
const text=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
function config(input,catalog,old){
 if(typeof input?.enabled!=='boolean'||!Array.isArray(input.sports)||input.sports.length>20||new Set(input.sports).size!==input.sports.length||input.sports.some(s=>!validSportName(s)||!catalog.entries.some(e=>e.name===s&&(e.active||old.sports?.includes(s)))))throw fail('SOCIAL_INVALID_INPUT');
 const requested=input.enabled?input.sports:[],previous=old.sports||[];
 const sports=requested.length===previous.length&&requested.every(s=>previous.includes(s))?[...previous]:catalog.entries.filter(e=>requested.includes(e.name)).map(e=>e.name);
 if(input.enabled&&!sports.length)throw fail('SOCIAL_INVALID_INPUT');
 return {enabled:input.enabled,sports};
}
async function account(db,uid,lock=false){
 const {rows:[row]}=await db.query("SELECT raw_profile FROM sb78.users WHERE id=$1 AND status='active'"+(lock?' FOR UPDATE':''),[uid]);
 if(!row||row.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
 return row.raw_profile||{};
}
export function verifiedRussianTrainer(raw={}){
 const t=raw.personalTrainer,requests=raw.sportVerificationRequests||{};
 if(raw.isSuspended||raw.isDemo||t?.enabled!==true||t.status!=='verified'||!isTrainerLevel(t.trainerLevel))return null;
 let claim;try{claim=claimFromPassport({},claimKey,t);}catch{return null;}
 const approved=Object.values(requests).find(r=>r.claimType==='trainer'&&r.claimId==='trainer'&&r.status==='approved'&&r.fingerprint===claimFingerprint(claim)&&r.trainerLevel===t.trainerLevel);
 if(!approved)return null;
 return {enabled:true,status:'verified',trainerLevel:t.trainerLevel,sports:t.sports.filter(validSportName),verifiedAt:t.verifiedAt||'',hourlyRate:Number.isSafeInteger(t.hourlyRate)&&t.hourlyRate>0?t.hourlyRate:null,serviceDescription:text(t.serviceDescription,1200)};
}
/** Operator-only stage; catalogue publication and booking need consent and billing migration. */
export function createRussianTrainerService({pool,now=Date.now}={}){
 if(!pool)throw fail('SOCIAL_NOT_CONFIGURED',503);
 const state=(uid,raw)=>({trainer:raw.personalTrainer||blank(),request:raw.sportVerificationRequests?.[verificationRequestId(uid,claimKey)]||null});
 const mutate=async(uid,work)=>{
  const db=await pool.connect();
  try{
   await db.query('BEGIN');const raw=await account(db,uid,true);
   const id=verificationRequestId(uid,claimKey),requests=raw.sportVerificationRequests||{},old=raw.personalTrainer||blank(),prior=requests[id]||null;
   const result=await work({db,id,old,prior,raw,at:new Date(now()).toISOString()});
   if(result.changed){
    const next={...raw,personalTrainer:result.trainer,sportVerificationRequests:{...requests,...(result.request?{[id]:result.request}:{})}};
    await db.query('UPDATE sb78.users SET raw_profile=$2::jsonb,updated_at=now() WHERE id=$1',[uid,JSON.stringify(next)]);
   }
   await db.query('COMMIT');return {trainer:result.trainer,request:result.request||null};
  }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
 };
 return Object.freeze({
  async read(uid){return state(uid,await account(pool,uid));},
  async save(uid,input={}){
   return mutate(uid,async({db,old,prior,at})=>{
    const next=config(input,await readSportsCatalog(db),old);
    if(old.enabled===next.enabled&&JSON.stringify(old.sports)===JSON.stringify(next.sports))return {trainer:old,request:prior};
    const request=prior&&['pending','approved'].includes(prior.status)?{...prior,status:prior.status==='approved'?'revoked':'cancelled',trainerLevel:'',requestVersion:randomUUID(),reviewNote:'Дисциплины или статус тренера изменены пользователем.',reviewedAt:at}:prior;
    return {changed:true,trainer:{...old,...next,status:'declared',trainerLevel:'',verifiedAt:''},request};
   });
  },
  async submit(uid,input={}){
   const evidenceIds=input?.evidenceIds,note=text(input?.note,800),officialUrl=text(input?.officialUrl,1501);
   if(!Array.isArray(evidenceIds)||evidenceIds.length<1||evidenceIds.length>5||new Set(evidenceIds).size!==evidenceIds.length||!evidenceIds.every(uuid)||note.length<5)throw fail('SOCIAL_INVALID_INPUT');
   if(officialUrl){let url;try{url=new URL(officialUrl);}catch{}if(!url||url.protocol!=='https:'||url.username||url.password||officialUrl.length>1500)throw fail('SOCIAL_INVALID_INPUT');}
   return mutate(uid,async({db,id,old,prior,at})=>{
    if(!old.enabled||!old.sports?.length)throw fail('SOCIAL_TRAINER_DISABLED',409);
    if(old.status==='verified')throw fail('SOCIAL_VERIFICATION_ALREADY_APPROVED',409);
    if(prior?.status==='pending')throw fail('SOCIAL_VERIFICATION_PENDING',409);
    const assets=await db.query("SELECT id FROM sb78.media_assets WHERE id=ANY($1::uuid[]) AND owner_user_id=$2 AND provider='supabase_storage' AND media_type='image' AND public_url='' AND metadata->>'visibility'='private' AND metadata->>'purpose'='sport-verification' FOR SHARE",[evidenceIds,uid]);
    if(assets.rowCount!==evidenceIds.length)throw fail('SOCIAL_EVIDENCE_NOT_FOUND',404);
    const claim=claimFromPassport({},claimKey,old);
    const request={id,...claim,fingerprint:claimFingerprint(claim),requestVersion:randomUUID(),evidenceIds,officialUrl,note,status:'pending',createdAt:at};
    return {changed:true,trainer:{...old,status:'pending',trainerLevel:'',verifiedAt:''},request};
   });
  },
  async cancel(uid){return mutate(uid,async({old,prior,at})=>{
   if(prior?.status!=='pending')throw fail('SOCIAL_VERIFICATION_STALE',409);
   return {changed:true,trainer:{...old,status:'declared',trainerLevel:'',verifiedAt:''},request:{...prior,status:'cancelled',requestVersion:randomUUID(),reviewedAt:at}};
  });},
  async services(uid,input={}){
   if(!Number.isSafeInteger(input?.hourlyRate)||input.hourlyRate<1||input.hourlyRate>1000000)throw fail('SOCIAL_INVALID_INPUT');
   return mutate(uid,async({old,prior})=>{
    if(!old.enabled)throw fail('SOCIAL_TRAINER_DISABLED',409);
    return {changed:true,trainer:{...old,hourlyRate:input.hourlyRate,serviceDescription:text(input.serviceDescription,1200)},request:prior};
   });
  }
 });
}
