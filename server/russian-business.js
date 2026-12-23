import {businessPilotActive,BUSINESS_FREE_UNTIL} from '../shared/business-pilot.js';
import {samePartnerIdentity} from '../shared/partner-entity.js';
import {randomUUID,createHash} from 'node:crypto';
import {COMMERCIAL_LAUNCH_AT,DEFAULT_BILLING_CONFIG} from './business-billing.js';
import {verifiedRussianTrainer} from './russian-trainers.js';
const DAY=86400000,LAUNCH=Date.parse(COMMERCIAL_LAUNCH_AT);
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,180}$/.test(v);
const types=['trainer','venue','massage'];
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const ms=v=>v?new Date(v).getTime():0;
const iso=v=>v?new Date(v).toISOString():null;
const txt=(v,n)=>typeof v==='string'&&v.trim().length<=n?v.trim():'';
const tx=async(pool,fn)=>{const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}};
const active=u=>u?.status==='active'&&u.raw_profile?.isSuspended!==true;
const priceSelect='SELECT p.subject_type,t.monthly_rub,t.yearly_rub,t.npd_monthly_rub,t.npd_yearly_rub,p.promotion_rub,p.revision FROM sb78.business_prices p JOIN sb78.business_listing_tariffs t USING(subject_type)';
export async function verifiedNpdBusiness(db,uid){
 const {rows:[row]}=await db.query("SELECT a.details,l.entity_type,l.legal_name,l.inn,l.ogrn FROM sb78.partner_applications a JOIN sb78.business_legal_profiles l ON l.user_id=a.owner_user_id WHERE a.owner_user_id=$1 AND a.status='approved' ORDER BY a.updated_at DESC,a.id DESC LIMIT 1",[uid]);
 return !!row&&(row.details.entityType==='self_employed'||row.details.entityType==='ip'&&row.details.npd===true)&&samePartnerIdentity(row.details,{entityType:row.entity_type,legalName:row.legal_name,inn:row.inn,ogrn:row.ogrn});
}
export async function russianBusinessPrice(db,type,uid){
 const {rows:[price]}=await db.query(priceSelect+' WHERE p.subject_type=$1 FOR SHARE OF p,t',[type]);
 if(price&&await verifiedNpdBusiness(db,uid))return {...price,monthly_rub:price.npd_monthly_rub,yearly_rub:price.npd_yearly_rub};
 return price;
}
export async function russianBusinessConfig(db){
 const {rows:[s]}=await db.query("SELECT commercial_enabled FROM sb78.business_listing_settings WHERE id='main'");
 if(!s)throw fail('SOCIAL_NOT_CONFIGURED',503);
 const {rows}=await db.query(priceSelect+' ORDER BY p.subject_type');
 if(rows.length!==3)throw fail('SOCIAL_NOT_CONFIGURED',503);
 return {enabled:s.commercial_enabled,commercialLaunchAt:COMMERCIAL_LAUNCH_AT,plans:rows.map(r=>({subjectType:r.subject_type,label:DEFAULT_BILLING_CONFIG.plans[r.subject_type].label,monthlyRub:r.monthly_rub,yearlyRub:r.yearly_rub,npdMonthlyRub:r.npd_monthly_rub,npdYearlyRub:r.npd_yearly_rub,promotionRub:r.promotion_rub,promotionDays:7,revision:r.revision}))};
}
export function projectRussianBusiness(r,enabled,at){
 const commercial=enabled&&at>=LAUNCH,activeUntil=Math.max(ms(r.paid_until),ms(r.complimentary_until),ms(r.founding_coach_until),businessPilotActive(at)&&(r.owner_user_id||r.subject_type==='trainer')?Date.parse(BUSINESS_FREE_UNTIL):0);
 const eligible=r.subject_type==='trainer'?r.verified===true:true;
 const allowed=eligible&&!r.admin_paused&&(!commercial||(!r.owner_user_id&&r.subject_type!=='trainer')||activeUntil>at);
 return {subjectType:r.subject_type,subjectId:r.subject_id,label:r.label,ownerUserId:r.owner_user_id,activeUntil:activeUntil?new Date(activeUntil).toISOString():null,paidUntil:iso(r.paid_until),complimentaryUntil:iso(r.complimentary_until),foundingCoachUntil:iso(r.founding_coach_until),promotedUntil:iso(r.promoted_until),adminPaused:!!r.admin_paused,allowed,isPromoted:allowed&&ms(r.promoted_until)>at,checkoutAvailable:false};
}
export async function resolveRussianBusinessSubject(db,type,id,lock=false){
 if(!types.includes(type)||!idOk(id)||(type==='trainer'&&!uidOk(id)))throw fail('ADMIN_INVALID_INPUT');
 if(type==='trainer'){
  const {rows:[u]}=await db.query('SELECT id,display_name,status,raw_profile FROM sb78.users WHERE id=$1'+(lock?' FOR UPDATE':''),[id]);
  if(!active(u)||!verifiedRussianTrainer(u.raw_profile))throw fail('ADMIN_ACCOUNT_UNAVAILABLE',409);
  if(lock)await db.query('INSERT INTO sb78.trainer_listing_entitlements(trainer_user_id) VALUES($1) ON CONFLICT DO NOTHING',[id]);
  const {rows:[e]}=await db.query('SELECT * FROM sb78.trainer_listing_entitlements WHERE trainer_user_id=$1'+(lock?' FOR UPDATE':''),[id]);
  return {...e,subject_type:type,subject_id:id,owner_user_id:id,label:u.display_name||'Персональный тренер',verified:true};
 }
 const {rows:[r]}=await db.query('SELECT * FROM sb78.business_listing_accounts WHERE subject_type=$1 AND subject_id=$2'+(lock?' FOR UPDATE':''),[type,id]);
 if(!r)throw fail('ADMIN_BUSINESS_NOT_FOUND',404);return r;
}
export function createRussianBusinessService({pool,now=Date.now}={}){
 return Object.freeze({async state(uid){
  if(!uidOk(uid))throw fail('SOCIAL_INVALID_INPUT');
  const {rows:[u]}=await pool.query('SELECT status,raw_profile FROM sb78.users WHERE id=$1',[uid]);if(!active(u))throw fail('SOCIAL_ACCESS_DENIED',403);
  const cfg=await russianBusinessConfig(pool),at=now();
  const {rows}=await pool.query('SELECT * FROM sb78.business_listing_accounts WHERE owner_user_id=$1 ORDER BY subject_type,subject_id',[uid]);
  if(verifiedRussianTrainer(u.raw_profile))rows.unshift(await resolveRussianBusinessSubject(pool,'trainer',uid));
  const npd=await verifiedNpdBusiness(pool,uid);
  return {...cfg,tariffCategory:npd?'npd':'business',plans:cfg.plans.map(p=>({...p,standardMonthlyRub:p.monthlyRub,standardYearlyRub:p.yearlyRub,monthlyRub:npd?p.npdMonthlyRub:p.monthlyRub,yearlyRub:npd?p.npdYearlyRub:p.yearlyRub})),commercialOpen:cfg.enabled&&at>=LAUNCH,checkoutAvailable:false,subscriptions:rows.map(r=>projectRussianBusiness(r,cfg.enabled,at))};
 }});
}
export function createRussianBusinessAdmin({pool,requireAdmin,now=Date.now}={}){
 async function authorize(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 async function audit(db,email,action,id,before,after,requestId=null){await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,request_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb)',[randomUUID(),email,action,'business',id,requestId,JSON.stringify(before),JSON.stringify(after)]);}
 return Object.freeze({
  async settings(token){await authorize(token);return russianBusinessConfig(pool);},
  async setEnabled(token,{enabled}={}){const email=await authorize(token);if(typeof enabled!=='boolean')throw fail('ADMIN_INVALID_INPUT');return tx(pool,async db=>{const {rows:[old]}=await db.query("SELECT commercial_enabled FROM sb78.business_listing_settings WHERE id='main' FOR UPDATE");await db.query("UPDATE sb78.business_listing_settings SET commercial_enabled=$1,updated_at=now() WHERE id='main'",[enabled]);await audit(db,email,'business.settings','main',old,{enabled});return {enabled};});},
  async prices(token,input={}){
   const email=await authorize(token),{subjectType,monthlyRub,yearlyRub,promotionRub,revision}=input;
   if(!types.includes(subjectType)||!Number.isSafeInteger(revision)||revision<1||![[monthlyRub,1000000],[yearlyRub,10000000],[promotionRub,1000000]].every(([v,max])=>Number.isSafeInteger(v)&&v>=1&&v<=max))throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{const {rows:[old]}=await db.query(priceSelect+' WHERE p.subject_type=$1 FOR UPDATE OF p,t',[subjectType]);if(old?.revision!==revision)throw fail('ADMIN_BUSINESS_STALE',409);
    const npdMonthlyRub=input.npdMonthlyRub??old.npd_monthly_rub,npdYearlyRub=input.npdYearlyRub??old.npd_yearly_rub;
    if(![[npdMonthlyRub,monthlyRub],[npdYearlyRub,yearlyRub]].every(([v,max])=>Number.isSafeInteger(v)&&v>=1&&v<=max))throw fail('ADMIN_INVALID_INPUT');
    await db.query('UPDATE sb78.business_listing_tariffs SET monthly_rub=$2,yearly_rub=$3,npd_monthly_rub=$4,npd_yearly_rub=$5 WHERE subject_type=$1',[subjectType,monthlyRub,yearlyRub,npdMonthlyRub,npdYearlyRub]);
    const {rows:[base]}=await db.query('UPDATE sb78.business_prices SET monthly_rub=$2,yearly_rub=$3,promotion_rub=$4,revision=revision+1 WHERE subject_type=$1 RETURNING *',[subjectType,monthlyRub,yearlyRub,promotionRub]);const next={...base,npd_monthly_rub:npdMonthlyRub,npd_yearly_rub:npdYearlyRub};await audit(db,email,'business.prices',subjectType,old,next);return next;});
  },
  async register(token,input={}){
   const email=await authorize(token),{subjectType,subjectId,ownerUserId}=input,label=txt(input.label,160);
   if(!['venue','massage'].includes(subjectType)||!idOk(subjectId)||!label||!(ownerUserId===null||uidOk(ownerUserId))||input.confirmedListing!==true)throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    if(ownerUserId){const {rows:[u]}=await db.query('SELECT status,raw_profile FROM sb78.users WHERE id=$1 FOR UPDATE',[ownerUserId]);if(!active(u))throw fail('ADMIN_ACCOUNT_UNAVAILABLE',409);}
    const {rows:[old]}=await db.query('SELECT * FROM sb78.business_listing_accounts WHERE subject_type=$1 AND subject_id=$2 FOR UPDATE',[subjectType,subjectId]);
    if(old){
     if(old.label!==label)throw fail('ADMIN_BUSINESS_CONFLICT',409);
     if(old.owner_user_id===ownerUserId)return {created:false,subjectType,subjectId};
     if(old.owner_user_id!==null||!ownerUserId||old.paid_until||old.complimentary_until||old.promoted_until)throw fail('ADMIN_BUSINESS_CONFLICT',409);
     await db.query('UPDATE sb78.business_listing_accounts SET owner_user_id=$3,updated_at=now() WHERE subject_type=$1 AND subject_id=$2',[subjectType,subjectId,ownerUserId]);
     await audit(db,email,'business.bind',subjectType+':'+subjectId,{ownerUserId:null},{ownerUserId});return {created:false,bound:true,subjectType,subjectId};
    }
    await db.query('INSERT INTO sb78.business_listing_accounts(subject_type,subject_id,label,owner_user_id) VALUES($1,$2,$3,$4)',[subjectType,subjectId,label,ownerUserId]);
    await audit(db,email,'business.register',subjectType+':'+subjectId,null,{label,ownerUserId});return {created:true,subjectType,subjectId};
   });
  },
  async mutate(token,input={}){
   const email=await authorize(token),{subjectType:type,subjectId:id,requestId,operation,days}=input,reason=txt(input.reason,300);
   if(!types.includes(type)||!idOk(id)||!uuid(requestId)||reason.length<5||!['grant','promote','founding','pause','resume'].includes(operation))throw fail('ADMIN_INVALID_INPUT');
   if(['grant','promote','founding'].includes(operation)?(!Number.isInteger(days)||days<1||days>(operation==='promote'?7:730)):days!=null)throw fail('ADMIN_INVALID_INPUT');
   if(operation==='founding'&&type!=='trainer')throw fail('ADMIN_INVALID_INPUT');
   const key='business:admin:'+requestId,signature=createHash('sha256').update(JSON.stringify([type,id,operation,days??null,reason])).digest('hex');
   return tx(pool,async db=>{
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[key]);
    const {rows:[prior]}=await db.query('SELECT payload FROM sb78.billing_ledger WHERE id=$1',[key]);
    if(prior){if(prior.payload.signature!==signature)throw fail('ADMIN_BUSINESS_CONFLICT',409);return {...prior.payload.result,created:false};}
    const r=await resolveRussianBusinessSubject(db,type,id,true),at=now(),cfg=await russianBusinessConfig(db);
    if(!r.owner_user_id&&['grant','founding','promote'].includes(operation))throw fail('ADMIN_BUSINESS_OWNER_REQUIRED',409);
    const next={...r};
    if(operation==='pause'||operation==='resume')next.admin_paused=operation==='pause';
    else if(operation==='promote'){
     if(!projectRussianBusiness(r,cfg.enabled,at).allowed)throw fail('ADMIN_BUSINESS_UNAVAILABLE',409);
     next.promoted_until=new Date(Math.max(at,ms(r.promoted_until))+days*DAY);
    }else{
     const expiry=new Date(Math.max(at,ms(r.paid_until),ms(r.complimentary_until),ms(r.founding_coach_until))+days*DAY);
     next[operation==='founding'?'founding_coach_until':'complimentary_until']=expiry;
    }
    if(type==='trainer')await db.query('UPDATE sb78.trainer_listing_entitlements SET complimentary_until=$2,founding_coach_until=$3,promoted_until=$4,admin_paused=$5,updated_at=now() WHERE trainer_user_id=$1',[id,next.complimentary_until??null,next.founding_coach_until??null,next.promoted_until??null,next.admin_paused??false]);
    else await db.query('UPDATE sb78.business_listing_accounts SET complimentary_until=$3,promoted_until=$4,admin_paused=$5,updated_at=now() WHERE subject_type=$1 AND subject_id=$2',[type,id,next.complimentary_until??null,next.promoted_until??null,next.admin_paused??false]);
    const result=projectRussianBusiness(next,cfg.enabled,at);
    await db.query("INSERT INTO sb78.billing_ledger(id,event_type,owner_user_id,subject_type,subject_id,amount_rub,created_at,payload) VALUES($1,$2,$3,$4,$5,0,$6,$7::jsonb)",[key,'business_admin_'+operation,r.owner_user_id,type,id,new Date(at),JSON.stringify({signature,reason,days:days??null,result})]);
    await audit(db,email,'business.'+operation,type+':'+id,projectRussianBusiness(r,cfg.enabled,at),result,requestId);return {...result,created:true};
   });
  }
 });
}
