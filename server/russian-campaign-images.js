import {createHash,randomUUID} from 'node:crypto';
import {PARTNER_MEDIA_GRACE_DAYS} from './russian-partner-media-inventory.js';
import {normalizeCatalogImage} from './russian-catalog-photos.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,180}$/.test(v);
const assetOk=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export const CAMPAIGN_IMAGE_LIMITS=Object.freeze({perCampaign:8,totalBytes:32*1024*1024,inputBytes:10*1024*1024,outputBytes:512*1024});
export function createRussianCampaignImages({pool,requireAdmin,now=Date.now,normalize=normalizeCatalogImage}={}){
 async function auth(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 async function campaign(db,id,upload=false){
  if(!idOk(id))throw fail('ADMIN_INVALID_INPUT');
  const {rows:[r]}=await db.query('SELECT id,ends_at FROM sb78.feed_partner_offers WHERE id=$1',[id]);
  if(!r)throw fail('ADMIN_PARTNER_CAMPAIGN_NOT_FOUND',404);
  if(upload&&Date.parse(r.ends_at)<=now())throw fail('ADMIN_PARTNER_CAMPAIGN_ENDED',409);
 }
 const view=r=>({id:r.id,campaignId:r.campaign_id,width:r.width,height:r.height,bytes:Number(r.bytes),createdAt:new Date(r.created_at).toISOString(),isCover:r.is_cover===true});
 const projection='id,campaign_id,width,height,octet_length(content) AS bytes,created_at,is_cover';
 return Object.freeze({
  async upload(token,campaignId,bytes,mime){
   const email=await auth(token);await campaign(pool,campaignId,true);
   const img=await normalize(bytes,mime);
   const id=createHash('sha256').update(JSON.stringify([campaignId,img.id])).digest('hex');
   const db=await pool.connect();try{
    await db.query('BEGIN');await auth(token);await campaign(db,campaignId,true);
    const {rows:[lock]}=await db.query("SELECT pg_try_advisory_xact_lock(hashtext('sb78-campaign-image-upload')) AS locked");
    if(!lock.locked)throw fail('ADMIN_STAGE_RATE_LIMITED',429);
    const {rows:[prior]}=await db.query('SELECT '+projection+' FROM sb78.campaign_image_assets WHERE id=$1 AND campaign_id=$2',[id,campaignId]);
    if(prior){await db.query('COMMIT');return view(prior);}
    const {rows:[q]}=await db.query('SELECT count(*) FILTER(WHERE campaign_id=$1)::int AS count,COALESCE(sum(octet_length(content)),0)::bigint AS total FROM sb78.campaign_image_assets',[campaignId]);
    if(q.count>=CAMPAIGN_IMAGE_LIMITS.perCampaign||Number(q.total)+img.bytes.length>CAMPAIGN_IMAGE_LIMITS.totalBytes)throw fail('ADMIN_CAMPAIGN_MEDIA_QUOTA',409);
    const {rows:[r]}=await db.query('INSERT INTO sb78.campaign_image_assets(id,campaign_id,sha256,content,width,height,created_at) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING '+projection,[id,campaignId,img.id,img.bytes,img.width,img.height,new Date(now())]);
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb)',[randomUUID(),email,'partner.campaign_image.upload','campaign_image',id,JSON.stringify({campaignId,bytes:Number(r.bytes)})]);
    await db.query('COMMIT');return view(r);
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  },
  async list(token,campaignId){
   await auth(token);await campaign(pool,campaignId);
   const {rows}=await pool.query('SELECT '+projection+' FROM sb78.campaign_image_assets WHERE campaign_id=$1 ORDER BY created_at DESC,id LIMIT 8',[campaignId]);
   return {items:rows.map(view)};
  },
  async selectCover(token,campaignId,id){
   const email=await auth(token);if(!assetOk(id))throw fail('ADMIN_INVALID_INPUT');
   const db=await pool.connect();try{
    await db.query('BEGIN');await auth(token);await campaign(db,campaignId,true);
    await db.query("SELECT pg_advisory_xact_lock(hashtext('sb78-campaign-image-upload'))");
    const {rows:[selected]}=await db.query('SELECT '+projection+' FROM sb78.campaign_image_assets WHERE campaign_id=$1 AND id=$2',[campaignId,id]);
    if(!selected)throw fail('ADMIN_CAMPAIGN_MEDIA_NOT_FOUND',404);
    if(!selected.is_cover){
     await db.query('UPDATE sb78.campaign_image_assets SET is_cover=false WHERE campaign_id=$1 AND is_cover',[campaignId]);
     await db.query('UPDATE sb78.campaign_image_assets SET is_cover=true WHERE campaign_id=$1 AND id=$2',[campaignId,id]);
     await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb)',[randomUUID(),email,'partner.campaign_image.cover','campaign_image',id,JSON.stringify({campaignId})]);
    }
    await db.query('COMMIT');return {...view(selected),isCover:true};
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  },
  async summary(token){
   await auth(token);
   const at=now(),grace=new Date(at-PARTNER_MEDIA_GRACE_DAYS*86400000);
   // One snapshot, count actual stored content, no lifecycle mutation.
   const {rows}=await pool.query(`WITH classified AS (
    SELECT octet_length(a.content)::bigint AS bytes,
     CASE WHEN p.card->'retentionHold'='true'::jsonb OR NOT p.published THEN 'protected'
          WHEN p.ends_at>$1 THEN 'protected'
          WHEN p.ends_at>$2 THEN 'grace'
          WHEN p.card->'mediaArchiveConfirmed' IS DISTINCT FROM 'true'::jsonb THEN 'awaiting_archive'
          ELSE 'review_candidate' END AS state
    FROM sb78.campaign_image_assets a JOIN sb78.feed_partner_offers p ON p.id=a.campaign_id
   ) SELECT state,count(*)::int AS count,COALESCE(sum(bytes),0)::bigint AS bytes FROM classified GROUP BY state`,[new Date(at),grace]);
   const states=Object.fromEntries(['protected','grace','awaiting_archive','review_candidate'].map(state=>[state,{count:0,bytes:0}]));
   for(const r of rows)states[r.state]={count:r.count,bytes:Number(r.bytes)};
   const totals=Object.values(states).reduce((a,r)=>({count:a.count+r.count,bytes:a.bytes+r.bytes}),{count:0,bytes:0});
   return {...totals,quotaBytes:CAMPAIGN_IMAGE_LIMITS.totalBytes,graceDays:PARTNER_MEDIA_GRACE_DAYS,asOf:new Date(at).toISOString(),states,automaticDeletion:false};
  },
  async preview(token,campaignId,id){
   await auth(token);await campaign(pool,campaignId);
   if(!assetOk(id))throw fail('ADMIN_INVALID_INPUT');
   const {rows:[r]}=await pool.query('SELECT content,sha256 FROM sb78.campaign_image_assets WHERE id=$1 AND campaign_id=$2',[id,campaignId]);
   if(!r||createHash('sha256').update(r.content).digest('hex')!==r.sha256)throw fail('ADMIN_CAMPAIGN_MEDIA_NOT_FOUND',404);
   await auth(token);return r.content;
  }
 });
}
