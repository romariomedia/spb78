import {normalizePartnerIdentity,samePartnerIdentity} from '../shared/partner-entity.js';
import {randomUUID} from 'node:crypto';
import {normalizePlaceCard,PARTNER_SELF_SERVICE_UNTIL} from './russian-place-catalog.js';
import {verifiedRussianTrainer} from './russian-trainers.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,180}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const types=['venue','massage','trainer'],cities=['spb','khb'],statuses=['pending','approved','declined'];
const clean=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max?v.trim():null;
async function tx(pool,fn){const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}}
async function active(db,uid,lock=false){
 if(!uidOk(uid))throw fail('SOCIAL_INVALID_INPUT');
 const {rows:[u]}=await db.query('SELECT status,raw_profile FROM sb78.users WHERE id=$1'+(lock?' FOR UPDATE':''),[uid]);
 if(u?.status!=='active'||u.raw_profile?.isSuspended===true||u.raw_profile?.isDemo===true)throw fail('SOCIAL_ACCESS_DENIED',403);return u;
}
async function hasCabinet(db,uid,u){
 if(verifiedRussianTrainer(u.raw_profile))return true;
 return (await db.query('SELECT 1 FROM sb78.business_listing_accounts WHERE owner_user_id=$1 LIMIT 1',[uid])).rowCount===1;
}
const view=r=>({id:r.id,subjectType:r.subject_type,city:r.city,details:r.details,status:r.status,response:r.response,subjectId:r.subject_id,revision:r.revision,createdAt:new Date(r.created_at).toISOString(),updatedAt:new Date(r.updated_at).toISOString()});
export function normalizePartnerApplication(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['requestId','subjectType','city','name','address','description','contact','website','services','recoveryKind','entityType','legalName','inn','ogrn','providerType','publicConsent','npd','confirmed'].includes(k)))throw fail('SOCIAL_INVALID_INPUT');
 const {requestId,subjectType,city}=input,recoveryKind=subjectType==='massage'?input.recoveryKind:null,name=clean(input.name,2,100),address=clean(input.address,3,300),description=clean(input.description,10,1500),contact=clean(input.contact,5,120),services=clean(input.services,2,200);
 if(!uuid(requestId)||!types.includes(subjectType)||!cities.includes(city)||!name||!address||!description||!contact||!services||subjectType==='venue'&&!services.split(/[,;]+/).some(x=>x.trim().length>=2)||subjectType==='massage'&&!['pool','spa','massage','cold','hyperbaric'].includes(recoveryKind)||input.confirmed!==true)throw fail('SOCIAL_INVALID_INPUT');
 let identity;try{identity=normalizePartnerIdentity(input);}catch{throw fail('SOCIAL_PARTNER_ENTITY_INVALID');}
 const npd=identity.entityType==='self_employed'||identity.entityType==='ip'&&input.npd===true;
 const providerType=subjectType==='massage'?input.providerType:null,publicConsent=providerType==='private'&&input.publicConsent===true;
 if(subjectType==='massage'&&(!['private','salon'].includes(providerType)||identity.entityType==='legal_entity'&&providerType!=='salon'||recoveryKind==='hyperbaric'&&providerType!=='salon'||providerType==='private'&&!publicConsent))throw fail('SOCIAL_PARTNER_ENTITY_INVALID');
 let website='';if(input.website){try{const u=new URL(input.website);if(u.protocol!=='https:'||u.username||u.password||u.href.length>500)throw Error();website=u.href;}catch{throw fail('SOCIAL_INVALID_INPUT');}}
 return {requestId,subjectType,city,details:{name,address,description,contact,website,services,recoveryKind,providerType,publicConsent,npd,...identity}};
}
export function createRussianPartnerOnboarding({pool,now=Date.now}={}){
 async function status(uid){const u=await active(pool,uid);const cabinet=await hasCabinet(pool,uid,u);const {rows}=await pool.query('SELECT * FROM sb78.partner_applications WHERE owner_user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 20',[uid]);return {cabinet,items:rows.map(view)};}
 return Object.freeze({status,async requireCabinet(uid){const u=await active(pool,uid);if(!await hasCabinet(pool,uid,u))throw fail('SOCIAL_PARTNER_REVIEW_REQUIRED',403);return uid;},
  async submit(uid,input){const {requestId,subjectType,city,details}=normalizePartnerApplication(input);return tx(pool,async db=>{
   const u=await active(db,uid,true);
   if(subjectType==='trainer'&&!verifiedRussianTrainer(u.raw_profile))throw fail('SOCIAL_PARTNER_REVIEW_REQUIRED',403);
   const {rows:[old]}=await db.query('SELECT * FROM sb78.partner_applications WHERE id=$1',[requestId]);
   if(old){if(old.owner_user_id!==uid||old.subject_type!==subjectType||old.city!==city||Object.keys(details).some(k=>old.details[k]!==details[k]))throw fail('SOCIAL_PARTNER_APPLICATION_CONFLICT',409);return view(old);}
   const {rows:[verified]}=await db.query("SELECT details FROM sb78.partner_applications WHERE owner_user_id=$1 AND status='approved' AND details ? 'entityType' ORDER BY updated_at DESC LIMIT 1",[uid]);
   if(verified&&!samePartnerIdentity(verified.details,details))throw fail('SOCIAL_PARTNER_ENTITY_CONFLICT',409);
   const {rows:[q]}=await db.query("SELECT count(*) FILTER(WHERE status='pending')::int AS pending,count(*) FILTER(WHERE created_at>=$2)::int AS recent FROM sb78.partner_applications WHERE owner_user_id=$1",[uid,new Date(now()-7*86400000)]);
   if(q.pending>=3||q.recent>=5)throw fail('SOCIAL_PARTNER_APPLICATION_LIMIT',429);
   const {rows:[row]}=await db.query('INSERT INTO sb78.partner_applications(id,owner_user_id,subject_type,city,details,created_at,updated_at) VALUES($1,$2,$3,$4,$5::jsonb,$6,$6) RETURNING *',[requestId,uid,subjectType,city,JSON.stringify(details),new Date(now())]);return view(row);
  });}
 });
}
export function createRussianPartnerOnboardingAdmin({pool,requireAdmin,now=Date.now}={}){
 async function auth(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 return Object.freeze({
  async list(token,input={}){await auth(token);const {status='pending',after=null}=input;
   if(!statuses.includes(status)||after!==null&&(!uuid(after.id)||!Number.isFinite(Date.parse(after.createdAt))))throw fail('ADMIN_INVALID_INPUT');
   const {rows}=await pool.query('SELECT a.*,u.display_name FROM sb78.partner_applications a JOIN sb78.users u ON u.id=a.owner_user_id WHERE a.status=$1 AND ($2::timestamptz IS NULL OR (a.created_at,a.id)<($2::timestamptz,$3::uuid)) ORDER BY a.created_at DESC,a.id DESC LIMIT 21',[status,after?.createdAt??null,after?.id??null]);
   const items=rows.slice(0,20).map(r=>({...view(r),ownerUserId:r.owner_user_id,ownerName:r.display_name})),last=items.at(-1);return {items,nextCursor:rows.length>20?{id:last.id,createdAt:last.createdAt}:null};
  },
  async review(token,input={}){const email=await auth(token),{id,revision,decision,confirmedOwnership,existingSubjectId=null}=input,response=clean(input.response,5,1000);
   if(!uuid(id)||!Number.isSafeInteger(revision)||revision<1||!['approved','declined'].includes(decision)||!response||decision==='approved'&&confirmedOwnership!==true||existingSubjectId!==null&&(!idOk(existingSubjectId)||decision!=='approved'))throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    const {rows:[identity]}=await db.query('SELECT owner_user_id FROM sb78.partner_applications WHERE id=$1',[id]);if(!identity)throw fail('ADMIN_PARTNER_APPLICATION_NOT_FOUND',404);
    // User before application, registry before catalogue: same lock order as partner editing.
    if(decision==='approved'){try{await active(db,identity.owner_user_id,true);}catch{throw fail('ADMIN_ACCOUNT_UNAVAILABLE',409);}}
    const {rows:[old]}=await db.query('SELECT * FROM sb78.partner_applications WHERE id=$1 FOR UPDATE',[id]);
    if(old.status!=='pending'||old.revision!==revision)throw fail('ADMIN_PARTNER_APPLICATION_STALE',409);
    let subjectId=null;
    if(decision==='approved'){
     const type=old.subject_type,d=old.details,complimentaryUntil=now()<PARTNER_SELF_SERVICE_UNTIL?new Date(PARTNER_SELF_SERVICE_UNTIL):null;subjectId=existingSubjectId??'partner-'+old.id;
     let identity;try{identity=normalizePartnerIdentity(d);}catch{throw fail('ADMIN_PARTNER_ENTITY_INVALID',409);}
     const {rows:[verified]}=await db.query("SELECT details FROM sb78.partner_applications WHERE owner_user_id=$1 AND status='approved' AND details ? 'entityType' ORDER BY updated_at DESC LIMIT 1",[old.owner_user_id]);
     if(verified&&!samePartnerIdentity(verified.details,identity))throw fail('ADMIN_PARTNER_ENTITY_CONFLICT',409);
     const {rows:[legal]}=await db.query('SELECT * FROM sb78.business_legal_profiles WHERE user_id=$1 FOR UPDATE',[old.owner_user_id]);
     if(legal?.inn&&!samePartnerIdentity({entityType:legal.entity_type,legalName:legal.legal_name,inn:legal.inn,ogrn:legal.ogrn??''},identity))throw fail('ADMIN_PARTNER_ENTITY_CONFLICT',409);
     // No payment acceptance; prefill only the verified identity, preserve other existing fields.
     if(!legal)await db.query("INSERT INTO sb78.business_legal_profiles(user_id,entity_type,legal_name,inn,ogrn,email) VALUES($1,$2,$3,$4,$5,'')",[old.owner_user_id,identity.entityType,identity.legalName,identity.inn,identity.ogrn]);
     else if(!legal.inn)await db.query('UPDATE sb78.business_legal_profiles SET entity_type=$2,legal_name=$3,inn=$4,ogrn=$5,revision=revision+1,updated_at=now() WHERE user_id=$1',[old.owner_user_id,identity.entityType,identity.legalName,identity.inn,identity.ogrn]);
     if(type==='trainer'){
      if(existingSubjectId||!verifiedRussianTrainer((await active(db,old.owner_user_id,true)).raw_profile))throw fail('ADMIN_PARTNER_APPLICATION_CONFLICT',409);
      subjectId=old.owner_user_id;
     }else{
     await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['place:'+type+':'+subjectId]);
     if(existingSubjectId){
      const {rows:[b]}=await db.query('SELECT * FROM sb78.business_listing_accounts WHERE subject_type=$1 AND subject_id=$2 FOR UPDATE',[type,subjectId]);
      const {rows:[c]}=await db.query('SELECT city,archived,card FROM sb78.place_catalog WHERE subject_type=$1 AND subject_id=$2 FOR UPDATE',[type,subjectId]);
      if(!b||!c||c.card.providerType==='private'&&!d.publicConsent||c.city!==old.city||c.archived||b.owner_user_id!==null||b.paid_until||b.complimentary_until||b.promoted_until||b.admin_paused)throw fail('ADMIN_PARTNER_APPLICATION_CONFLICT',409);
      await db.query('UPDATE sb78.business_listing_accounts SET owner_user_id=$3,complimentary_until=$4,updated_at=now() WHERE subject_type=$1 AND subject_id=$2',[type,subjectId,old.owner_user_id,complimentaryUntil]);
     }else{
      // Applicant contact is private, not copied into a public listing. Images,
      // prices and public contact details are entered by the approved owner/admin.
      const card=normalizePlaceCard(type,type==='venue'?{name:d.name,address:d.address,sports:d.services.split(/[,;]+/).map(x=>x.trim()).filter(Boolean),description:d.description,isPublished:false,photos:[]}:{name:d.name,address:d.address,description:d.description,services:d.services,providerType:d.providerType,recoveryKinds:[d.recoveryKind],isPublished:false,media:[]});
      await db.query('INSERT INTO sb78.business_listing_accounts(subject_type,subject_id,label,owner_user_id,complimentary_until) VALUES($1,$2,$3,$4,$5)',[type,subjectId,card.name,old.owner_user_id,complimentaryUntil]);
      await db.query('INSERT INTO sb78.place_catalog(subject_type,subject_id,city,card,published) VALUES($1,$2,$3,$4::jsonb,false)',[type,subjectId,old.city,JSON.stringify(card)]);
     }
     }
    }
    const {rows:[next]}=await db.query('UPDATE sb78.partner_applications SET status=$2,response=$3,subject_id=$4,revision=revision+1,updated_at=$5 WHERE id=$1 RETURNING *',[id,decision,response,subjectId,new Date(now())]);
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',[randomUUID(),email,'partner.application.review','partner_application',id,JSON.stringify({status:old.status,revision}),JSON.stringify({status:decision,revision:next.revision,subjectId,existing:!!existingSubjectId,pilotUntil:decision==='approved'&&now()<PARTNER_SELF_SERVICE_UNTIL?new Date(PARTNER_SELF_SERVICE_UNTIL).toISOString():null})]);
    return {...view(next),ownerUserId:old.owner_user_id};
   });
  }
 });
}
