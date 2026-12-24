import {randomUUID} from 'node:crypto';
import {ASCENT_MAX_LEVEL,ASCENT_PREMIUM_DAYS,ascentLevel} from '../shared/ascent-policy.js';
import {BETA_END} from '../shared/access-policy.js';
import {medalDay} from './russian-medal-progress.js';
const fail=(code,status)=>Object.assign(Error(code),{code,status});
const iso=value=>new Date(value).toISOString();
const idOk=value=>typeof value==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(value);
const asReward=r=>r?{grantedAt:iso(r.granted_at),premiumUntil:iso(r.premium_until),merchStatus:r.merch_status}:null;
const asSettings=r=>({enabled:r.enabled,updatedAt:iso(r.updated_at)});
const asItem=r=>({userId:r.user_id,name:r.display_name||'Спортсмен',...asReward(r),updatedAt:iso(r.merch_updated_at)});
const rewardFor=async(db,uid)=>(await db.query('SELECT granted_at,premium_until,merch_status FROM sb78.ascent_rewards WHERE user_id=$1',[uid])).rows[0];
async function settings(db,lock=''){
 const {rows:[r]}=await db.query('SELECT enabled,updated_at FROM sb78.ascent_settings WHERE id=1'+lock);
 if(!r)throw fail('ASCENT_SETTINGS_UNAVAILABLE',503);return r;
}
/** Release startup must fail closed if migration 085 is not installed. */
export async function verifyAscentSchema(pool){
 await settings(pool);
 await pool.query('SELECT user_id,medals_at_grant,workouts_at_grant,granted_at,premium_until,merch_status,merch_updated_at FROM sb78.ascent_rewards LIMIT 0');
}
/** Caller holds the active user row lock (share for state, update for grants).
 * Only immutable claims and distinct actual training grants count. Profile
 * counters, attendance alone, GPS, medal cycles and BOX are not inputs. */
export async function confirmedAscent(db,uid,at,raw,{lockSettings=false}={}){
 const policy=await settings(db,lockSettings?' FOR SHARE':'');
 const {rows:[counts]}=await db.query(`SELECT
  (SELECT count(*)::int FROM sb78.daily_medal_claims WHERE user_id=$1 AND claim_day<=$2 AND created_at<=$3) AS medals,
  (SELECT count(DISTINCT training_id)::int FROM sb78.training_credits WHERE user_id=$1 AND credited_at<=$3) AS workouts`,[uid,medalDay(at),new Date(at)]);
 const demo=raw?.isDemo===true,medals=counts.medals,workouts=counts.workouts,level=ascentLevel(medals,workouts);
 return {medals,workouts,level,eligible:!demo&&level===ASCENT_MAX_LEVEL,rewardEnabled:policy.enabled&&at>=BETA_END,reward:demo?null:asReward(await rewardFor(db,uid))};
}
/** Same transaction as medal/training mutation, serialized by the user row.
 * Separate immutable entitlement and zero-value ledger record, never a paid
 * subscription or BOX source; a failed write rolls back the entire grant. */
export async function grantAscent(db,uid,at,user){
 const raw=user.raw_profile||{};
 let ascent=await confirmedAscent(db,uid,at,raw,{lockSettings:true});
 let premiumUntil=user.premium_until?iso(user.premium_until):null;
 if(raw.isDemo===true||raw.isSuspended===true||!ascent.eligible||!ascent.rewardEnabled||ascent.reward)return {ascent,premiumUntil};
 const until=new Date(Math.max(at,user.premium_until?new Date(user.premium_until).getTime():0)+ASCENT_PREMIUM_DAYS*86400000);
 const {rows:[reward]}=await db.query(`INSERT INTO sb78.ascent_rewards(user_id,medals_at_grant,workouts_at_grant,granted_at,premium_until,merch_updated_at)
  VALUES($1,$2,$3,$4,$5,$4) ON CONFLICT(user_id) DO NOTHING RETURNING granted_at,premium_until,merch_status`,[uid,ascent.medals,ascent.workouts,new Date(at),until]);
 if(!reward){ascent={...ascent,reward:asReward(await rewardFor(db,uid))};return {ascent,premiumUntil};}
 await db.query("UPDATE sb78.users SET premium_until=$2,subscription_plan='premium',updated_at=now() WHERE id=$1",[uid,until]);
 await db.query(`INSERT INTO sb78.billing_ledger(id,event_type,owner_user_id,subject_type,subject_id,amount_rub,created_at,payload)
  VALUES($1,'premium_ascent_grant',$2,'premium',$2,0,$3,$4::jsonb)`,['premium:ascent:'+uid,uid,new Date(at),JSON.stringify({days:ASCENT_PREMIUM_DAYS,medals:ascent.medals,workouts:ascent.workouts,premiumUntil:until.toISOString(),previousUntil:premiumUntil,source:'ascent'})]);
 return {ascent:{...ascent,reward:asReward(reward)},premiumUntil:until.toISOString()};
}
const tx=async(pool,fn)=>{const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}};
export function createRussianAscentAdmin({pool,requireAdmin,now=Date.now}){
 async function audit(db,email,action,id,before,after){
  await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,created_at,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb)',[randomUUID(),email,action,'ascent',id,new Date(now()),JSON.stringify(before),JSON.stringify(after)]);
 }
 async function authorize(token){const session=await requireAdmin(token);if(session?.authorized!==true||typeof session.email!=='string'||!session.email)throw fail('ADMIN_ACCESS_DENIED',403);return session.email;}
 async function list(token,input={}){
  await authorize(token);
  const cursor=input?.cursor??null;
  if(cursor!==null&&!idOk(cursor))throw fail('ADMIN_INVALID_INPUT',400);
  const policy=await settings(pool);
  const {rows}=await pool.query(`SELECT r.*,u.display_name FROM sb78.ascent_rewards r JOIN sb78.users u ON u.id=r.user_id
   WHERE ($1::varchar IS NULL OR r.user_id>$1) ORDER BY r.user_id LIMIT 101`,[cursor]);
  const page=rows.slice(0,100);return {...asSettings(policy),items:page.map(asItem),nextCursor:rows.length>100?page.at(-1).user_id:null};
 }
 return {list,state:token=>list(token),async setEnabled(token,input={}){
  const email=await authorize(token);if(typeof input?.enabled!=='boolean')throw fail('ADMIN_INVALID_INPUT',400);
  return tx(pool,async db=>{
   const old=await settings(db,' FOR UPDATE');
   if(old.enabled===input.enabled)return asSettings(old);
   const {rows:[r]}=await db.query('UPDATE sb78.ascent_settings SET enabled=$1,updated_at=$2 WHERE id=1 RETURNING enabled,updated_at',[input.enabled,new Date(now())]);
   await audit(db,email,'ascent.settings.update','main',asSettings(old),asSettings(r));return asSettings(r);
  });
 },async setMerch(token,input={}){
  const email=await authorize(token);const {userId,status}=input??{};
  if(!idOk(userId)||!['pending','ready','fulfilled'].includes(status))throw fail('ADMIN_INVALID_INPUT',400);
  return tx(pool,async db=>{
   const {rows:[user]}=await db.query("SELECT display_name,raw_profile FROM sb78.users WHERE id=$1 AND status='active' FOR SHARE",[userId]);
   if(!user||user.raw_profile?.isDemo===true||user.raw_profile?.isSuspended===true)throw fail('ADMIN_ASCENT_NOT_AVAILABLE',409);
   const {rows:[old]}=await db.query('SELECT * FROM sb78.ascent_rewards WHERE user_id=$1 FOR UPDATE',[userId]);
   if(!old)throw fail('ADMIN_ASCENT_NOT_FOUND',404);
   if(old.merch_status===status)return asItem({...old,display_name:user.display_name});
   if(!((old.merch_status==='pending'&&status==='ready')||(old.merch_status==='ready'&&status==='fulfilled')))throw fail('ADMIN_ASCENT_INVALID_TRANSITION',409);
   // This records a reviewed entitlement status only; it neither buys nor ships anything.
   const {rows:[r]}=await db.query('UPDATE sb78.ascent_rewards SET merch_status=$2,merch_updated_at=$3 WHERE user_id=$1 RETURNING *',[userId,status,new Date(now())]);
   await audit(db,email,'ascent.merch.update',userId,{merchStatus:old.merch_status},{merchStatus:r.merch_status});return asItem({...r,display_name:user.display_name});
  });
 }};
}
