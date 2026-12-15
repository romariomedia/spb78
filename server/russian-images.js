import sharp from 'sharp';
import {requireRussianStoryUpload} from './russian-stories.js';
import {PUBLIC_DISSEMINATION_VERSION} from '../shared/public-consent-policy.js';
import {feedCutoff} from '../shared/feed-retention.js';
import {FEED_PUBLICATION_CONSENT_VERSION} from '../shared/feed-publication.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const types={'image/jpeg':'jpeg','image/png':'png','image/webp':'webp'};
const basePurposes=['avatar','portfolio','feed-image'];
export const IMAGE_MAX_BYTES=10*1024*1024;
async function active(db,uid,lock=false){
 const {rows:[r]}=await db.query("SELECT id,raw_profile FROM sb78.users WHERE id=$1 AND status='active' AND raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb"+(lock?' FOR UPDATE':''),[uid]);
 if(!r)throw fail('MEDIA_ACCOUNT_UNAVAILABLE',403);return r;
}
const refs=r=>({avatarAssetId:r.raw_profile?.avatarAssetId??null,portfolioAssetIds:r.raw_profile?.portfolioAssetIds??[],revision:r.raw_profile?.photoRevision??0});
async function tx(pool,fn){const db=await pool.connect();try{await db.query('BEGIN');const r=await fn(db);await db.query('COMMIT');return r;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}}
export function createRussianImageService({pool,media,now=Date.now,allowStories=false}={}){
 const purposes=allowStories?[...basePurposes,'story-image']:basePurposes;
 if(!pool||!media)throw fail('MEDIA_NOT_CONFIGURED',503);
 async function access(viewer,id){
  const actor=await active(pool,viewer);
  const {rows:[r]}=await pool.query("SELECT a.owner_user_id,a.metadata->>'purpose' AS purpose,a.created_at,u.raw_profile,c.active AS consent_active,c.version AS consent_version,c.groups FROM sb78.media_assets a JOIN sb78.users u ON u.id=a.owner_user_id AND u.status='active' LEFT JOIN sb78.public_dissemination_consents c ON c.user_id=u.id WHERE a.id=$1 AND a.provider='supabase_storage' AND a.public_url='' AND a.mime_type='image/jpeg' AND a.media_type='image' AND a.metadata->>'visibility'='private' AND a.cleanup_state='live' AND a.metadata->>'purpose'=ANY($2::text[]) AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb",[id,purposes]);
  if(!r)throw fail('MEDIA_NOT_FOUND',404);
  if(r.purpose==='story-image'){if((await pool.query("SELECT 1 FROM sb78.stories s WHERE s.media_asset_id=$1 AND s.author_user_id=$2 AND s.removed_at IS NULL AND s.expires_at>$3 AND s.created_at<=$3",[id,r.owner_user_id,new Date(now())])).rowCount&&!(r.raw_profile?.blockedUserIds?.includes?.(viewer)||actor.raw_profile?.blockedUserIds?.includes?.(r.owner_user_id)))return r.owner_user_id;throw fail('MEDIA_NOT_FOUND',404);}
  if(r.owner_user_id===viewer){
   // An unpublished draft is available for seven days. Older feed assets
   // remain readable to their owner only while referenced by a current post.
   if(r.purpose!=='feed-image'||new Date(r.created_at).getTime()>now()-7*86400000)return r.owner_user_id;
   if((await pool.query("SELECT 1 FROM sb78.feed_posts WHERE media_asset_id=$1 AND author_user_id=$2 AND status IN ('active','hidden') AND created_at>$3 AND created_at<=$4 LIMIT 1",[id,viewer,feedCutoff(now()),new Date(now())])).rowCount)return r.owner_user_id;
   throw fail('MEDIA_NOT_FOUND',404);
  }
  if(r.raw_profile?.blockedUserIds?.includes?.(viewer)||actor.raw_profile?.blockedUserIds?.includes?.(r.owner_user_id))throw fail('MEDIA_NOT_FOUND',404);
  const consent=r.consent_active===true&&r.consent_version===PUBLIC_DISSEMINATION_VERSION&&Array.isArray(r.groups);
  if(r.purpose==='avatar'&&consent&&r.groups.includes('identity')&&r.raw_profile?.avatarAssetId===id)return r.owner_user_id;
  if(r.purpose==='portfolio'&&consent&&r.groups.includes('portfolio')&&Array.isArray(r.raw_profile?.portfolioAssetIds)&&r.raw_profile.portfolioAssetIds.includes(id))return r.owner_user_id;
  if(r.purpose==='feed-image'&&(await pool.query("SELECT 1 FROM sb78.feed_posts WHERE media_asset_id=$1 AND author_user_id=$2 AND status='active' AND publication_consent_version=$3 AND legacy_media_url IS NULL AND created_at>$4 AND created_at<=$5 LIMIT 1",[id,r.owner_user_id,FEED_PUBLICATION_CONSENT_VERSION,feedCutoff(now()),new Date(now())])).rowCount)return r.owner_user_id;
  throw fail('MEDIA_NOT_FOUND',404);
 }
 return Object.freeze({
  async upload(uid,bytes,mime,purpose){
   if(!purposes.includes(purpose)||!Object.hasOwn(types,mime))throw fail('MEDIA_UNSUPPORTED_TYPE',415);
   if(!Buffer.isBuffer(bytes)||!bytes.length)throw fail('MEDIA_INVALID_FILE');
   if(bytes.length>IMAGE_MAX_BYTES)throw fail('MEDIA_TOO_LARGE',413);
   if(purpose==='story-image')await requireRussianStoryUpload(pool,uid,now());else await active(pool,uid);
   let normalized;
   try{
    const img=sharp(bytes,{limitInputPixels:24000000,failOn:'error'}),info=await img.metadata();
    if(info.format!==types[mime]||(info.pages||1)!==1)throw Error('Invalid image');
    const size=purpose==='avatar'?768:1600;
    normalized=await img.rotate().resize({width:size,height:size,fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).jpeg({quality:82,mozjpeg:true}).toBuffer();
   }catch{throw fail('MEDIA_INVALID_FILE');}
   // Per-account serialization, fail fast rather than holding all pool
   // connections waiting on storage. Purpose-specific image quota only.
   return tx(pool,async db=>{
    const {rows:[lock]}=await db.query("SELECT pg_try_advisory_xact_lock(hashtext($1)) AS locked",['image-upload:'+uid]);
    if(!lock.locked)throw fail('MEDIA_UPLOAD_BUSY',429);
    if(purpose==='story-image')await requireRussianStoryUpload(db,uid,now(),true);else await active(db,uid,true);
    const {rows:[q]}=await db.query("SELECT count(*) FILTER(WHERE cleanup_state<>'deleted')::int AS total,count(*) FILTER(WHERE created_at >= $2)::int AS recent FROM sb78.media_assets WHERE owner_user_id=$1 AND provider='supabase_storage' AND metadata->>'purpose'=ANY($3::text[])",[uid,new Date(now()-86400000),purpose==='story-image'?['story-image']:basePurposes]);
    if(q.total>=100||q.recent>=20)throw fail('MEDIA_QUOTA_EXCEEDED',429);
    const r=await media.upload(uid,normalized,'image/jpeg',{purpose,db});
    return {...r,purpose};
   });
  },
  async profile(uid){return refs(await active(pool,uid));},
  async setProfile(uid,input={}){
   const {avatarAssetId,portfolioAssetIds,revision}=input||{};
   if(avatarAssetId!==null&&!uuid(avatarAssetId)||!Array.isArray(portfolioAssetIds)||portfolioAssetIds.length>5||!portfolioAssetIds.every(uuid)||new Set(portfolioAssetIds).size!==portfolioAssetIds.length||!Number.isSafeInteger(revision)||revision<0||Object.keys(input||{}).some(k=>!['avatarAssetId','portfolioAssetIds','revision'].includes(k)))throw fail('MEDIA_INVALID_FILE');
   return tx(pool,async db=>{
    const user=await active(db,uid,true),before=refs(user);
    if(before.revision!==revision)throw fail('MEDIA_PROFILE_STALE',409);
    const ids=[...(avatarAssetId?[avatarAssetId]:[]),...portfolioAssetIds];
    const {rows}=await db.query("SELECT id,metadata->>'purpose' AS purpose FROM sb78.media_assets WHERE id=ANY($1::uuid[]) AND owner_user_id=$2 AND provider='supabase_storage' AND public_url='' AND media_type='image' AND mime_type='image/jpeg' AND metadata->>'visibility'='private' AND cleanup_state='live' FOR SHARE",[ids,uid]);
    if(avatarAssetId&&!rows.some(x=>x.id===avatarAssetId&&x.purpose==='avatar')||portfolioAssetIds.some(id=>!rows.some(x=>x.id===id&&x.purpose==='portfolio')))throw fail('MEDIA_NOT_FOUND',404);
    const patch={avatarAssetId,portfolioAssetIds,photoRevision:revision+1};
    await db.query("UPDATE sb78.users SET raw_profile=raw_profile || $2::jsonb,updated_at=now() WHERE id=$1",[uid,JSON.stringify(patch)]);
    return {avatarAssetId,portfolioAssetIds,revision:revision+1};
   });
  },
  async read(uid,id){
   if(!uuid(id))throw fail('MEDIA_INVALID_ID');
   const owner=await access(uid,id),file=await media.read(owner,id);
   // Re-check after slow storage read. A concurrent consent revocation or
   // detach must not release the previously fetched image.
   if(await access(uid,id)!==owner||file.mimeType!=='image/jpeg')throw fail('MEDIA_NOT_FOUND',404);
   return file;
  }
 });
}
