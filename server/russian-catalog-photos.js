import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {russianPlaceVisible,PARTNER_SELF_SERVICE_FROM,PARTNER_SELF_SERVICE_UNTIL,partnerOnboardingDraft} from './russian-place-catalog.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const idOk=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
const path=id=>'/catalog-photos/asset-'+id+'.webp';
const types={'image/jpeg':'jpeg','image/png':'png','image/webp':'webp'};
export const CATALOG_UPLOAD_MAX=10*1024*1024;
const maximum=512*1024,quota=256*1024*1024;
export async function normalizeCatalogImage(bytes,mime){
 if(!Object.hasOwn(types,mime)||!Buffer.isBuffer(bytes)||!bytes.length)throw fail('ADMIN_INVALID_INPUT');
 if(bytes.length>CATALOG_UPLOAD_MAX)throw fail('ADMIN_STAGE_PAYLOAD_TOO_LARGE',413);
 try{
  const image=sharp(bytes,{limitInputPixels:24000000,failOn:'error'}),m=await image.metadata();
  if(m.format!==types[mime]||(m.pages||1)!==1)throw Error('format');
  for(const [size,quality] of [[1600,82],[1440,75],[1200,68],[960,60]]){
   const {data,info}=await sharp(bytes,{limitInputPixels:24000000,failOn:'error'}).rotate().resize({width:size,height:size,fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).webp({quality,effort:4}).toBuffer({resolveWithObject:true});
   if(data.length<=maximum)return {bytes:data,width:info.width,height:info.height,id:createHash('sha256').update(data).digest('hex')};
  }
 }catch{throw fail('ADMIN_INVALID_INPUT');}
 throw fail('ADMIN_STAGE_PAYLOAD_TOO_LARGE',413);
}
export function createRussianCatalogPhotos({pool,requireAdmin,now=Date.now}={}){
 async function admin(token){const s=await requireAdmin?.(token);if(!s?.authorized||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);}
 async function read(id){if(!idOk(id))throw fail('MEDIA_NOT_FOUND',404);const {rows:[r]}=await pool.query('SELECT bytes FROM sb78.catalog_photo_assets WHERE id=$1',[id]);if(!r)throw fail('MEDIA_NOT_FOUND',404);return r.bytes;}
 return Object.freeze({
  async upload(token,bytes,mime,{eventPoster=false}={}){
   await admin(token);const normalized=await normalizeCatalogImage(bytes,mime);
   const db=await pool.connect();try{
    await db.query('BEGIN');await admin(token);
    const {rows:[lock]}=await db.query("SELECT pg_try_advisory_xact_lock(hashtext('catalog-photo-upload')) AS locked");if(!lock.locked)throw fail('ADMIN_STAGE_RATE_LIMITED',429);
    const {id,width,height}=normalized;
    if(!(await db.query('SELECT 1 FROM sb78.catalog_photo_assets WHERE id=$1',[id])).rowCount){
     const {rows:[q]}=await db.query('SELECT COALESCE(sum(octet_length(bytes)),0)::bigint AS n FROM sb78.catalog_photo_assets');
     if(Number(q.n)+normalized.bytes.length>quota)throw fail('ADMIN_CATALOG_PHOTO_QUOTA',409);
     await db.query('INSERT INTO sb78.catalog_photo_assets(id,bytes,width,height) VALUES($1,$2,$3,$4)',[id,normalized.bytes,width,height]);
    }
    if(eventPoster)await db.query('INSERT INTO sb78.event_poster_candidates(asset_id) VALUES($1) ON CONFLICT(asset_id) DO UPDATE SET last_touched_at=clock_timestamp()',[id]);
    else await db.query('UPDATE sb78.event_poster_candidates SET last_touched_at=clock_timestamp() WHERE asset_id=$1',[id]);
    await db.query('COMMIT');return {id,path:path(id),width,height,bytes:normalized.bytes.length};
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  },
  async preview(token,id){await admin(token);if(!idOk(id))throw fail('ADMIN_INVALID_INPUT');try{return await read(id);}catch{throw fail('ADMIN_PLACE_NOT_FOUND',404);}},
  async publicRead(id){
   if(!idOk(id))throw fail('MEDIA_NOT_FOUND',404);
   const url=path(id);
   async function visible(){
    if((await pool.query("SELECT 1 FROM sb78.presentation p JOIN sb78.catalog_photo_assets a ON a.id=p.photo_id WHERE p.photo_id=$1 AND a.partner_owner_user_id IS NULL AND a.partner_subject_type IS NULL AND a.partner_subject_id IS NULL LIMIT 1",[id])).rowCount)return true;
    if((await pool.query("SELECT 1 FROM sb78.city_public_catalog WHERE kind IN ('destination','rink','event') AND published AND NOT archived AND (kind<>'event' OR starts_at+interval '6 hours'>$2) AND (card->>'photo'=$1 OR card->'photos' ? $1) LIMIT 1",[url,new Date(now())])).rowCount)return true;
    const {rows}=await pool.query("SELECT subject_type,subject_id FROM sb78.place_catalog WHERE published AND NOT archived AND (card->'photos' ? $1 OR card->'media' @> $2::jsonb) LIMIT 100",[url,JSON.stringify([{type:'image',url}])]);
    for(const r of rows)if(await russianPlaceVisible(pool,r.subject_type,r.subject_id,now()))return true;
    return false;
   }
   if(!await visible())throw fail('MEDIA_NOT_FOUND',404);
   const bytes=await read(id);if(!await visible())throw fail('MEDIA_NOT_FOUND',404);return bytes;
  }
 });
}

/** Owner-scoped uploads into the reviewed catalogue storage, never into ad inventory. */
export function createRussianPartnerPhotos({pool,now=Date.now}={}){
 async function scope(db,uid,type,id,lock=false){
  if(!['venue','massage'].includes(type)||typeof id!=='string'||!/^[A-Za-z0-9_:-]{1,180}$/.test(id))throw fail('SOCIAL_INVALID_INPUT');
  const at=now();
  const {rows:[r]}=await db.query("SELECT b.owner_user_id,b.admin_paused,c.archived,c.published,c.subject_id FROM sb78.business_listing_accounts b JOIN sb78.place_catalog c USING(subject_type,subject_id) JOIN sb78.users u ON u.id=b.owner_user_id WHERE b.subject_type=$1 AND b.subject_id=$2 AND b.owner_user_id=$3 AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb"+(lock?' FOR UPDATE OF b,c':''),[type,id,uid]);
  if(!r||r.admin_paused||r.archived)throw fail('SOCIAL_ACCESS_DENIED',403);
  if((at<PARTNER_SELF_SERVICE_FROM||at>=PARTNER_SELF_SERVICE_UNTIL)&&!partnerOnboardingDraft(r,at))throw fail('SOCIAL_PARTNER_PILOT_CLOSED',403);
 }
 return Object.freeze({
  async list(uid,type,subjectId){
   await scope(pool,uid,type,subjectId);
   const {rows}=await pool.query(`SELECT a.id,a.width,a.height,octet_length(a.bytes)::int AS bytes,a.created_at,d.detached_at,
     COALESCE(c.card->'photos' ? ('/catalog-photos/asset-'||a.id||'.webp'),false)
      OR COALESCE(c.card->'media' @> jsonb_build_array(jsonb_build_object('type','image','url','/catalog-photos/asset-'||a.id||'.webp')),false) AS attached
    FROM sb78.catalog_photo_assets a JOIN sb78.place_catalog c ON c.subject_type=a.partner_subject_type AND c.subject_id=a.partner_subject_id
    LEFT JOIN sb78.partner_media_detachments d ON d.kind='image' AND d.asset_id=a.id
    WHERE a.partner_owner_user_id=$1 AND a.partner_subject_type=$2 AND a.partner_subject_id=$3 ORDER BY a.created_at DESC,a.id DESC LIMIT 25`,[uid,type,subjectId]);
   await scope(pool,uid,type,subjectId);
   if(rows.length>24)throw fail('SOCIAL_NOT_CONFIGURED',503);
   return {limit:24,items:rows.map(r=>({id:r.id,path:path(r.id),width:r.width,height:r.height,bytes:r.bytes,createdAt:new Date(r.created_at).toISOString(),detachedAt:r.detached_at?new Date(r.detached_at).toISOString():null,attached:r.attached===true}))};
  },
  async upload(uid,type,subjectId,bytes,mime){
   await scope(pool,uid,type,subjectId);
   let normalized;try{normalized=await normalizeCatalogImage(bytes,mime);}catch(e){throw fail(e.status===413?'MEDIA_TOO_LARGE':'MEDIA_INVALID_FILE',e.status===413?413:400);}
   const id=createHash('sha256').update(JSON.stringify([uid,type,subjectId,normalized.id])).digest('hex');
   const db=await pool.connect();try{
    await db.query('BEGIN');await scope(db,uid,type,subjectId,true);
    const {rows:[lock]}=await db.query("SELECT pg_try_advisory_xact_lock(hashtext('catalog-photo-upload')) AS locked");if(!lock.locked)throw fail('MEDIA_UPLOAD_BUSY',429);
    if(!(await db.query('SELECT 1 FROM sb78.catalog_photo_assets WHERE id=$1 AND partner_owner_user_id=$2 AND partner_subject_type=$3 AND partner_subject_id=$4',[id,uid,type,subjectId])).rowCount){
     const {rows:[q]}=await db.query('SELECT count(*) FILTER(WHERE partner_owner_user_id=$1 AND partner_subject_type=$2 AND partner_subject_id=$3)::int AS count,COALESCE(sum(octet_length(bytes)),0)::bigint AS total FROM sb78.catalog_photo_assets',[uid,type,subjectId]);
     if(q.count>=24||Number(q.total)+normalized.bytes.length>quota)throw fail('MEDIA_QUOTA_EXCEEDED',429);
     await db.query('INSERT INTO sb78.catalog_photo_assets(id,bytes,width,height,partner_owner_user_id,partner_subject_type,partner_subject_id) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,normalized.bytes,normalized.width,normalized.height,uid,type,subjectId]);
    }
    await db.query('COMMIT');return {id,path:path(id),width:normalized.width,height:normalized.height,bytes:normalized.bytes.length};
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  },
  async preview(uid,type,subjectId,id){
   await scope(pool,uid,type,subjectId);
   if(!idOk(id))throw fail('MEDIA_NOT_FOUND',404);
   const {rows:[r]}=await pool.query('SELECT bytes FROM sb78.catalog_photo_assets WHERE id=$1 AND partner_owner_user_id=$2 AND partner_subject_type=$3 AND partner_subject_id=$4',[id,uid,type,subjectId]);
   if(!r)throw fail('MEDIA_NOT_FOUND',404);await scope(pool,uid,type,subjectId);return r.bytes;
  }
 });
}
