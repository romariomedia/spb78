import {randomUUID} from 'node:crypto';
import {BETA_END,isBetaActive,hasPremiumAccess} from '../shared/access-policy.js';
import {validPremiumPrices} from '../shared/premium-pricing.js';
import {getPlan} from './payment-config.js';
const DAY=86400000;
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const iso=v=>v?new Date(v).toISOString():null;
const tx=async(pool,fn)=>{
 const db=await pool.connect();
 try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}
 catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
};
async function settings(db,lock=false){
 const {rows:[s]}=await db.query("SELECT monthly_rub,yearly_rub,revision FROM sb78.premium_settings WHERE id='main'"+(lock?' FOR UPDATE':''));
 const prices={monthlyRub:s?.monthly_rub,yearlyRub:s?.yearly_rub};
 if(!s||!validPremiumPrices(prices))throw fail('SOCIAL_NOT_CONFIGURED',503);
 return {...prices,revision:s.revision};
}
function view(u,s,at){
 const premiumUntil=iso(u.premium_until),beta=isBetaActive(at),active=hasPremiumAccess({premiumUntil},at);
 const product={premiumMonthlyRub:s.monthlyRub,premiumYearlyRub:s.yearlyRub};
 return {active,subscriptionPlan:active?'premium':'free',premiumUntil,
  effectiveUntil:beta?new Date(Math.max(BETA_END,u.premium_until?new Date(u.premium_until).getTime():0)).toISOString():premiumUntil,
  betaFree:beta,betaEndsAt:new Date(BETA_END).toISOString(),
  // Payments and BOX are intentionally not implemented/enabled in this stage.
  checkoutAvailable:false,boxAvailable:false,pricingRevision:s.revision,
  plans:['monthly','yearly'].map(plan=>({plan,...getPlan(plan,product),currency:'RUB'}))};
}
export function createRussianPremiumService({pool,now=Date.now}={}){
 if(!pool)throw fail('SOCIAL_NOT_CONFIGURED',503);
 return Object.freeze({
  async state(uid){
   if(!uidOk(uid))throw fail('SOCIAL_INVALID_INPUT');
   const {rows:[u]}=await pool.query("SELECT premium_until,status,raw_profile FROM sb78.users WHERE id=$1",[uid]);
   if(u?.status!=='active'||u.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
   return view(u,await settings(pool),now());
  }
 });
}
export function createRussianPremiumAdmin({pool,requireAdmin,now=Date.now}={}){
 if(!pool||typeof requireAdmin!=='function')throw fail('ADMIN_CONFIG_REQUIRED',503);
 const authorize=async token=>{
  const session=await requireAdmin(token);
  if(session?.authorized!==true||typeof session.email!=='string'||!session.email||session.email.length>320)throw fail('ADMIN_ACCESS_DENIED',403);
  return session.email;
 };
 return Object.freeze({
  async prices(token){await authorize(token);return settings(pool);},
  async updatePrices(token,input={}){
   const email=await authorize(token);
   if(!validPremiumPrices(input)||!Number.isSafeInteger(input.revision)||input.revision<1)throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    const old=await settings(db,true);
    if(old.revision!==input.revision)throw fail('ADMIN_PREMIUM_STALE',409);
    if(old.monthlyRub===input.monthlyRub&&old.yearlyRub===input.yearlyRub)return old;
    const next={monthlyRub:input.monthlyRub,yearlyRub:input.yearlyRub,revision:old.revision+1};
    await db.query("UPDATE sb78.premium_settings SET monthly_rub=$1,yearly_rub=$2,revision=$3,updated_at=now() WHERE id='main'",[next.monthlyRub,next.yearlyRub,next.revision]);
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',[randomUUID(),email,'premium.prices.update','premiumSettings','main',JSON.stringify(old),JSON.stringify(next)]);
    return next;
   });
  },
  async grant(token,input={}){
   const email=await authorize(token);
   const {userId,requestId,days}=input||{},reason=typeof input?.reason==='string'?input.reason.trim():'';
   if(!uidOk(userId)||!uuid(requestId)||!Number.isInteger(days)||days<1||days>730||reason.length<5||reason.length>300)throw fail('ADMIN_INVALID_INPUT');
   const ledgerId='premium:admin:'+requestId;
   return tx(pool,async db=>{
    // Serialize idempotency before locking the account, even for cross-account reuse.
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[ledgerId]);
    const {rows:[prior]}=await db.query('SELECT owner_user_id,event_type,payload FROM sb78.billing_ledger WHERE id=$1',[ledgerId]);
    if(prior){
     if(prior.owner_user_id!==userId||prior.event_type!=='premium_admin_grant'||prior.payload.days!==days||prior.payload.reason!==reason)throw fail('ADMIN_PREMIUM_CONFLICT',409);
     return {userId,days,premiumUntil:prior.payload.premiumUntil,created:false};
    }
    const {rows:[u]}=await db.query('SELECT premium_until,status,raw_profile FROM sb78.users WHERE id=$1 FOR UPDATE',[userId]);
    if(u?.status!=='active'||u.raw_profile?.isSuspended===true)throw fail('ADMIN_ACCOUNT_UNAVAILABLE',409);
    const at=now(),before=iso(u.premium_until);
    // Administrative bonus days during beta begin after the free period.
    const until=new Date(Math.max(at,isBetaActive(at)?BETA_END:at,u.premium_until?new Date(u.premium_until).getTime():0)+days*DAY);
    const payload={days,reason,premiumUntil:until.toISOString(),previousUntil:before};
    await db.query("UPDATE sb78.users SET premium_until=$2,subscription_plan='premium',updated_at=now() WHERE id=$1",[userId,until]);
    await db.query("INSERT INTO sb78.billing_ledger(id,event_type,owner_user_id,subject_type,subject_id,amount_rub,created_at,payload) VALUES($1,'premium_admin_grant',$2,'premium',$2,0,$3,$4::jsonb)",[ledgerId,userId,new Date(at),JSON.stringify(payload)]);
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,request_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb)',[randomUUID(),email,'premium.grant','user',userId,requestId,JSON.stringify({premiumUntil:before}),JSON.stringify(payload)]);
    return {userId,days,premiumUntil:until.toISOString(),created:true};
   });
  }
 });
}
