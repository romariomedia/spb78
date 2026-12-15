import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {russianPlaceVisible} from './russian-place-catalog.js';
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
  async upload(token,bytes,mime){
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
    await db.query('COMMIT');return {id,path:path(id),width,height,bytes:normalized.bytes.length};
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  },
  async preview(token,id){await admin(token);if(!idOk(id))throw fail('ADMIN_INVALID_INPUT');try{return await read(id);}catch{throw fail('ADMIN_PLACE_NOT_FOUND',404);}},
  async publicRead(id){
   if(!idOk(id))throw fail('MEDIA_NOT_FOUND',404);
   const url=path(id);
   async function visible(){
    if((await pool.query("SELECT 1 FROM sb78.city_public_catalog WHERE kind IN ('destination','rink') AND published AND NOT archived AND (card->>'photo'=$1 OR card->'photos' ? $1) LIMIT 1",[url])).rowCount)return true;
    const {rows}=await pool.query("SELECT subject_type,subject_id FROM sb78.place_catalog WHERE published AND NOT archived AND (card->'photos' ? $1 OR card->'media' @> $2::jsonb) LIMIT 100",[url,JSON.stringify([{type:'image',url}])]);
    for(const r of rows)if(await russianPlaceVisible(pool,r.subject_type,r.subject_id,now()))return true;
    return false;
   }
   if(!await visible())throw fail('MEDIA_NOT_FOUND',404);
   const bytes=await read(id);if(!await visible())throw fail('MEDIA_NOT_FOUND',404);return bytes;
  }
 });
}
