import {randomUUID} from 'node:crypto';
import {checkoutRequest,checkoutHandoff} from '../shared/checkout-handoff.js';

const slot='guide.checkoutV1',title='SB78_CHECKOUT_V1';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const disabled=()=>({revision:0,premium:false,business:false});
const query='SELECT revision,title,body,tag,photo_id FROM sb78.presentation WHERE slot=$1';
function decode(row){
 if(!row)return disabled();
 try{
  const v=JSON.parse(row.body);
  if(row.title!==title||row.tag!==null||row.photo_id!==null||!Number.isSafeInteger(row.revision)||row.revision<1||
     Object.keys(v).sort().join(',')!=='business,premium'||typeof v.business!=='boolean'||typeof v.premium!=='boolean')throw Error('invalid');
  return {revision:row.revision,...v};
 }catch{throw fail('PAYMENT_SETTINGS_INVALID',503);}
}
export async function readCheckoutSettings(pool){
 const {rows:[row]}=await pool.query(query,[slot]);return decode(row);
}
async function providerReady(provider){try{return !!provider&&await provider.ready()===true;}catch{return false;}}

// Provider-neutral bridge. No production provider is registered in this
// release. Future server adapters must create idempotent, account-bound orders,
// revalidate ownership/revision under transaction, issue a short-lived first-
// party handoff and reconcile only a verified provider callback.
export function createRussianCheckout({pool,premium,business,businessLegal,provider=null,now=Date.now}={}){
 async function flags(){
  if(!await providerReady(provider))return {premium:false,business:false};
  try{const s=await readCheckoutSettings(pool);return {premium:s.premium,business:s.business};}catch{return {premium:false,business:false};}
 }
 const unavailable=()=>fail('PAYMENT_CHECKOUT_UNAVAILABLE',503);
 async function premiumState(uid){
  const [p,f]=await Promise.all([premium.state(uid),flags()]);
  return {...p,checkoutAvailable:!p.betaFree&&f.premium};
 }
 async function businessState(uid){
  const [b,f]=await Promise.all([business.state(uid),flags()]);
  const checkoutAvailable=b.commercialOpen===true&&f.business;
  return {...b,checkoutAvailable,subscriptions:b.subscriptions.map(r=>({...r,checkoutAvailable:checkoutAvailable&&r.ownerUserId===uid&&!r.adminPaused}))};
 }
 return Object.freeze({premiumState,businessState,
  async start(uid,raw){
   let input;try{input=checkoutRequest(raw);}catch{throw fail('SOCIAL_INVALID_INPUT');}
   if(!provider||!await providerReady(provider))throw unavailable();
   if(input.product==='premium'){
    const state=await premiumState(uid);
    if(!state.checkoutAvailable)throw unavailable();
    const plan=state.plans.find(p=>p.plan===input.plan);
    if(!plan||state.pricingRevision!==input.pricingRevision||plan.rubles!==input.amountRub)throw fail('PAYMENT_PRICE_CHANGED',409);
   }else{
    const state=await businessState(uid);
    if(!state.checkoutAvailable)throw unavailable();
    const row=state.subscriptions.find(s=>s.subjectType===input.subjectType&&s.subjectId===input.subjectId),p=state.plans.find(s=>s.subjectType===input.subjectType);
    if(!row?.checkoutAvailable||!p||input.plan==='promotion'&&!row.allowed)throw fail('SOCIAL_ACCESS_DENIED',403);
    if(p.revision!==input.pricingRevision||(input.plan==='monthly'?p.monthlyRub:input.plan==='yearly'?p.yearlyRub:p.promotionRub)!==input.amountRub)throw fail('PAYMENT_PRICE_CHANGED',409);
    if(!(await businessLegal.get(uid)).profile.ready)throw fail('PAYMENT_LEGAL_PROFILE_REQUIRED',409);
   }
   // The adapter must independently validate and persist the quote, request ID
   // and permissions atomically; this outer check is not a transaction lock.
   const result=await provider.start(uid,input);
   try{return checkoutHandoff(result,input,now());}catch{throw unavailable();}
  }
 });
}
export function createRussianCheckoutAdmin({pool,requireAdmin,provider=null}={}){
 async function authorize(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 return Object.freeze({
  async get(token){await authorize(token);try{return {...await readCheckoutSettings(pool),providerReady:await providerReady(provider)};}catch{throw fail('ADMIN_CHECKOUT_SETTINGS_INVALID',503);}},
  async save(token,input){
   const email=await authorize(token);
   if(!input||Object.keys(input).sort().join(',')!=='business,confirmed,premium,revision'||input.confirmed!==true||
      typeof input.premium!=='boolean'||typeof input.business!=='boolean'||!Number.isSafeInteger(input.revision)||input.revision<0||input.revision>=2147483647)throw fail('ADMIN_INVALID_INPUT');
   const db=await pool.connect();
   try{
    await db.query('BEGIN');
    await db.query("SELECT pg_advisory_xact_lock(hashtext('sb78-checkout-settings'))");
    const {rows:[row]}=await db.query(query+' FOR UPDATE',[slot]),before=decode(row);
    if(before.revision!==input.revision)throw fail('ADMIN_CHECKOUT_STALE',409);
    if((input.premium&&!before.premium||input.business&&!before.business)&&!await providerReady(provider))throw fail('ADMIN_CHECKOUT_PROVIDER_NOT_READY',409);
    const next={revision:before.revision+1,premium:input.premium,business:input.business};
    await db.query('INSERT INTO sb78.presentation(slot,revision,title,body) VALUES($1,$2,$3,$4) ON CONFLICT(slot) DO UPDATE SET revision=EXCLUDED.revision,title=EXCLUDED.title,body=EXCLUDED.body,tag=NULL,photo_id=NULL',[slot,next.revision,title,JSON.stringify({premium:next.premium,business:next.business})]);
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',[randomUUID(),email,'checkout.settings','presentation',slot,JSON.stringify(before),JSON.stringify(next)]);
    await db.query('COMMIT');return {...next,providerReady:await providerReady(provider)};
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  }
 });
}
