import {randomUUID} from 'node:crypto';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,180}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const formats=['feed_card','feed_video','individual'];
const statuses=['new','reviewing','agreed','declined'];
const view=r=>({id:r.id,subjectType:r.subject_type,subjectId:r.subject_id,format:r.format,brief:r.brief,status:r.status,response:r.response,revision:r.revision,createdAt:new Date(r.created_at).toISOString(),updatedAt:new Date(r.updated_at).toISOString()});
async function tx(pool,fn){const db=await pool.connect();try{await db.query('BEGIN');const result=await fn(db);await db.query('COMMIT');return result;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}}
async function active(db,uid,lock=false){
 if(!uidOk(uid))throw fail('SOCIAL_INVALID_INPUT');
 const {rows:[r]}=await db.query('SELECT status,raw_profile FROM sb78.users WHERE id=$1'+(lock?' FOR UPDATE':''),[uid]);
 if(r?.status!=='active'||r.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
}
export function createRussianPartnerAdRequests({pool,now=Date.now}){
 return Object.freeze({
  async list(uid){
   await active(pool,uid);
   const {rows}=await pool.query('SELECT * FROM sb78.partner_ad_requests WHERE owner_user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 50',[uid]);
   return {items:rows.map(view)};
  },
  async create(uid,input={}){
   const {requestId,subjectType,subjectId,format}=input??{},brief=typeof input?.brief==='string'?input.brief.trim():'';
   if(!uuid(requestId)||!['venue','massage'].includes(subjectType)||!idOk(subjectId)||!formats.includes(format)||brief.length<10||brief.length>1500)throw fail('SOCIAL_INVALID_INPUT');
   return tx(pool,async db=>{
    await active(db,uid,true);
    const {rows:[prior]}=await db.query('SELECT * FROM sb78.partner_ad_requests WHERE id=$1',[requestId]);
    if(prior){if(prior.owner_user_id!==uid||prior.subject_type!==subjectType||prior.subject_id!==subjectId||prior.format!==format||prior.brief!==brief)throw fail('SOCIAL_PARTNER_AD_CONFLICT',409);return view(prior);}
    const {rows:[owner]}=await db.query('SELECT owner_user_id,admin_paused FROM sb78.business_listing_accounts WHERE subject_type=$1 AND subject_id=$2 FOR UPDATE',[subjectType,subjectId]);
    if(owner?.owner_user_id!==uid||owner.admin_paused)throw fail('SOCIAL_ACCESS_DENIED',403);
    const {rows:[q]}=await db.query('SELECT count(*)::int AS n FROM sb78.partner_ad_requests WHERE owner_user_id=$1 AND created_at>=$2',[uid,new Date(now()-7*86400000)]);
    if(q.n>=3)throw fail('SOCIAL_PARTNER_AD_LIMIT',429);
    const at=new Date(now()),{rows:[r]}=await db.query('INSERT INTO sb78.partner_ad_requests(id,owner_user_id,subject_type,subject_id,format,brief,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$7) RETURNING *',[requestId,uid,subjectType,subjectId,format,brief,at]);
    return view(r);
   });
  }
 });
}
export function createRussianPartnerAdAdmin({pool,requireAdmin,now=Date.now}){
 async function auth(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 return Object.freeze({
  async list(token,input={}){
   await auth(token);const {status='all',after=null}=input??{};
   if(status!=='all'&&!statuses.includes(status)||after!==null&&(!uuid(after.id)||!Number.isFinite(Date.parse(after.createdAt))))throw fail('ADMIN_INVALID_INPUT');
   const {rows}=await pool.query("SELECT r.*,b.label FROM sb78.partner_ad_requests r LEFT JOIN sb78.business_listing_accounts b USING(subject_type,subject_id) WHERE ($1='all' OR r.status=$1) AND ($2::timestamptz IS NULL OR (r.created_at,r.id)<($2::timestamptz,$3::uuid)) ORDER BY r.created_at DESC,r.id DESC LIMIT 21",[status,after?.createdAt??null,after?.id??null]);
   const items=rows.slice(0,20).map(r=>({...view(r),ownerUserId:r.owner_user_id,label:r.label??r.subject_id}));
   const last=items.at(-1);return {items,nextCursor:rows.length>20?{id:last.id,createdAt:last.createdAt}:null};
  },
  async review(token,input={}){
   const email=await auth(token),{id,revision,status}=input??{},response=typeof input?.response==='string'?input.response.trim():'';
   if(!uuid(id)||!Number.isSafeInteger(revision)||revision<1||!['reviewing','agreed','declined'].includes(status)||response.length<5||response.length>1000)throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    const {rows:[old]}=await db.query('SELECT * FROM sb78.partner_ad_requests WHERE id=$1 FOR UPDATE',[id]);
    if(!old)throw fail('ADMIN_PARTNER_AD_NOT_FOUND',404);
    if(old.revision!==revision||!((old.status==='new'&&status==='reviewing')||(old.status==='reviewing'&&['agreed','declined'].includes(status))))throw fail('ADMIN_PARTNER_AD_STALE',409);
    const {rows:[r]}=await db.query('UPDATE sb78.partner_ad_requests SET status=$2,response=$3,revision=revision+1,updated_at=$4 WHERE id=$1 RETURNING *',[id,status,response,new Date(now())]);
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',[randomUUID(),email,'partner.ad_request.review','partner_ad_request',id,JSON.stringify({revision:old.revision,status:old.status}),JSON.stringify({revision:r.revision,status:r.status})]);
    return view(r);
   });
  }
 });
}
