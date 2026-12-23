import {samePartnerIdentity} from '../shared/partner-entity.js';
import {BUSINESS_OFFER_VERSION,LEGAL_VERSION,sanitizeBusinessLegalProfile,publicBusinessLegalProfile,requireBusinessLegalProfile,buildBusinessContractSnapshot,renderBusinessContractRtf} from './business-legal.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,180}$/.test(v);
const fields={entityType:40,legalName:220,inn:12,ogrn:15,address:300,email:180,phone:40,representative:180,basis:180};
const tx=async(pool,fn)=>{const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}};
async function active(db,uid,lock=false){
 if(!uidOk(uid))throw fail('SOCIAL_INVALID_INPUT');
 const {rows:[u]}=await db.query('SELECT status,raw_profile FROM sb78.users WHERE id=$1'+(lock?' FOR UPDATE':''),[uid]);
 if(u?.status!=='active'||u.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
}
function profileOf(r){
 return {entityType:r?.entity_type,legalName:r?.legal_name,inn:r?.inn,ogrn:r?.ogrn,address:r?.address,email:r?.email,phone:r?.phone,representative:r?.representative,basis:r?.basis};
}
async function readProfile(db,uid,lock=false){
 const {rows:[r]}=await db.query('SELECT * FROM sb78.business_legal_profiles WHERE user_id=$1'+(lock?' FOR UPDATE':''),[uid]);return r;
}
async function verifyApprovedIdentity(db,uid,profile){
 const {rows:[r]}=await db.query("SELECT details FROM sb78.partner_applications WHERE owner_user_id=$1 AND status='approved' AND details ? 'entityType' ORDER BY updated_at DESC LIMIT 1",[uid]);
 if(r&&!samePartnerIdentity(r.details,profile))throw fail('SOCIAL_PARTNER_ENTITY_CONFLICT',409);
}
function view(r){return {profile:publicBusinessLegalProfile(profileOf(r)),revision:r?.revision??0,updatedAt:r?.updated_at??null,offerVersion:BUSINESS_OFFER_VERSION,legalVersion:LEGAL_VERSION};}
function parseProfile(p){
 if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!Object.hasOwn(fields,k)||typeof p[k]!=='string'||p[k].length>fields[k]||/[\u0000-\u001f\u007f]/.test(p[k])))throw fail('SOCIAL_INVALID_INPUT');
 return sanitizeBusinessLegalProfile(p);
}
/** Only call inside the order transaction, after locking the authenticated user
 * and verifying listing ownership. Not an offer acceptance endpoint by itself. */
export async function prepareBusinessLegalSnapshot(db,uid,{offerAccepted,offerVersion,profileRevision}={},at=Date.now()){
 if(offerAccepted!==true||offerVersion!==BUSINESS_OFFER_VERSION)throw fail('SOCIAL_BUSINESS_OFFER_REQUIRED',409);
 if(!Number.isSafeInteger(profileRevision)||profileRevision<1||!Number.isFinite(at))throw fail('SOCIAL_INVALID_INPUT');
 await active(db,uid,true);
 const r=await readProfile(db,uid,true);
 if(!r||r.revision!==profileRevision)throw fail('SOCIAL_BUSINESS_PROFILE_STALE',409);
 let profile;try{profile=requireBusinessLegalProfile(profileOf(r));}catch{throw fail('SOCIAL_BUSINESS_PROFILE_REQUIRED',409);}
 await verifyApprovedIdentity(db,uid,profile);
 return {legalProfileSnapshot:profile,profileRevision:r.revision,offerVersion:BUSINESS_OFFER_VERSION,legalVersion:LEGAL_VERSION,offerAcceptedAt:new Date(at).toISOString()};
}
/** Private transaction helper for the future verified-payment fulfillment path.
 * Caller must independently verify provider payment and ownership, and insert
 * ledger + update entitlement in the SAME transaction. Never expose as a route. */
export async function insertBusinessContract(db,{payment,serviceStart,serviceUntil,createdAt}={}){
 const at=new Date(createdAt).getTime(),start=new Date(serviceStart).getTime(),until=new Date(serviceUntil).getTime(),accepted=new Date(payment?.offerAcceptedAt).getTime();
 if(!payment||!idOk(payment.paymentId)||!uidOk(payment.ownerUserId)||!['trainer','venue','massage'].includes(payment.subjectType)||!idOk(payment.subjectId)||typeof payment.subjectLabel!=='string'||!payment.subjectLabel.trim()||payment.offerVersion!==BUSINESS_OFFER_VERSION||payment.legalVersion!==LEGAL_VERSION||!Number.isInteger(payment.profileRevision)||payment.profileRevision<1||payment.currency!=='RUB'||typeof payment.amount!=='string'||!/^[1-9]\d{0,7}\.\d{2}$/.test(payment.amount)||![at,start,until,accepted].every(Number.isFinite)||accepted>at||start<at||until<=start)throw fail('SOCIAL_INVALID_INPUT');
 if(payment.product==='business_subscription'){
  if(!((payment.interval==='monthly'&&payment.months===1)||(payment.interval==='yearly'&&payment.months===12)))throw fail('SOCIAL_INVALID_INPUT');
 }else if(payment.product==='business_promotion'){if(payment.days!==7)throw fail('SOCIAL_INVALID_INPUT');}
 else throw fail('SOCIAL_INVALID_INPUT');
 const contract={...buildBusinessContractSnapshot({payment,serviceStart:new Date(start),serviceUntil:new Date(until),createdAt:new Date(at)}),test:payment.test===true};
 await db.query('INSERT INTO sb78.business_contracts(id,contract_number,contract_version,owner_user_id,subject_type,subject_id,subject_label,product,amount_rub,currency,payment_id,accepted_at,created_at,service_start,service_until,contract_snapshot) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb)',[contract.id,contract.contractNumber,contract.contractVersion,contract.ownerUserId,contract.subjectType,contract.subjectId,contract.subjectLabel,contract.product,contract.amountRub,contract.currency,contract.paymentId,contract.acceptedAt,contract.createdAt,contract.serviceStart,contract.serviceUntil,JSON.stringify({...contract,profileRevision:payment.profileRevision})]);
 return contract;
}
export function createRussianBusinessLegal({pool}={}){
 if(!pool)throw fail('SOCIAL_NOT_CONFIGURED',503);
 return Object.freeze({
  async get(uid){await active(pool,uid);return view(await readProfile(pool,uid));},
  async save(uid,input={}){
   if(!Number.isSafeInteger(input?.revision)||input.revision<0)throw fail('SOCIAL_INVALID_INPUT');
   const p=parseProfile(input.profile);
   return tx(pool,async db=>{
    await active(db,uid,true);
    const old=await readProfile(db,uid,true);
    if((old?.revision??0)!==input.revision)throw fail('SOCIAL_BUSINESS_PROFILE_STALE',409);
    await verifyApprovedIdentity(db,uid,p);
    const {rows:[r]}=await db.query('INSERT INTO sb78.business_legal_profiles(user_id,entity_type,legal_name,inn,ogrn,address,email,phone,representative,basis,revision) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,1) ON CONFLICT(user_id) DO UPDATE SET entity_type=EXCLUDED.entity_type,legal_name=EXCLUDED.legal_name,inn=EXCLUDED.inn,ogrn=EXCLUDED.ogrn,address=EXCLUDED.address,email=EXCLUDED.email,phone=EXCLUDED.phone,representative=EXCLUDED.representative,basis=EXCLUDED.basis,revision=sb78.business_legal_profiles.revision+1,updated_at=now() RETURNING *',[uid,p.entityType,p.legalName,p.inn,p.ogrn,p.address,p.email,p.phone,p.representative,p.basis]);
    return {...view(r),ok:true};
   });
  },
  async contracts(uid,input={}){
   await active(pool,uid);
   const {limit=30,cursor=null}=input||{};
   if(!Number.isInteger(limit)||limit<1||limit>50)throw fail('SOCIAL_INVALID_INPUT');
   if(cursor!==null&&(!cursor||typeof cursor!=='object'||typeof cursor.createdAt!=='string'||!Number.isFinite(Date.parse(cursor.createdAt))||!idOk(cursor.id)))throw fail('SOCIAL_INVALID_INPUT');
   const {rows}=await pool.query("SELECT id,contract_number,contract_version,subject_type,subject_id,subject_label,product,amount_rub,currency,created_at,service_start,service_until,jsonb_extract_path(contract_snapshot, 'test') AS test FROM sb78.business_contracts WHERE owner_user_id=$1 AND ($2::timestamptz IS NULL OR (created_at,id)<($2::timestamptz,$3::varchar)) ORDER BY created_at DESC,id DESC LIMIT $4",[uid,cursor?.createdAt??null,cursor?.id??null,limit+1]);
   const page=rows.slice(0,limit),last=page.at(-1);
   return {contracts:page.map(r=>({id:r.id,contractNumber:r.contract_number,contractVersion:r.contract_version,subjectType:r.subject_type,subjectId:r.subject_id,subjectLabel:r.subject_label,product:r.product,amountRub:Number(r.amount_rub),currency:r.currency,createdAt:r.created_at,serviceStart:r.service_start,serviceUntil:r.service_until,test:r.test===true})),nextCursor:rows.length>limit?{createdAt:last.created_at,id:last.id}:null};
  },
  async download(uid,{contractId}={}){
   await active(pool,uid);
   if(!idOk(contractId))throw fail('SOCIAL_INVALID_INPUT');
   const {rows:[r]}=await pool.query('SELECT contract_number,contract_snapshot FROM sb78.business_contracts WHERE id=$1 AND owner_user_id=$2',[contractId,uid]);
   if(!r)throw fail('SOCIAL_BUSINESS_CONTRACT_NOT_FOUND',404);
   const safe=r.contract_number.replace(/[^A-Za-z0-9_-]/g,'_').slice(0,80);
   return {filename:'SportBuddy78-'+(r.contract_snapshot.test===true?'TEST-':'')+'contract-'+safe+'.rtf',bytes:Buffer.from(renderBusinessContractRtf(r.contract_snapshot),'utf8')};
  }
 });
}
