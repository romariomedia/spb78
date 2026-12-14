import {claimFromPassport,claimFingerprint,verificationRequestId,applyVerifiedClaims} from './sport-id-verification.js';
import {sanitizeSportPassportDraft,levelLabel} from './sport-passport.js';
import {randomUUID} from 'node:crypto';
import {trainingDay} from '../shared/cities.js';
const PUBLIC_VERSION='SB78-SPORT-ID-PUBLIC-2026-10-26';
const config={bronze:{workouts:0,days:5},silver:{workouts:3,days:7},gold:{workouts:5,days:30}};
const initial=()=>({tier:'bronze',cycleDays:0,cycleWorkouts:0,totals:{bronze:0,silver:0,gold:0},cyclesCompleted:{bronze:0,silver:0,gold:0},lastClaimDayKey:null,hasWorkoutEver:false});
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
  const {rows:[u]}=await pool.query("SELECT raw_profile,premium_until FROM sb78.users WHERE id=$1 AND status='active'",[uid]);
  if(!u||u.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
  const raw=u.raw_profile||{},progress=raw.medalProgress||initial();
  const draft=raw.sportPassport||{};
  const sports=Array.isArray(raw.sports)?raw.sports:[];
  const profile=sanitizeSportPassportDraft({...draft,mainSport:sports.includes(draft.mainSport)?draft.mainSport:'',publicEnabled:draft.publicConsent?.active===true&&draft.publicConsent?.version===PUBLIC_VERSION,publicSlug:draft.publicConsent?.active===true&&draft.publicConsent?.version===PUBLIC_VERSION?draft.publicSlug:''},sports);
  return {profile:{...verifiedProfile(profile,raw),levelLabel:levelLabel(profile.level)},progress,medals:Object.values(progress.totals).reduce((a,b)=>a+Number(b||0),0),totalWorkouts:Number(raw.totalWorkouts||0),premiumUntil:u.premium_until};
 },async rewards(uid){
  const {rows}=await pool.query("SELECT r.code,r.tier,r.premium_days,r.created_at,r.redeemed_at FROM sb78.medal_rewards r JOIN sb78.users u ON u.id=r.user_id WHERE r.user_id=$1 AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb ORDER BY r.created_at DESC,r.code LIMIT 100",[uid]);
  return {rewards:rows.map(r=>({code:r.code,tier:r.tier,days:r.premium_days,createdAt:r.created_at,redeemedAt:r.redeemed_at}))};
 },async redeem(uid,{code}={}){
  if(typeof code!=='string'||!/^SB-[A-F0-9]{16}$/.test(code))throw fail('SOCIAL_INVALID_INPUT',400);
  const at=now();
  if(at<Date.parse('2027-01-01T00:00:00+03:00'))throw fail('SOCIAL_REWARD_NOT_AVAILABLE',409);
  const db=await pool.connect();
  try{
   await db.query('BEGIN');
   const {rows:[u]}=await db.query("SELECT premium_until,raw_profile FROM sb78.users WHERE id=$1 AND status='active' FOR UPDATE",[uid]);
   if(!u||u.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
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
   const {rows:[u]}=await db.query("SELECT raw_profile FROM sb78.users WHERE id=$1 AND status='active' FOR UPDATE",[uid]);
   if(!u||u.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
   const at=now(),today=trainingDay({locationName:'Санкт-Петербург'},at);
   const yesterday=new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10);
   const raw=u.raw_profile||{},p=raw.medalProgress||initial();
   const total=x=>Object.values(x.totals).reduce((a,b)=>a+Number(b||0),0);
   const tier=p.tier,cfg=config[tier];
   const inserted=await db.query('INSERT INTO sb78.daily_medal_claims(user_id,claim_day,tier) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING claim_day',[uid,today,tier]);
   if(!inserted.rowCount){await db.query('COMMIT');return {progress:p,medals:total(p),streak:p.cycleDays,rewardGiven:false,promoted:false,newTier:tier,promo:null};}
   const reset=p.lastClaimDayKey&&p.lastClaimDayKey!==yesterday;
   const next={...p,cycleDays:(reset?0:Number(p.cycleDays||0))+1,cycleWorkouts:reset?(p.lastWorkoutDayKey===today?1:0):Number(p.cycleWorkouts||0),lastClaimDayKey:today,lastClaimTimestamp:at,hasWorkoutEver:p.hasWorkoutEver||Number(raw.totalWorkouts||0)>0,totals:{...p.totals,[tier]:Number(p.totals[tier]||0)+1}};
   let promo=null;
   if(next.cycleDays>=7&&next.cycleWorkouts>=cfg.workouts){
    const code='SB-'+randomUUID().replace(/-/g,'').slice(0,16).toUpperCase();
    await db.query('INSERT INTO sb78.medal_rewards(code,user_id,claim_day,tier,premium_days) VALUES($1,$2,$3,$4,$5)',[code,uid,today,tier,cfg.days]);
    promo={code,days:cfg.days,source:'streak',ownerId:uid,createdAt:new Date(at).toISOString()};
    next.cyclesCompleted={...p.cyclesCompleted,[tier]:Number(p.cyclesCompleted[tier]||0)+1};
    next.tier=tier==='bronze'&&next.hasWorkoutEver?'silver':tier==='silver'?'gold':tier;
    next.cycleDays=0;next.cycleWorkouts=0;
   }
   const medals=total(next);
   await db.query('UPDATE sb78.users SET raw_profile=raw_profile || $2::jsonb,updated_at=now() WHERE id=$1',[uid,JSON.stringify({medalProgress:next,totalDailyMedals:medals,dailyMedalStreak:next.cycleDays,medalTier:next.tier,lastClaimedDate:today,lastLoginTimestamp:at})]);
   await db.query('COMMIT');
   return {progress:next,medals,streak:next.cycleDays,rewardGiven:true,tierEarned:tier,promoted:next.tier!==tier,newTier:next.tier,promo};
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 }};
}
