import {publicationProfileEligible} from './russian-publication-eligibility.js';
import {createHash} from 'node:crypto';
import {hasPremiumAccess} from '../shared/access-policy.js';
import {PUBLIC_DISSEMINATION_VERSION} from '../shared/public-consent-policy.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const idOk=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
async function actor(db,uid,lock=false){const {rows:[u]}=await db.query("SELECT id,display_name,premium_until,is_verified,raw_profile,status,email_normalized,bio FROM sb78.users WHERE id=$1 AND status='active' AND raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb"+(lock?' FOR UPDATE':''),[uid]);if(!u)throw fail('STORY_DENIED',403);return u;}
async function assertStoryPublisher(db,u,at,lock=false){
 if(!await publicationProfileEligible(db,u,lock)||!hasPremiumAccess({premiumUntil:u.premium_until},at))throw fail('STORY_PREMIUM_REQUIRED',403);
}
export async function requireRussianStoryPublisher(db,uid,at,lock=false){
 const u=await actor(db,uid,lock);await assertStoryPublisher(db,u,at,lock);return u;
}
async function requireStoryQuota(db,uid,at){
 const {rows:[q]}=await db.query('SELECT count(*)::int AS n FROM sb78.stories WHERE author_user_id=$1 AND created_at>$2',[uid,new Date(at-86400000)]);if(q.n>=5)throw fail('STORY_LIMIT',429);
}
export async function requireRussianStoryUpload(db,uid,at,lock=false){
 await requireRussianStoryPublisher(db,uid,at,lock);
 await requireStoryQuota(db,uid,at);
}
const view=r=>({id:r.id,authorId:r.author_user_id,authorName:r.display_name||'Спортсмен',avatarAssetId:uuid(r.avatar)?r.avatar:null,mediaAssetId:r.media_asset_id,mediaType:r.media_type==='video'?'video':'image',caption:r.caption,createdAt:Date.parse(r.created_at),expiresAt:Date.parse(r.expires_at)});
export function createRussianStories({pool,now=Date.now,allowVideos=false}){
 return {
 async list(uid){const u=await actor(pool,uid),at=new Date(now());const {rows}=await pool.query("SELECT s.*,a.media_type,CASE WHEN c.active AND c.version=$4 AND c.groups ? 'identity' THEN u.display_name ELSE 'Спортсмен' END AS display_name,CASE WHEN c.active AND c.version=$4 AND c.groups ? 'identity' THEN u.raw_profile->>'avatarAssetId' ELSE NULL END AS avatar FROM sb78.stories s JOIN sb78.users u ON u.id=s.author_user_id JOIN sb78.media_assets a ON a.id=s.media_asset_id AND a.cleanup_state='live' LEFT JOIN sb78.public_dissemination_consents c ON c.user_id=u.id WHERE ($5 OR a.media_type='image') AND s.removed_at IS NULL AND s.expires_at>$2 AND s.created_at<=$2 AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(u.raw_profile->'blockedUserIds' ? $1,false) AND NOT (u.id=ANY($3::varchar[])) ORDER BY s.created_at DESC,s.id LIMIT 100",[uid,at,Array.isArray(u.raw_profile?.blockedUserIds)?u.raw_profile.blockedUserIds.filter(x=>typeof x==='string'):[],PUBLIC_DISSEMINATION_VERSION,allowVideos]);return {videoEnabled:allowVideos,stories:rows.map(view).filter(x=>allowVideos||x.mediaType==='image')};},
 async create(uid,b={}){if(!uuid(b.mediaAssetId)||!uuid(b.requestId)||b.confirmed!==true||typeof b.caption!=='string'||b.caption.length>240)throw fail('STORY_INVALID');
 const db=await pool.connect();try{await db.query('BEGIN');const u=await actor(db,uid,true),at=now(),id=createHash('sha256').update(uid+':'+b.requestId).digest('hex');
 await assertStoryPublisher(db,u,at,true);
 const {rows:[old]}=await db.query('SELECT * FROM sb78.stories WHERE id=$1',[id]);if(old){if(old.media_asset_id!==b.mediaAssetId||old.caption!==b.caption.trim()||old.removed_at||Date.parse(old.expires_at)<=at)throw fail('STORY_CONFLICT',409);await db.query('COMMIT');return {id};}
 await requireStoryQuota(db,uid,at);
 const found=await db.query("SELECT id FROM sb78.media_assets WHERE id=$1 AND owner_user_id=$2 AND provider='supabase_storage' AND cleanup_state='live' AND public_url='' AND metadata->>'visibility'='private' AND ((mime_type='image/jpeg' AND media_type='image' AND metadata->>'purpose'='story-image') OR ($4 AND mime_type='video/mp4' AND media_type='video' AND bytes<=8388608 AND metadata->>'purpose'='story-video')) AND created_at>$3 FOR UPDATE",[b.mediaAssetId,uid,new Date(at-3600000),allowVideos]);if(!found.rowCount)throw fail('STORY_MEDIA_NOT_FOUND',404);
 await db.query('INSERT INTO sb78.stories(id,author_user_id,media_asset_id,caption,created_at,expires_at) VALUES($1,$2,$3,$4,$5,$6)',[id,uid,b.mediaAssetId,b.caption.trim(),new Date(at),new Date(at+86400000)]);await db.query('COMMIT');return {id};
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}},
 async remove(uid,b={}){if(!idOk(b.id))throw fail('STORY_INVALID');await actor(pool,uid);const r=await pool.query('UPDATE sb78.stories SET removed_at=COALESCE(removed_at,$3) WHERE id=$1 AND author_user_id=$2',[b.id,uid,new Date(now())]);if(!r.rowCount)throw fail('STORY_NOT_FOUND',404);return {ok:true};}
 };
}
