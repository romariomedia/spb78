import {createHash} from 'node:crypto';
import {COMMERCIAL_LAUNCH_AT,addCalendarMonths} from './business-billing.js';
import {BUSINESS_OFFER_VERSION} from './business-legal.js';
import {prepareBusinessLegalSnapshot,insertBusinessContract} from './russian-business-legal.js';
import {resolveRussianBusinessSubject} from './russian-business.js';
import {validPaymentId} from './payment-config.js';
const LAUNCH=Date.parse(COMMERCIAL_LAUNCH_AT),DAY=86400000,PRODUCT='sportbuddy78_business_stage',RETRY=23*3600000;
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,180}$/.test(v);
const requestOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{16,128}$/.test(v);
const ms=v=>v?new Date(v).getTime():0;
const amount=v=>v.toFixed(2);
const active=u=>u?.status==='active'&&u.raw_profile?.isSuspended!==true;
const end=r=>Math.max(ms(r.paid_until),ms(r.complimentary_until),ms(r.founding_coach_until));
const tx=async(pool,fn)=>{const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}};
const view=r=>({intentId:r.id,paymentId:r.provider_payment_id,confirmationUrl:r.state==='pending'?r.confirmation_url:null,amount:amount(r.amount_rub),currency:'RUB',subjectType:r.subject_type,subjectId:r.subject_id,purpose:r.purpose,state:r.state,contractId:r.contract_id,test:true});
function matches(p,r){
 return !!p&&p.test===true&&validPaymentId(p.id)&&(!r.provider_payment_id||p.id===r.provider_payment_id)&&p.amount?.currency==='RUB'&&p.amount?.value===amount(r.amount_rub)&&p.metadata?.product===PRODUCT&&p.metadata?.intentId===r.id&&p.metadata?.purpose===r.purpose;
}
function url(p){
 try{const u=new URL(p.confirmation?.confirmation_url);if(u.protocol!=='https:'||u.username||u.password||u.port||!['yookassa.ru','yoomoney.ru'].some(d=>u.hostname===d||u.hostname.endsWith('.'+d)))throw Error();return u.href;}catch{throw fail('PAYMENT_PROVIDER_MISMATCH',503);}
}
function fiscalConfig(value){
 const {vatCode,paymentMode,taxSystemCode}=value||{};
 if(!Number.isInteger(vatCode)||vatCode<1||vatCode>12||!['full_payment','full_prepayment','prepayment','advance','partial_payment','credit','credit_payment'].includes(paymentMode)||(taxSystemCode!==undefined&&(!Number.isInteger(taxSystemCode)||taxSystemCode<1||taxSystemCode>6)))throw fail('PAYMENT_TEST_FISCAL_CONFIG_REQUIRED',503);
 return {vatCode,paymentMode,...(taxSystemCode===undefined?{}:{taxSystemCode})};
}
async function account(db,uid,lock=false){
 if(!uidOk(uid))throw fail('PAYMENT_INVALID_INPUT');
 const {rows:[u]}=await db.query('SELECT status,raw_profile FROM sb78.users WHERE id=$1'+(lock?' FOR UPDATE':''),[uid]);return u;
}
async function listing(db,type,id){
 try{return await resolveRussianBusinessSubject(db,type,id,true);}catch(e){if(e.code==='ADMIN_BUSINESS_NOT_FOUND'||e.code==='ADMIN_ACCOUNT_UNAVAILABLE')return null;throw e;}
}
export function createRussianBusinessPayments({pool,provider,fiscal,enabled=false,now=Date.now}={}){
 if(!pool||typeof provider?.create!=='function'||typeof provider?.get!=='function')throw fail('PAYMENT_TEST_CONFIG_REQUIRED',503);
 const receiptConfig=fiscalConfig(fiscal);
 async function process(paymentId){
  if(!validPaymentId(paymentId))throw fail('PAYMENT_INVALID_INPUT');
  const {rows:[local]}=await pool.query('SELECT * FROM sb78.business_payment_intents WHERE provider_payment_id=$1',[paymentId]);
  if(!local)throw fail('PAYMENT_NOT_REGISTERED',503);
  if(['fulfilled','manual_review','cancelled'].includes(local.state))return view(local);
  const remote=await provider.get(paymentId);
  if(!matches(remote,local))throw fail('PAYMENT_PROVIDER_MISMATCH',503);
  if(['pending','waiting_for_capture'].includes(remote.status))return view(local);
  if(remote.status!=='canceled'&&(remote.status!=='succeeded'||remote.paid!==true))throw fail('PAYMENT_PROVIDER_MISMATCH',503);
  return tx(pool,async db=>{
   // Same lock order as checkout: owner, listing, intent.
   const u=local.owner_user_id?await account(db,local.owner_user_id,true):null;
   const subject=active(u)?await listing(db,local.subject_type,local.subject_id):null;
   const {rows:[r]}=await db.query('SELECT * FROM sb78.business_payment_intents WHERE id=$1 FOR UPDATE',[local.id]);
   if(!r||!matches(remote,r))throw fail('PAYMENT_PROVIDER_MISMATCH',503);
   if(['fulfilled','manual_review','cancelled'].includes(r.state))return view(r);
   const at=now();
   if(remote.status==='canceled'){
    const {rows:[next]}=await db.query("UPDATE sb78.business_payment_intents SET state='cancelled',processed_at=$2 WHERE id=$1 RETURNING *",[r.id,new Date(at)]);return view(next);
   }
   const sameOwner=active(u)&&subject&&r.owner_user_id===local.owner_user_id&&subject.owner_user_id===r.owner_user_id;
   const promotion=r.purpose==='promotion';
   const start=sameOwner?Math.max(at,promotion?ms(subject.promoted_until):end(subject)):at;
   const until=promotion?new Date(start+7*DAY):addCalendarMonths(new Date(start),r.snapshot.months);
   const allowed=sameOwner&&!subject.admin_paused&&(!promotion||end(subject)>=until.getTime());
   let contract=null;
   if(allowed){
    const payment={...r.snapshot,paymentId,ownerUserId:r.owner_user_id,subjectType:r.subject_type,subjectId:r.subject_id,amount:amount(r.amount_rub),currency:'RUB',test:true};
    contract=await insertBusinessContract(db,{payment,createdAt:new Date(at),serviceStart:new Date(start),serviceUntil:until});
    const column=promotion?'promoted_until':'paid_until'; // selected from a closed internal set
    if(r.subject_type==='trainer')await db.query('UPDATE sb78.trainer_listing_entitlements SET '+column+'=$2,updated_at=now() WHERE trainer_user_id=$1',[r.subject_id,until]);
    else await db.query('UPDATE sb78.business_listing_accounts SET '+column+'=$3,updated_at=now() WHERE subject_type=$1 AND subject_id=$2',[r.subject_type,r.subject_id,until]);
   }
   await db.query("INSERT INTO sb78.billing_ledger(id,event_type,owner_user_id,subject_type,subject_id,amount_rub,currency,payment_id,contract_id,created_at,payload) VALUES($1,$2,$3,$4,$5,$6,'RUB',$7,$8,$9,$10::jsonb)",['yookassa:stage:'+paymentId,allowed?'business_test_'+r.purpose:'business_test_manual_review',r.owner_user_id,r.subject_type,r.subject_id,r.amount_rub,paymentId,contract?.id??null,new Date(at),JSON.stringify({test:true,intentId:r.id,reason:allowed?null:!sameOwner?'owner_or_verification_changed':subject.admin_paused?'listing_paused':'promotion_exceeds_access',serviceUntil:allowed?until.toISOString():null})]);
   const {rows:[next]}=await db.query('UPDATE sb78.business_payment_intents SET state=$2,processed_at=$3,contract_id=$4 WHERE id=$1 RETURNING *',[r.id,allowed?'fulfilled':'manual_review',new Date(at),contract?.id??null]);
   return view(next);
  });
 }
 return Object.freeze({
  async checkout(uid,input={}){
   if(!enabled)throw fail('PAYMENT_DISABLED',503);
   const at=now();if(at<LAUNCH)throw fail('PAYMENT_BETA_FREE_ACCESS',409);
   const {subjectType:type,subjectId:subjectId,purpose,interval,expectedPriceRub,pricingRevision,requestId,offerAccepted,offerVersion,profileRevision}=input||{};
   if(!uidOk(uid)||!['trainer','venue','massage'].includes(type)||!idOk(subjectId)||(type==='trainer'&&subjectId!==uid)||!['subscription','promotion'].includes(purpose)||(purpose==='subscription'?!['monthly','yearly'].includes(interval):interval!==undefined&&interval!=='')||!Number.isSafeInteger(expectedPriceRub)||expectedPriceRub<1||!Number.isSafeInteger(pricingRevision)||pricingRevision<1||!requestOk(requestId))throw fail('PAYMENT_INVALID_INPUT');
   if(offerAccepted!==true||offerVersion!==BUSINESS_OFFER_VERSION||!Number.isSafeInteger(profileRevision)||profileRevision<1)throw fail('SOCIAL_BUSINESS_OFFER_REQUIRED',409);
   const id=createHash('sha256').update(JSON.stringify(['sb78-business-stage-v1',uid,requestId])).digest('hex');
   const fingerprint=createHash('sha256').update(JSON.stringify([type,subjectId,purpose,interval||'',expectedPriceRub,pricingRevision,offerVersion,profileRevision])).digest('hex');
   const intent=await tx(pool,async db=>{
    if(!active(await account(db,uid,true)))throw fail('PAYMENT_ACCESS_DENIED',403);
    const s=await listing(db,type,subjectId);
    if(!s||s.owner_user_id!==uid)throw fail('PAYMENT_ACCESS_DENIED',403);
    const {rows:[old]}=await db.query('SELECT * FROM sb78.business_payment_intents WHERE id=$1',[id]);
    if(old){
     if(old.owner_user_id!==uid||old.snapshot.fingerprint!==fingerprint)throw fail('PAYMENT_INTENT_CONFLICT',409);
     if(old.provider_payment_id)return old;
     if(at-ms(old.created_at)>=RETRY)throw fail('PAYMENT_INTENT_EXPIRED',409);
    }
    const {rows:[cfg]}=await db.query("SELECT commercial_enabled FROM sb78.business_listing_settings WHERE id='main' FOR SHARE");
    if(!cfg?.commercial_enabled||s.admin_paused)throw fail('PAYMENT_DISABLED',409);
    const promotion=purpose==='promotion';
    if(promotion&&end(s)<Math.max(at,ms(s.promoted_until))+7*DAY)throw fail('PAYMENT_BUSINESS_ACCESS_REQUIRED',409);
    if(old)return old;
    const {rows:[price]}=await db.query('SELECT * FROM sb78.business_prices WHERE subject_type=$1 FOR SHARE',[type]);
    const rub=promotion?price?.promotion_rub:interval==='monthly'?price?.monthly_rub:price?.yearly_rub;
    if(rub!==expectedPriceRub||price.revision!==pricingRevision)throw fail('PAYMENT_PRICE_CHANGED',409);
    const legal=await prepareBusinessLegalSnapshot(db,uid,{offerAccepted,offerVersion,profileRevision},at);
    const snapshot={...legal,fingerprint,subjectLabel:s.label,product:promotion?'business_promotion':'business_subscription',interval:promotion?'':interval,months:promotion?0:interval==='monthly'?1:12,days:promotion?7:0,fiscal:receiptConfig};
    const {rows:[r]}=await db.query('INSERT INTO sb78.business_payment_intents(id,owner_user_id,subject_type,subject_id,purpose,amount_rub,snapshot,created_at) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8) RETURNING *',[id,uid,type,subjectId,purpose,rub,JSON.stringify(snapshot),new Date(at)]);return r;
   });
   if(intent.provider_payment_id)return view(intent);
   const s=intent.snapshot,f=s.fiscal,value=amount(intent.amount_rub);
   const p=await provider.create({key:id,body:{amount:{value,currency:'RUB'},capture:true,confirmation:{type:'redirect',return_url:'https://sportbuddy78.pro/success'},description:'SportBuddy78 Business TEST',receipt:{customer:{email:s.legalProfileSnapshot.email},items:[{description:'SportBuddy78 Business TEST',quantity:'1.00',amount:{value,currency:'RUB'},vat_code:f.vatCode,payment_mode:f.paymentMode,payment_subject:'service'}],...(f.taxSystemCode?{tax_system_code:f.taxSystemCode}:{})},metadata:{product:PRODUCT,intentId:id,purpose:intent.purpose}}});
   if(!matches(p,intent)||!['pending','waiting_for_capture','succeeded','canceled'].includes(p.status))throw fail('PAYMENT_PROVIDER_MISMATCH',503);
   const redirect=['pending','waiting_for_capture'].includes(p.status)?url(p):null;
   const registered=await tx(pool,async db=>{
    const {rows:[r]}=await db.query('SELECT * FROM sb78.business_payment_intents WHERE id=$1 FOR UPDATE',[id]);
    if(!r||!matches(p,r))throw fail('PAYMENT_PROVIDER_MISMATCH',503);
    if(r.provider_payment_id)return r;
    const {rows:[next]}=await db.query("UPDATE sb78.business_payment_intents SET provider_payment_id=$2,confirmation_url=$3,state='pending' WHERE id=$1 RETURNING *",[id,p.id,redirect]);return next;
   });
   return ['succeeded','canceled'].includes(p.status)?process(p.id):view(registered);
  },
  async reconcile(uid,{intentId}={}){
   if(!active(await account(pool,uid)))throw fail('PAYMENT_ACCESS_DENIED',403);
   if(typeof intentId!=='string'||!/^[a-f0-9]{64}$/.test(intentId))throw fail('PAYMENT_INVALID_INPUT');
   const {rows:[r]}=await pool.query('SELECT * FROM sb78.business_payment_intents WHERE id=$1 AND owner_user_id=$2',[intentId,uid]);
   if(!r)throw fail('PAYMENT_NOT_FOUND',404);return r.provider_payment_id?process(r.provider_payment_id):view(r);
  },
  async reconcileProviderEvent({event,object}={}){
   if(['payment.succeeded','payment.canceled'].includes(event))await process(object?.id);
   return {received:true};
  }
 });
}
