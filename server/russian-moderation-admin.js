import {randomUUID} from 'node:crypto';
import {feedCutoff} from '../shared/feed-retention.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const postOk=v=>typeof v==='string'&&/^post_[a-f0-9-]{36}$/.test(v);
const reasonOf=v=>typeof v==='string'&&v.trim().length>=5&&v.trim().length<=300?v.trim():null;
const revisionOk=v=>Number.isSafeInteger(v)&&v>0;
const tx=async(pool,fn)=>{const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}};
const iso=v=>v?new Date(v).toISOString():null;
const userView=r=>({id:r.id,name:r.display_name||'Спортсмен',status:r.status,suspended:r.status==='suspended'||r.raw_profile?.isSuspended===true,verified:r.is_verified===true,premiumUntil:iso(r.premium_until),createdAt:iso(r.created_at),revision:r.moderation_revision});
const postView=r=>({id:r.id,authorId:r.author_user_id,authorName:r.display_name||'Спортсмен',status:r.status,content:r.content||'',createdAt:iso(r.created_at),revision:r.moderation_revision});
const userColumns='id,display_name,status,is_verified,premium_until,created_at,moderation_revision,raw_profile';
async function audit(db,email,action,type,id,before,after,reason){
 await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',[randomUUID(),email,action,type,id,JSON.stringify(before),JSON.stringify({...after,reason})]);
}
function pageInput(input,statuses,validateId){
 const {status='all',search='',cursor=null,limit=20}=input||{};
 if(!statuses.includes(status)||typeof search!=='string'||search.length>100||cursor!==null&&!validateId(cursor)||!Number.isInteger(limit)||limit<1||limit>50)throw fail('ADMIN_INVALID_INPUT');
 return {status,search:search.trim(),cursor,limit};
}
export function createRussianModerationAdmin({pool,requireAdmin,now=Date.now}={}){
 if(!pool||typeof requireAdmin!=='function')throw fail('ADMIN_CONFIG_REQUIRED',503);
 async function authorize(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 return Object.freeze({
  async users(token,input={}){
   await authorize(token);const {status,search,cursor,limit}=pageInput(input,['all','active','suspended'],uidOk);
   const {rows}=await pool.query("SELECT "+userColumns+" FROM sb78.users WHERE status IN ('active','suspended') AND ($1='all' OR ($1='suspended' AND (status='suspended' OR raw_profile->'isSuspended'='true'::jsonb)) OR ($1='active' AND status='active' AND raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb)) AND ($2='' OR strpos(lower(COALESCE(display_name,'')),lower($2))>0 OR id=$2) AND ($3::varchar IS NULL OR id>$3) ORDER BY id LIMIT $4",[status,search,cursor,limit+1]);
   return {items:rows.slice(0,limit).map(userView),nextCursor:rows.length>limit?rows[limit-1].id:null};
  },
  async setSuspension(token,input={}){
   const email=await authorize(token),{userId,revision,suspended}=input||{},reason=reasonOf(input?.reason);
   if(!uidOk(userId)||!revisionOk(revision)||typeof suspended!=='boolean'||!reason)throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    const {rows:[r]}=await db.query('SELECT '+userColumns+',email_normalized FROM sb78.users WHERE id=$1 FOR UPDATE',[userId]);
    if(!r)throw fail('ADMIN_USER_NOT_FOUND',404);
    if(!['active','suspended'].includes(r.status)||r.moderation_revision!==revision)throw fail('ADMIN_MODERATION_STALE',409);
    if(r.email_normalized?.toLowerCase()===email.toLowerCase())throw fail('ADMIN_PROTECTED_ACCOUNT',403);
    const before=userView(r),nextStatus=suspended?'suspended':'active';
    if(r.status===nextStatus&&r.raw_profile?.isSuspended===suspended)return {ok:true,user:before,changed:false};
    const {rows:[next]}=await db.query("UPDATE sb78.users SET status=$2,raw_profile=jsonb_set(raw_profile,'{isSuspended}',to_jsonb($3::boolean),true),moderation_revision=moderation_revision+1,updated_at=now() WHERE id=$1 RETURNING "+userColumns,[userId,nextStatus,suspended]);
    const after=userView(next);
    await audit(db,email,suspended?'user.suspend':'user.restore','user',userId,{status:before.status,suspended:before.suspended,revision:before.revision},{status:after.status,suspended:after.suspended,revision:after.revision},reason);
    return {ok:true,user:after,changed:true};
   });
  },
  async posts(token,input={}){
   await authorize(token);const {status,search,cursor,limit}=pageInput(input,['all','active','hidden','removed'],postOk);
   const {rows}=await pool.query("SELECT p.id,p.author_user_id,p.status,p.content,p.created_at,p.moderation_revision,u.display_name FROM sb78.feed_posts p LEFT JOIN sb78.users u ON u.id=p.author_user_id WHERE p.id ~ '^post_[a-f0-9-]{36}$' AND p.status IN ('active','hidden','removed') AND ($1='all' OR p.status=$1) AND ($2='' OR p.id=$2 OR p.author_user_id=$2 OR strpos(lower(COALESCE(p.content,'')),lower($2))>0) AND ($3::varchar IS NULL OR p.id>$3) AND p.created_at>$5 AND p.created_at<=$6 ORDER BY p.id LIMIT $4",[status,search,cursor,limit+1,feedCutoff(now()),new Date(now())]);
   return {items:rows.slice(0,limit).map(postView),nextCursor:rows.length>limit?rows[limit-1].id:null};
  },
  async setPostHidden(token,input={}){
   const email=await authorize(token),{postId,revision,hidden}=input||{},reason=reasonOf(input?.reason);
   if(!postOk(postId)||!revisionOk(revision)||typeof hidden!=='boolean'||!reason)throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    const {rows:[r]}=await db.query('SELECT id,author_user_id,status,content,created_at,moderation_revision FROM sb78.feed_posts WHERE id=$1 FOR UPDATE',[postId]);
    if(!r)throw fail('ADMIN_POST_NOT_FOUND',404);
    if(new Date(r.created_at)<=feedCutoff(now())||!['active','hidden'].includes(r.status)||r.moderation_revision!==revision)throw fail('ADMIN_MODERATION_STALE',409);
    const status=hidden?'hidden':'active';
    if(r.status===status)return {ok:true,id:postId,status,revision,changed:false};
    const {rows:[next]}=await db.query('UPDATE sb78.feed_posts SET status=$2,moderation_revision=moderation_revision+1,updated_at=now() WHERE id=$1 RETURNING moderation_revision',[postId,status]);
    await audit(db,email,hidden?'feed.hide':'feed.restore','feedPost',postId,{status:r.status,revision},{status,revision:next.moderation_revision},reason);
    return {ok:true,id:postId,status,revision:next.moderation_revision,changed:true};
   });
  }
 });
}
