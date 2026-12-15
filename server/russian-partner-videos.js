
import {createHash} from 'node:crypto';
import {normalizeRussianVideo,VIDEO_LIMITS} from './russian-videos.js';
import {russianPlaceVisible,PARTNER_SELF_SERVICE_FROM,PARTNER_SELF_SERVICE_UNTIL} from './russian-place-catalog.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const valid=b=>Buffer.isBuffer(b)&&b.length>=16&&b.toString('ascii',4,8)==='ftyp';
export const PARTNER_VIDEO_LIMITS=Object.freeze({perCard:3,totalBytes:128*1024*1024,inputBytes:VIDEO_LIMITS.inputBytes,outputBytes:VIDEO_LIMITS.outputBytes});
/** Scoped catalogue video storage. Never used for advertising or feed publication. */
export function createRussianPartnerVideos({pool,media,now=Date.now,normalize=normalizeRussianVideo,allowPublication=false}={}){
 let busy=false;
 async function scope(db,uid,type,id){
  if(typeof uid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(uid)||!['venue','massage'].includes(type)||typeof id!=='string'||!/^[A-Za-z0-9_:-]{1,180}$/.test(id))throw fail('SOCIAL_INVALID_INPUT');
  const at=now();if(at<PARTNER_SELF_SERVICE_FROM||at>=PARTNER_SELF_SERVICE_UNTIL)throw fail('SOCIAL_PARTNER_PILOT_CLOSED',403);
  const {rows:[r]}=await db.query("SELECT b.admin_paused,c.archived FROM sb78.business_listing_accounts b JOIN sb78.place_catalog c USING(subject_type,subject_id) JOIN sb78.users u ON u.id=b.owner_user_id WHERE b.subject_type=$1 AND b.subject_id=$2 AND b.owner_user_id=$3 AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb",[type,id,uid]);
  if(!r||r.admin_paused||r.archived)throw fail('SOCIAL_ACCESS_DENIED',403);
 }
 async function asset(db,uid,type,subjectId,id){
  const {rows:[r]}=await db.query("SELECT id,bytes FROM sb78.media_assets WHERE id=$1 AND owner_user_id=$2 AND provider='supabase_storage' AND cleanup_state='live' AND public_url='' AND mime_type='video/mp4' AND media_type='video' AND bytes BETWEEN 1 AND 8388608 AND metadata->>'visibility'='private' AND metadata->>'purpose'='partner-video' AND metadata->>'partnerSubjectType'=$3 AND metadata->>'partnerSubjectId'=$4",[id,uid,type,subjectId]);
  if(!r)throw fail('MEDIA_NOT_FOUND',404);return r;
 }
 async function publishedOwner(viewer,type,subjectId,id){
  if(!allowPublication||!uuid(id)||!['venue','massage'].includes(type)||typeof subjectId!=='string'||!/^[A-Za-z0-9_:-]{1,180}$/.test(subjectId))throw fail('MEDIA_NOT_FOUND',404);
  const {rows:[actor]}=await pool.query("SELECT raw_profile FROM sb78.users WHERE id=$1 AND status='active' AND raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb",[viewer]);
  if(!actor)throw fail('MEDIA_NOT_FOUND',404);
  const {rows:[r]}=await pool.query("SELECT b.owner_user_id,u.raw_profile FROM sb78.place_catalog c JOIN sb78.business_listing_accounts b USING(subject_type,subject_id) JOIN sb78.users u ON u.id=b.owner_user_id WHERE c.subject_type=$1 AND c.subject_id=$2 AND c.published AND NOT c.archived AND NOT b.admin_paused AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND c.card->'partnerVideoIds' ? $3",[type,subjectId,id]);
  if(!r||!await russianPlaceVisible(pool,type,subjectId,now()))throw fail('MEDIA_NOT_FOUND',404);
  if(r.owner_user_id!==viewer&&(r.raw_profile?.blockedUserIds?.includes?.(viewer)||actor.raw_profile?.blockedUserIds?.includes?.(r.owner_user_id)))throw fail('MEDIA_NOT_FOUND',404);
  await asset(pool,r.owner_user_id,type,subjectId,id);return r.owner_user_id;
 }
 const result=r=>({id:r.id,mediaType:'video',mimeType:'video/mp4',purpose:'partner-video',bytes:Number(r.bytes)});
 return Object.freeze({
  async list(uid,type,subjectId){
   await scope(pool,uid,type,subjectId);
   const {rows:[data]}=await pool.query(`WITH scoped AS (
     SELECT a.id,a.bytes,a.created_at,a.cleanup_state,a.public_url,a.mime_type,a.media_type,a.metadata,d.detached_at
     FROM sb78.media_assets a LEFT JOIN sb78.partner_media_detachments d ON d.kind='video' AND d.asset_id=a.id::text
     WHERE a.owner_user_id=$1 AND a.provider='supabase_storage' AND a.cleanup_state<>'deleted' AND a.metadata->>'purpose'='partner-video' AND a.metadata->>'partnerSubjectType'=$2 AND a.metadata->>'partnerSubjectId'=$3
    ), available AS (
     SELECT id,bytes,created_at,detached_at FROM scoped WHERE cleanup_state='live' AND public_url='' AND mime_type='video/mp4' AND media_type='video' AND bytes BETWEEN 16 AND 8388608 AND metadata->>'visibility'='private' ORDER BY created_at DESC,id DESC LIMIT 3
    ) SELECT (SELECT count(*)::int FROM scoped) AS used,COALESCE((SELECT sum(bytes) FROM scoped),0)::bigint AS used_bytes,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'bytes',bytes,'created_at',created_at,'detached_at',detached_at) ORDER BY created_at DESC,id DESC) FROM available),'[]'::jsonb) AS items`,[uid,type,subjectId]);
   await scope(pool,uid,type,subjectId);
   if(!data||!Number.isSafeInteger(data.used)||data.used<0||!Number.isSafeInteger(Number(data.used_bytes))||Number(data.used_bytes)<0)throw fail('SOCIAL_NOT_CONFIGURED',503);
   return {limit:PARTNER_VIDEO_LIMITS.perCard,used:data.used,usedBytes:Number(data.used_bytes),items:data.items.map(r=>({...result(r),createdAt:new Date(r.created_at).toISOString(),detachedAt:r.detached_at?new Date(r.detached_at).toISOString():null}))};
  },
  async upload(uid,type,subjectId,bytes,mime){
   if(mime!=='video/mp4'||!valid(bytes))throw fail('MEDIA_INVALID_FILE');
   if(bytes.length>PARTNER_VIDEO_LIMITS.inputBytes)throw fail('MEDIA_TOO_LARGE',413);
   if(busy)throw fail('MEDIA_UPLOAD_BUSY',429);busy=true;
   let db,locked=false,destroy=false;
   try{
    await scope(pool,uid,type,subjectId);
    db=await pool.connect();const {rows:[lock]}=await db.query("SELECT pg_try_advisory_lock(hashtext('sb78-feed-video-worker')) AS locked");locked=lock.locked;
    if(!locked)throw fail('MEDIA_UPLOAD_BUSY',429);
    const {rows:[q]}=await db.query("SELECT count(*) FILTER(WHERE owner_user_id=$1 AND metadata->>'partnerSubjectType'=$2 AND metadata->>'partnerSubjectId'=$3)::int AS count,COALESCE(sum(bytes),0)::bigint AS total FROM sb78.media_assets WHERE provider='supabase_storage' AND cleanup_state<>'deleted' AND metadata->>'purpose'='partner-video'",[uid,type,subjectId]);
    const normalized=await normalize(bytes);if(!valid(normalized)||normalized.length>PARTNER_VIDEO_LIMITS.outputBytes)throw fail('MEDIA_INVALID_FILE');
    await scope(db,uid,type,subjectId);
    const sha=createHash('sha256').update(normalized).digest('hex');
    const {rows:[existing]}=await db.query("SELECT id,bytes FROM sb78.media_assets WHERE owner_user_id=$1 AND metadata->>'purpose'='partner-video' AND metadata->>'partnerSubjectType'=$2 AND metadata->>'partnerSubjectId'=$3 AND sha256=$4 AND cleanup_state='live' LIMIT 1",[uid,type,subjectId,sha]);
    if(existing)return result(existing);
    if(q.count>=PARTNER_VIDEO_LIMITS.perCard||Number(q.total)+normalized.length>PARTNER_VIDEO_LIMITS.totalBytes)throw fail('MEDIA_QUOTA_EXCEEDED',429);
    return result(await media.upload(uid,normalized,'video/mp4',{purpose:'partner-video',partnerScope:{type,id:subjectId},db}));
   }finally{
    try{if(locked)await db.query("SELECT pg_advisory_unlock(hashtext('sb78-feed-video-worker'))");}catch{destroy=true;}
    finally{db?.release(destroy);busy=false;}
   }
  },
  async readPublished(viewer,type,subjectId,id){
   const owner=await publishedOwner(viewer,type,subjectId,id),file=await media.read(owner,id);
   if(await publishedOwner(viewer,type,subjectId,id)!==owner||file.mimeType!=='video/mp4'||!valid(file.bytes)||file.bytes.length>PARTNER_VIDEO_LIMITS.outputBytes)throw fail('MEDIA_NOT_FOUND',404);
   return file;
  },
  async preview(uid,type,subjectId,id){
   if(!uuid(id))throw fail('MEDIA_INVALID_ID');
   await scope(pool,uid,type,subjectId);await asset(pool,uid,type,subjectId,id);
   const file=await media.read(uid,id);
   await scope(pool,uid,type,subjectId);await asset(pool,uid,type,subjectId,id);
   if(file.mimeType!=='video/mp4'||!valid(file.bytes)||file.bytes.length>PARTNER_VIDEO_LIMITS.outputBytes)throw fail('MEDIA_NOT_FOUND',404);
   return file;
  }
 });
}
