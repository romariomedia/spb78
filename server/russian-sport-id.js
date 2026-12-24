import {claimFromPassport,claimFingerprint,verificationRequestId,applyVerifiedClaims} from './sport-id-verification.js';
import {sanitizeSportPassportDraft,levelLabel} from './sport-passport.js';
import {randomUUID} from 'node:crypto';
import {confirmedMedalProgress,grantMedalReward,medalDay,totalMedals} from './russian-medal-progress.js';
import {BETA_END} from '../shared/access-policy.js';
import {confirmedAscent,grantAscent} from './russian-ascent.js';
const PUBLIC_VERSION='SB78-SPORT-ID-PUBLIC-2026-10-26';

const fail=(code,status)=>Object.assign(Error(code),{code,status});
// Only server-reviewed requests can contribute a badge; the helper compares the
// fingerprint against the current passport and never exposes evidence or notes.
const verifiedProfile=(profile,raw)=>{
 const claims=Object.values(raw.sportVerificationRequests||{}).filter(r=>r.status==='approved').map(r=>({...r,status:'verified'}));
 const verified=applyVerifiedClaims(profile,claims);
 return {...profile,rankVerification:verified.rankVerification,declaredAchievements:verified.achievements};
};
export function createRussianSportIdService({pool,now=Date.now}){
 return {async verificationRequests(uid){
  const {rows:[u]}=await pool.query("SELECT raw_profile FROM sb78.users WHERE id=$1 AND status='active'",[uid]);
  if(!u||u.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
  return {requests:Object.values(u.raw_profile?.sportVerificationRequests||{}).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice(0,100)};
 },async requestVerification(uid,input={}){
  if(!['rank','achievement'].includes(input?.claimType))throw fail('SOCIAL_INVALID_INPUT',400);
  const officialUrl=typeof input.officialUrl==='string'?input.officialUrl.trim():'';
  const evidenceIds=input.evidenceIds??[];
  if(!Array.isArray(evidenceIds)||evidenceIds.length>5||new Set(evidenceIds).size!==evidenceIds.length||evidenceIds.some(id=>typeof id!=='string'||! /^(?:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(id)))throw fail('SOCIAL_INVALID_INPUT',400);
  let url;try{url=new URL(officialUrl);}catch{}
  if((officialUrl&&(!url||url.protocol!=='https:'||url.username||url.password||officialUrl.length>1500))||(!officialUrl&&!evidenceIds.length))throw fail('SOCIAL_INVALID_INPUT',400);
  const db=await pool.connect();
  try{
   await db.query('BEGIN');
   const {rows:[u]}=await db.query("SELECT raw_profile FROM sb78.users WHERE id=$1 AND status='active' FOR UPDATE",[uid]);
   if(!u||u.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
   const raw=u.raw_profile||{};
   let claim;try{claim=claimFromPassport(raw.sportPassport||{},input);}catch(e){throw fail('SOCIAL_INVALID_INPUT',e.status||400);}
   if(evidenceIds.length){
    const assets=await db.query("SELECT id FROM sb78.media_assets WHERE id=ANY($1::uuid[]) AND owner_user_id=$2 AND provider='supabase_storage' AND media_type='image' AND public_url='' AND metadata->>'visibility'='private' AND metadata->>'purpose'='sport-verification' FOR SHARE",[evidenceIds,uid]);
    if(assets.rowCount!==evidenceIds.length)throw fail('SOCIAL_EVIDENCE_NOT_FOUND',404);
   }
   const id=verificationRequestId(uid,claim),fingerprint=claimFingerprint(claim);
   const requests=raw.sportVerificationRequests||{};
   const prior=requests[id];
   if(prior?.status==='pending'&&prior.requestVersion&&prior.fingerprint===fingerprint)throw fail('SOCIAL_VERIFICATION_PENDING',409);
   if(prior?.status==='approved'&&prior.fingerprint===fingerprint)throw fail('SOCIAL_VERIFICATION_ALREADY_APPROVED',409);
   const request={id,...claim,fingerprint,requestVersion:randomUUID(),officialUrl,evidenceIds,note:typeof input.note==='string'?input.note.trim().slice(0,800):'',status:'pending',createdAt:new Date(now()).toISOString()};
   await db.query("UPDATE sb78.users SET raw_profile=jsonb_set(raw_profile,'{sportVerificationRequests}',$2::jsonb),updated_at=now() WHERE id=$1",[uid,JSON.stringify({...requests,[id]:request})]);
   await db.query('COMMIT');
   return {request};
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 },async publicPassport(slug){
  if(typeof slug!=='string'||! /^[a-f0-9]{32}$/.test(slug))throw fail('SOCIAL_PASSPORT_NOT_FOUND',404);
  const {rows:[u]}=await pool.query("SELECT display_name,raw_profile FROM sb78.users WHERE status='active' AND raw_profile#>>'{sportPassport,publicSlug}'=$1 AND raw_profile#>'{sportPassport,publicEnabled}'='true'::jsonb AND raw_profile#>'{sportPassport,publicConsent,active}'='true'::jsonb AND raw_profile#>>'{sportPassport,publicConsent,version}'=$2 AND raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb",[slug,PUBLIC_VERSION]);
  if(!u)throw fail('SOCIAL_PASSPORT_NOT_FOUND',404);
  const raw=u.raw_profile||{},draft=raw.sportPassport||{},sports=Array.isArray(raw.sports)?raw.sports:[];
  const p=verifiedProfile(sanitizeSportPassportDraft({...draft,mainSport:sports.includes(draft.mainSport)?draft.mainSport:''},sports),raw);
  return {sportId:{identity:{name:u.display_name||'Спортсмен'},profile:{mainSport:p.mainSport,level:p.level,levelLabel:levelLabel(p.level),rankTitle:p.rankTitle,rankVerification:p.rankVerification,yearsExperience:p.yearsExperience,declaredAchievements:p.declaredAchievements},stats:{totalWorkouts:Number(raw.totalWorkouts||0)},achievements:p.declaredAchievements,officialResults:[],public:{enabled:true,slug}}};
 },async publication(uid,body={}){
  const {operation,confirmed,version}=body;
  if(!['grant','revoke'].includes(operation))throw fail('SOCIAL_INVALID_INPUT',400);
  if(operation==='grant'&&(confirmed!==true||version!==PUBLIC_VERSION))throw fail('SOCIAL_CONSENT_REQUIRED',409);
  const db=await pool.connect();
  try{
   await db.query('BEGIN');
   const {rows:[u]}=await db.query("SELECT raw_profile FROM sb78.users WHERE id=$1 AND status='active' FOR UPDATE",[uid]);
   if(!u||u.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
   const raw=u.raw_profile||{},prior=raw.sportPassport||{},enabled=operation==='grant';
   const slug=enabled?randomUUID().replace(/-/g,''):'';
   const at=new Date(now()).toISOString();
   const profile={...prior,publicEnabled:enabled,publicSlug:slug,publicConsent:{active:enabled,version:PUBLIC_VERSION,occurredAt:at}};
   await db.query("UPDATE sb78.users SET raw_profile=jsonb_set(raw_profile,'{sportPassport}',$2::jsonb),updated_at=now() WHERE id=$1",[uid,JSON.stringify(profile)]);
   await db.query('INSERT INTO sb78.sport_passport_consent_events(id,user_id,action,version,public_slug,occurred_at) VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),uid,operation,PUBLIC_VERSION,enabled?slug:prior.publicSlug||null,at]);
   await db.query('COMMIT');
   return {publicEnabled:enabled,publicSlug:slug,version:PUBLIC_VERSION};
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 },async updatePassport(uid,input={}){
  if(!input||typeof input!=='object'||Array.isArray(input))throw fail('SOCIAL_INVALID_INPUT',400);
  const db=await pool.connect();
  try{
   await db.query('BEGIN');
   const {rows:[u]}=await db.query("SELECT raw_profile FROM sb78.users WHERE id=$1 AND status='active' FOR UPDATE",[uid]);
   if(!u||u.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
   const raw=u.raw_profile||{},sports=Array.isArray(raw.sports)?raw.sports:[];
   let profile;
   try{profile=sanitizeSportPassportDraft({...input,publicEnabled:raw.sportPassport?.publicConsent?.active===true&&raw.sportPassport?.publicConsent?.version===PUBLIC_VERSION,publicSlug:raw.sportPassport?.publicSlug||''},sports);profile.publicConsent=raw.sportPassport?.publicConsent||null;
    if(new Set(profile.declaredAchievements.map(a=>a.id)).size!==profile.declaredAchievements.length)throw Error('Duplicate achievement ID');}
   catch{throw fail('SOCIAL_INVALID_INPUT',400);}
   await db.query("UPDATE sb78.users SET raw_profile=jsonb_set(raw_profile,'{sportPassport}',$2::jsonb),updated_at=now() WHERE id=$1",[uid,JSON.stringify(profile)]);
   await db.query('COMMIT');
   return {profile:{...verifiedProfile(profile,raw),levelLabel:levelLabel(profile.level)}};
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 },async state(uid){
  const db=await pool.connect();
  try{
   await db.query('BEGIN');
   const {rows:[u]}=await db.query("SELECT raw_profile,premium_until FROM sb78.users WHERE id=$1 AND status='active' FOR SHARE",[uid]);
   if(!u||u.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
   const raw=u.raw_profile||{},at=now(),progress=await confirmedMedalProgress(db,uid,at),ascent=await confirmedAscent(db,uid,at,raw);
   const draft=raw.sportPassport||{},sports=Array.isArray(raw.sports)?raw.sports:[];
   const profile=sanitizeSportPassportDraft({...draft,mainSport:sports.includes(draft.mainSport)?draft.mainSport:'',publicEnabled:draft.publicConsent?.active===true&&draft.publicConsent?.version===PUBLIC_VERSION,publicSlug:draft.publicConsent?.active===true&&draft.publicConsent?.version===PUBLIC_VERSION?draft.publicSlug:''},sports);
   const result={profile:{...verifiedProfile(profile,raw),levelLabel:levelLabel(profile.level)},progress,medals:totalMedals(progress),totalWorkouts:Number(raw.totalWorkouts||0),premiumUntil:u.premium_until,ascent};
   await db.query('COMMIT');return result;
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 },async ascentClaim(uid,input={}){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length)throw fail('SOCIAL_INVALID_INPUT',400);
  const db=await pool.connect();
  try{
   await db.query('BEGIN');
   const {rows:[u]}=await db.query("SELECT raw_profile,premium_until FROM sb78.users WHERE id=$1 AND status='active' FOR UPDATE",[uid]);
   if(!u||u.raw_profile?.isSuspended===true||u.raw_profile?.isDemo===true)throw fail('SOCIAL_ACCESS_DENIED',403);
   const result=await grantAscent(db,uid,now(),u);
   await db.query('COMMIT');return result;
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 },async rewards(uid){
  const {rows}=await pool.query("SELECT r.code,r.tier,r.premium_days,r.created_at,r.redeemed_at FROM sb78.medal_rewards r JOIN sb78.users u ON u.id=r.user_id WHERE r.user_id=$1 AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb ORDER BY r.created_at DESC,r.code LIMIT 100",[uid]);
  return {rewards:rows.map(r=>({code:r.code,tier:r.tier,days:r.premium_days,createdAt:r.created_at,redeemedAt:r.redeemed_at}))};
 },async redeem(uid,{code}={}){
  if(typeof code!=='string'||!/^SB-[A-F0-9]{16}$/.test(code))throw fail('SOCIAL_INVALID_INPUT',400);
  const at=now();
  if(at<BETA_END)throw fail('SOCIAL_REWARD_NOT_AVAILABLE',409);
  const db=await pool.connect();
  try{
   await db.query('BEGIN');
   const {rows:[u]}=await db.query("SELECT premium_until,raw_profile FROM sb78.users WHERE id=$1 AND status='active' FOR UPDATE",[uid]);
   if(!u||u.raw_profile?.isSuspended===true||u.raw_profile?.isDemo===true)throw fail('SOCIAL_ACCESS_DENIED',403);
   const {rows:[reward]}=await db.query('SELECT premium_days,redeemed_at FROM sb78.medal_rewards WHERE code=$1 AND user_id=$2 FOR UPDATE',[code,uid]);
   if(!reward)throw fail('SOCIAL_REWARD_NOT_FOUND',404);
   if(reward.redeemed_at)throw fail('SOCIAL_REWARD_ALREADY_REDEEMED',409);
   const until=new Date(Math.max(at,u.premium_until?new Date(u.premium_until).getTime():0)+reward.premium_days*86400000);
   await db.query('UPDATE sb78.medal_rewards SET redeemed_at=$3 WHERE code=$1 AND user_id=$2',[code,uid,new Date(at)]);
   await db.query("UPDATE sb78.users SET premium_until=$2,subscription_plan='premium',updated_at=now() WHERE id=$1",[uid,until]);
   await db.query("INSERT INTO sb78.billing_ledger(id,event_type,owner_user_id,subject_type,subject_id,amount_rub,created_at,payload) VALUES($1,'premium_medal_redemption',$2,'premium',$2,0,$3,$4::jsonb)",['premium:medal:'+code,uid,new Date(at),JSON.stringify({days:reward.premium_days,premiumUntil:until.toISOString(),previousUntil:u.premium_until?new Date(u.premium_until).toISOString():null})]);
   await db.query('COMMIT');
   return {code,days:reward.premium_days,premiumUntil:until.toISOString()};
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 },async claim(uid){
  const db=await pool.connect();
  try{
   await db.query('BEGIN');
   const {rows:[u]}=await db.query("SELECT raw_profile,premium_until FROM sb78.users WHERE id=$1 AND status='active' FOR UPDATE",[uid]);
   if(!u||u.raw_profile?.isSuspended===true||u.raw_profile?.isDemo===true)throw fail('SOCIAL_ACCESS_DENIED',403);
   const at=now(),today=medalDay(at),before=await confirmedMedalProgress(db,uid,at),tier=before.tier;
   const inserted=await db.query('INSERT INTO sb78.daily_medal_claims(user_id,claim_day,tier,created_at) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING claim_day',[uid,today,tier,new Date(at)]);
   if(!inserted.rowCount){const {ascent,premiumUntil}=await grantAscent(db,uid,at,u);await db.query('COMMIT');return {progress:before,medals:totalMedals(before),streak:before.cycleDays,rewardGiven:false,promoted:false,newTier:tier,promo:null,ascent,premiumUntil};}
   let next=await confirmedMedalProgress(db,uid,at),promo=null;
   promo=await grantMedalReward(db,uid,at,next);
   if(promo)next=await confirmedMedalProgress(db,uid,at);
   const medals=totalMedals(next);
   // Profile fields are a display cache, never an input to economic entitlement.
   await db.query('UPDATE sb78.users SET raw_profile=raw_profile || $2::jsonb,updated_at=now() WHERE id=$1',[uid,JSON.stringify({medalProgress:next,totalDailyMedals:medals,dailyMedalStreak:next.cycleDays,medalTier:next.tier,lastClaimedDate:today,lastLoginTimestamp:at})]);
   const {ascent,premiumUntil}=await grantAscent(db,uid,at,u);
   await db.query('COMMIT');
   return {progress:next,medals,streak:next.cycleDays,rewardGiven:true,tierEarned:tier,promoted:next.tier!==tier,newTier:next.tier,promo,ascent,premiumUntil};
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 }};
}
