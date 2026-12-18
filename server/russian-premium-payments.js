import {createHash} from 'node:crypto';
import {BETA_END} from '../shared/access-policy.js';
import {isPremiumPlan,isPremiumPriceRub,premiumAmountString} from '../shared/premium-pricing.js';
import {getPlan,validPaymentId} from './payment-config.js';
const DAY=86400000,RETRY=23*3600000,PRODUCT='sportbuddy78_premium_stage';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const requestOk=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{16,128}$/.test(v);
const keyFor=(uid,id)=>createHash('sha256').update(JSON.stringify(['sb78-premium-stage-v1',uid,id])).digest('hex');
const tx=async(pool,fn)=>{const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}};
const active=u=>u?.status==='active'&&u.raw_profile?.isSuspended!==true&&u.raw_profile?.isDemo!==true;
const view=r=>({intentId:r.id,paymentId:r.provider_payment_id,confirmationUrl:r.state==='pending'?r.confirmation_url:null,amount:premiumAmountString(r.amount_rub),currency:'RUB',plan:r.plan,days:r.days,state:r.state,test:true,premiumUntil:r.premium_until?new Date(r.premium_until).toISOString():null});
function matches(p,r){
 return !!p&&p.test===true&&validPaymentId(p.id)&&(!r.provider_payment_id||p.id===r.provider_payment_id)&&p.amount?.currency==='RUB'&&p.amount?.value===premiumAmountString(r.amount_rub)&&p.metadata?.product===PRODUCT&&p.metadata?.intentId===r.id&&p.metadata?.plan===r.plan&&p.metadata?.days===String(r.days);
}
// Refund amounts are checked in integer kopecks, never floating point.
// Test-stage entitlement is granted only with an explicit zero refund balance.
function refundKopecks(p,r){
 const v=p?.refunded_amount;
 if(v?.currency!=='RUB'||typeof v.value!=='string'||!/^\d{1,6}\.\d{2}$/.test(v.value))throw fail('PAYMENT_PROVIDER_MISMATCH',503);
 const [rub,kopecks]=v.value.split('.'),n=Number(rub)*100+Number(kopecks);
 if(!Number.isSafeInteger(n)||n<0||n>r.amount_rub*100)throw fail('PAYMENT_PROVIDER_MISMATCH',503);
 return n;
}
function confirmation(p){
 const raw=p.confirmation?.confirmation_url;
 try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port||!['yookassa.ru','yoomoney.ru'].some(d=>u.hostname===d||u.hostname.endsWith('.'+d)))throw Error();return u.href;}catch{throw fail('PAYMENT_PROVIDER_MISMATCH',503);}
}
/** Explicit test-only shop credentials. Production credentials are rejected. */
export function createRussianYooKassaTestProvider({shopId,secret,fetchImpl=fetch}={}){
 if(typeof shopId!=='string'||!/^\d{1,20}$/.test(shopId)||typeof secret!=='string'||!/^test_[A-Za-z0-9_-]{8,}$/.test(secret))throw fail('PAYMENT_TEST_CONFIG_REQUIRED',503);
 const headers={Authorization:'Basic '+Buffer.from(shopId+':'+secret).toString('base64')};
 async function call(path,init={}){
  const res=await fetchImpl('https://api.yookassa.ru/v3/payments'+path,{...init,headers:{...headers,...init.headers},redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!res.ok)throw fail('PAYMENT_PROVIDER_UNAVAILABLE',503);
  const p=await res.json();
  if(p?.test!==true)throw fail('PAYMENT_TEST_MODE_REQUIRED',503);
  return p;
 }
 return Object.freeze({
  create:({key,body})=>call('',{method:'POST',headers:{'Content-Type':'application/json','Idempotence-Key':key},body:JSON.stringify(body)}),
  get:id=>{if(!validPaymentId(id))throw fail('PAYMENT_INVALID_INPUT');return call('/'+encodeURIComponent(id));}
 });
}
export function createRussianPremiumPayments({pool,provider,now=Date.now,enabled=false}={}){
 if(!pool||typeof provider?.create!=='function'||typeof provider?.get!=='function')throw fail('PAYMENT_TEST_CONFIG_REQUIRED',503);
 async function authorized(db,uid,lock=false){
  if(!uidOk(uid))throw fail('PAYMENT_INVALID_INPUT');
  const {rows:[u]}=await db.query('SELECT status,raw_profile,premium_until FROM sb78.users WHERE id=$1'+(lock?' FOR UPDATE':''),[uid]);
  if(!active(u))throw fail('PAYMENT_ACCESS_DENIED',403);return u;
 }
 async function process(paymentId,{inspectRefund=false}={}){
  if(!validPaymentId(paymentId))throw fail('PAYMENT_INVALID_INPUT');
  const {rows:[local]}=await pool.query('SELECT * FROM sb78.premium_payment_intents WHERE provider_payment_id=$1',[paymentId]);
  if(!local)throw fail('PAYMENT_NOT_REGISTERED',503);
  if(['manual_review','cancelled'].includes(local.state)||(local.state==='fulfilled'&&!inspectRefund))return view(local);
  const remote=await provider.get(paymentId);
  if(!matches(remote,local))throw fail('PAYMENT_PROVIDER_MISMATCH',503);
  if(remote.status==='pending'||remote.status==='waiting_for_capture')return view(local);
  if(remote.status!=='canceled'&&(remote.status!=='succeeded'||remote.paid!==true))throw fail('PAYMENT_PROVIDER_MISMATCH',503);
  const refunded=remote.status==='succeeded'?refundKopecks(remote,local):0;
  return tx(pool,async db=>{
   const {rows:[r]}=await db.query('SELECT * FROM sb78.premium_payment_intents WHERE id=$1 FOR UPDATE',[local.id]);
   if(!r||!matches(remote,r))throw fail('PAYMENT_PROVIDER_MISMATCH',503);
   if(['manual_review','cancelled'].includes(r.state))return view(r);
   const at=now();
   if(r.state==='fulfilled'){
    // A refund after fulfillment may require a partial or manual correction:
    // never subtract from a mixed entitlement balance or erase other rewards.
    if(remote.status==='succeeded'&&refunded>0){
     await db.query("INSERT INTO sb78.billing_ledger(id,event_type,owner_user_id,subject_type,subject_id,amount_rub,currency,payment_id,created_at,payload) VALUES($1,'premium_test_refund_review',$2,'premium',$2,0,'RUB',$3,$4,$5::jsonb) ON CONFLICT(id) DO NOTHING",
      ['yookassa:stage:refund-review:'+paymentId+':'+refunded,r.owner_user_id,paymentId,new Date(at),JSON.stringify({test:true,intentId:r.id,refundedKopecks:refunded,reason:'refund_after_fulfillment',premiumUntil:r.premium_until?.toISOString()??null})]);
    }
    return view(r);
   }
   if(remote.status==='canceled'){
    const {rows:[next]}=await db.query("UPDATE sb78.premium_payment_intents SET state='cancelled',processed_at=$2 WHERE id=$1 RETURNING *",[r.id,new Date(at)]);return view(next);
   }
   const {rows:[u]}=r.owner_user_id?await db.query('SELECT status,raw_profile,premium_until FROM sb78.users WHERE id=$1 FOR UPDATE',[r.owner_user_id]):{rows:[]};
   const previous=u?.premium_until?new Date(u.premium_until).getTime():0;
   const until=active(u)&&refunded===0?new Date(Math.max(at,BETA_END,previous)+r.days*DAY):null;
   const state=until?'fulfilled':'manual_review';
   if(until)await db.query("UPDATE sb78.users SET premium_until=$2,subscription_plan='premium',updated_at=now() WHERE id=$1",[r.owner_user_id,until]);
   await db.query("INSERT INTO sb78.billing_ledger(id,event_type,owner_user_id,subject_type,subject_id,amount_rub,currency,payment_id,created_at,payload) VALUES($1,$2,$3,'premium',$3,$4,'RUB',$5,$6,$7::jsonb)",['yookassa:stage:'+paymentId,until?'premium_test_payment':'premium_test_manual_review',r.owner_user_id,r.amount_rub,paymentId,new Date(at),JSON.stringify({test:true,intentId:r.id,plan:r.plan,days:r.days,premiumUntil:until?.toISOString()??null,refundedKopecks:refunded,...(!until?{reason:refunded>0?'refund_before_fulfillment':'account_unavailable'}:{})})]);
   const {rows:[next]}=await db.query('UPDATE sb78.premium_payment_intents SET state=$2,processed_at=$3,premium_until=$4 WHERE id=$1 RETURNING *',[r.id,state,new Date(at),until]);
   return view(next);
  });
 }
 return Object.freeze({
  async checkout(uid,input={}){
   if(!enabled)throw fail('PAYMENT_DISABLED',503);
   const at=now();
   if(at<BETA_END)throw fail('PAYMENT_BETA_FREE_ACCESS',409);
   const {plan,expectedPriceRub,requestId}=input||{};
   if(!uidOk(uid)||!isPremiumPlan(plan)||!requestOk(requestId))throw fail('PAYMENT_INVALID_INPUT');
   if(!isPremiumPriceRub(expectedPriceRub))throw fail('PAYMENT_PRICE_CONFIRMATION_REQUIRED',409);
   const id=keyFor(uid,requestId);
   const intent=await tx(pool,async db=>{
    await authorized(db,uid,true);
    const {rows:[old]}=await db.query('SELECT * FROM sb78.premium_payment_intents WHERE id=$1',[id]);
    if(old){
     if(old.owner_user_id!==uid||old.plan!==plan||old.amount_rub!==expectedPriceRub)throw fail('PAYMENT_INTENT_CONFLICT',409);
     if(!old.provider_payment_id&&at-new Date(old.created_at).getTime()>=RETRY)throw fail('PAYMENT_INTENT_EXPIRED',409);
     return old;
    }
    const {rows:[s]}=await db.query("SELECT monthly_rub,yearly_rub,revision FROM sb78.premium_settings WHERE id='main' FOR SHARE");
    if(!s)throw fail('PAYMENT_TEST_CONFIG_REQUIRED',503);
    const quote=getPlan(plan,{premiumMonthlyRub:s.monthly_rub,premiumYearlyRub:s.yearly_rub});
    if(quote.rubles!==expectedPriceRub)throw fail('PAYMENT_PRICE_CHANGED',409);
    const {rows:[r]}=await db.query('INSERT INTO sb78.premium_payment_intents(id,owner_user_id,plan,days,amount_rub,pricing_revision,created_at) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[id,uid,plan,quote.days,quote.rubles,s.revision,new Date(at)]);
    return r;
   });
   if(intent.provider_payment_id)return view(intent);
   const p=await provider.create({key:id,body:{amount:{value:premiumAmountString(intent.amount_rub),currency:'RUB'},capture:true,confirmation:{type:'redirect',return_url:'https://sportbuddy78.pro/success'},description:'SportBuddy78 Premium TEST',metadata:{product:PRODUCT,intentId:id,plan,days:String(intent.days)}}});
   if(!matches(p,intent)||!['pending','waiting_for_capture','succeeded','canceled'].includes(p.status))throw fail('PAYMENT_PROVIDER_MISMATCH',503);
   const url=p.status==='pending'||p.status==='waiting_for_capture'?confirmation(p):null;
   const registered=await tx(pool,async db=>{
    const {rows:[r]}=await db.query('SELECT * FROM sb78.premium_payment_intents WHERE id=$1 FOR UPDATE',[id]);
    if(!r||!matches(p,r))throw fail('PAYMENT_PROVIDER_MISMATCH',503);
    if(r.provider_payment_id)return r;
    const {rows:[next]}=await db.query("UPDATE sb78.premium_payment_intents SET provider_payment_id=$2,confirmation_url=$3,state='pending' WHERE id=$1 RETURNING *",[id,p.id,url]);
    return next;
   });
   return ['succeeded','canceled'].includes(p.status)?process(p.id):view(registered);
  },
  async reconcile(uid,{intentId}={}){
   await authorized(pool,uid);
   if(typeof intentId!=='string'||!/^[a-f0-9]{64}$/.test(intentId))throw fail('PAYMENT_INVALID_INPUT');
   const {rows:[r]}=await pool.query('SELECT * FROM sb78.premium_payment_intents WHERE id=$1 AND owner_user_id=$2',[intentId,uid]);
   if(!r)throw fail('PAYMENT_NOT_FOUND',404);
   return r.provider_payment_id?process(r.provider_payment_id,{inspectRefund:true}):view(r);
  },
  // Not mounted publicly. Notification payload never supplies amount/owner/status.
  async reconcileProviderEvent({event,object}={}){
   if(event==='refund.succeeded'){await process(object?.payment_id,{inspectRefund:true});return {received:true};}
   if(!['payment.succeeded','payment.canceled'].includes(event))return {received:true};
   await process(object?.id);return {received:true};
  }
 });
}
