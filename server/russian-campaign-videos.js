import {createHash,randomUUID} from 'node:crypto';
import {normalizeRussianVideo,VIDEO_LIMITS} from './russian-videos.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,180}$/.test(v);
const assetOk=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const mp4=v=>Buffer.isBuffer(v)&&v.length>=16&&v.toString('ascii',4,8)==='ftyp';
const hash=v=>createHash('sha256').update(v).digest('hex');
export const CAMPAIGN_VIDEO_LIMITS=Object.freeze({perCampaign:2,totalBytes:64*1024*1024,inputBytes:VIDEO_LIMITS.inputBytes,outputBytes:VIDEO_LIMITS.outputBytes,seconds:VIDEO_LIMITS.seconds});
export function createRussianCampaignVideos({pool,requireAdmin,now=Date.now,normalize=normalizeRussianVideo}={}){
 async function admin(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 async function campaign(db,id,upload=false){
  if(!idOk(id))throw fail('ADMIN_INVALID_INPUT');
  const {rows:[r]}=await db.query('SELECT id,ends_at,published,card FROM sb78.feed_partner_offers WHERE id=$1',[id]);
  if(!r)throw fail('ADMIN_PARTNER_CAMPAIGN_NOT_FOUND',404);
  if(upload&&Date.parse(r.ends_at)<=now())throw fail('ADMIN_PARTNER_CAMPAIGN_ENDED',409);return r;
 }
 async function archiveState(db,campaignId){
  const p=await campaign(db,campaignId);
  const {rows:[r]}=await db.query("SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'sha256',sha256,'bytes',octet_length(content),'isSelected',is_selected) ORDER BY id),'[]'::jsonb) AS manifest FROM sb78.campaign_video_assets WHERE campaign_id=$1",[campaignId]);
  const manifest=r.manifest,eligible=p.published===true&&p.card?.retentionHold!==true&&Date.parse(p.ends_at)<=now()&&manifest.length>0;
  const {rows:[c]}=await db.query('SELECT id,archive_reference,confirmed_by,confirmed_at FROM sb78.campaign_video_archive_confirmations WHERE campaign_id=$1 AND ends_at=$2 AND manifest=$3::jsonb',[campaignId,p.ends_at,JSON.stringify(manifest)]);
  return {campaignId,endsAt:new Date(p.ends_at).toISOString(),eligible,manifest,confirmation:c?{id:c.id,reference:c.archive_reference,confirmedBy:c.confirmed_by,confirmedAt:new Date(c.confirmed_at).toISOString()}:null};
 }
 const signature=manifest=>JSON.stringify(manifest.map(x=>[x?.id,x?.sha256,x?.bytes,x?.isSelected]));
 const projection='id,campaign_id,octet_length(content) AS bytes,created_at,is_selected';
 const view=r=>({id:r.id,campaignId:r.campaign_id,bytes:Number(r.bytes),createdAt:new Date(r.created_at).toISOString(),mimeType:'video/mp4',isSelected:r.is_selected===true});
 let busy=false;
 return Object.freeze({
  async upload(token,campaignId,bytes,mime){
   const email=await admin(token);await campaign(pool,campaignId,true);
   if(mime!=='video/mp4'||!mp4(bytes))throw fail('ADMIN_INVALID_INPUT');
   if(bytes.length>CAMPAIGN_VIDEO_LIMITS.inputBytes)throw fail('ADMIN_STAGE_PAYLOAD_TOO_LARGE',413);
   if(busy)throw fail('ADMIN_STAGE_RATE_LIMITED',429);busy=true;
   let db,locked=false,destroy=false;
   try{
    db=await pool.connect();const {rows:[l]}=await db.query("SELECT pg_try_advisory_lock(hashtext('sb78-feed-video-worker')) AS locked");locked=l.locked;
    if(!locked)throw fail('ADMIN_STAGE_RATE_LIMITED',429);
    let output;try{output=await normalize(bytes);}catch(e){if(e.code==='MEDIA_TOO_LARGE'||e.code==='MEDIA_VIDEO_DURATION')throw fail('ADMIN_STAGE_PAYLOAD_TOO_LARGE',413);throw fail('ADMIN_INVALID_INPUT');}
    if(!mp4(output)||output.length>CAMPAIGN_VIDEO_LIMITS.outputBytes)throw fail('ADMIN_INVALID_INPUT');
    const sha=hash(output),id=hash(JSON.stringify([campaignId,sha]));
    await db.query('BEGIN');await admin(token);await campaign(db,campaignId,true);
    const {rows:[prior]}=await db.query('SELECT '+projection+' FROM sb78.campaign_video_assets WHERE campaign_id=$1 AND id=$2',[campaignId,id]);
    if(prior){await db.query('COMMIT');return view(prior);}
    const {rows:[q]}=await db.query('SELECT count(*) FILTER(WHERE campaign_id=$1)::int AS count,COALESCE(sum(octet_length(content)),0)::bigint AS total FROM sb78.campaign_video_assets',[campaignId]);
    if(q.count>=CAMPAIGN_VIDEO_LIMITS.perCampaign||Number(q.total)+output.length>CAMPAIGN_VIDEO_LIMITS.totalBytes)throw fail('ADMIN_CAMPAIGN_MEDIA_QUOTA',409);
    const {rows:[r]}=await db.query('INSERT INTO sb78.campaign_video_assets(id,campaign_id,sha256,content,created_at) VALUES($1,$2,$3,$4,$5) RETURNING '+projection,[id,campaignId,sha,output,new Date(now())]);
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb)',[randomUUID(),email,'partner.campaign_video.upload','campaign_video',id,JSON.stringify({campaignId,bytes:output.length})]);
    await db.query('COMMIT');return view(r);
   }catch(e){if(db)await db.query('ROLLBACK').catch(()=>{});throw e;}
   finally{try{if(locked)await db.query("SELECT pg_advisory_unlock(hashtext('sb78-feed-video-worker'))");}catch{destroy=true;}finally{db?.release(destroy);busy=false;}}
  },
  async list(token,campaignId){
   await admin(token);await campaign(pool,campaignId);
   const {rows}=await pool.query('SELECT '+projection+' FROM sb78.campaign_video_assets WHERE campaign_id=$1 ORDER BY created_at DESC,id LIMIT 2',[campaignId]);return {items:rows.map(view)};
  },
  async select(token,campaignId,id){
   const email=await admin(token);if(!assetOk(id))throw fail('ADMIN_INVALID_INPUT');
   const db=await pool.connect();try{
    await db.query('BEGIN');await admin(token);await campaign(db,campaignId,true);
    const {rows:[l]}=await db.query("SELECT pg_try_advisory_xact_lock(hashtext('sb78-feed-video-worker')) AS locked");
    if(!l.locked)throw fail('ADMIN_STAGE_RATE_LIMITED',429);
    const {rows:[r]}=await db.query('SELECT '+projection+' FROM sb78.campaign_video_assets WHERE campaign_id=$1 AND id=$2',[campaignId,id]);
    if(!r)throw fail('ADMIN_CAMPAIGN_MEDIA_NOT_FOUND',404);
    if(!r.is_selected){
     await db.query('UPDATE sb78.campaign_video_assets SET is_selected=false WHERE campaign_id=$1 AND is_selected',[campaignId]);
     await db.query('UPDATE sb78.campaign_video_assets SET is_selected=true WHERE campaign_id=$1 AND id=$2',[campaignId,id]);
     await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb)',[randomUUID(),email,'partner.campaign_video.select','campaign_video',id,JSON.stringify({campaignId})]);
    }
    await db.query('COMMIT');return {...view(r),isSelected:true};
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  },
  async archiveStatus(token,campaignId){await admin(token);return archiveState(pool,campaignId);},
  async confirmArchive(token,input={}){
   const email=await admin(token),{campaignId,endsAt,manifest,reference,confirmed}=input??{};
   if(!idOk(campaignId)||typeof endsAt!=='string'||!Number.isFinite(Date.parse(endsAt))||!Array.isArray(manifest)||manifest.length<1||manifest.length>2||typeof reference!=='string'||reference.trim().length<5||reference.trim().length>300||confirmed!==true)throw fail('ADMIN_INVALID_INPUT');
   const db=await pool.connect();try{
    await db.query('BEGIN');await admin(token);
    const {rows:[l]}=await db.query("SELECT pg_try_advisory_xact_lock(hashtext('sb78-feed-video-worker')) AS locked");
    if(!l.locked)throw fail('ADMIN_STAGE_RATE_LIMITED',429);
    const state=await archiveState(db,campaignId);
    if(!state.eligible||state.endsAt!==endsAt||signature(state.manifest)!==signature(manifest))throw fail('ADMIN_CAMPAIGN_ARCHIVE_STALE',409);
    if(state.confirmation){await db.query('COMMIT');return state;}
    const id=randomUUID(),at=new Date(now()),ref=reference.trim();
    await db.query('INSERT INTO sb78.campaign_video_archive_confirmations(id,campaign_id,ends_at,manifest,archive_reference,confirmed_by,confirmed_at) VALUES($1,$2,$3,$4::jsonb,$5,$6,$7)',[id,campaignId,endsAt,JSON.stringify(state.manifest),ref,email,at]);
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb)',[randomUUID(),email,'partner.campaign_video_archive.confirm','campaign_video_archive',id,JSON.stringify({campaignId,endsAt,count:manifest.length})]);
    await db.query('COMMIT');return {...state,confirmation:{id,reference:ref,confirmedBy:email,confirmedAt:at.toISOString()}};
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  },
  async summary(token){
   await admin(token);const {rows:[r]}=await pool.query('SELECT count(*)::int AS count,COALESCE(sum(octet_length(content)),0)::bigint AS bytes FROM sb78.campaign_video_assets');return {count:r.count,bytes:Number(r.bytes),quotaBytes:CAMPAIGN_VIDEO_LIMITS.totalBytes};
  },
  async preview(token,campaignId,id){
   await admin(token);await campaign(pool,campaignId);if(!assetOk(id))throw fail('ADMIN_INVALID_INPUT');
   const {rows:[r]}=await pool.query('SELECT content,sha256 FROM sb78.campaign_video_assets WHERE campaign_id=$1 AND id=$2',[campaignId,id]);
   if(!r||!mp4(r.content)||r.content.length>CAMPAIGN_VIDEO_LIMITS.outputBytes||hash(r.content)!==r.sha256)throw fail('ADMIN_CAMPAIGN_MEDIA_NOT_FOUND',404);
   await admin(token);return r.content;
  }
 });
}
