import sharp from 'sharp';
import {randomUUID} from 'node:crypto';
const fail=(code,status)=>Object.assign(Error(code),{code,status});
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
export const EVIDENCE_MAX_BYTES=10*1024*1024;
const formats={'image/jpeg':'jpeg','image/png':'png','image/webp':'webp'};
/** Evidence is normalized to a static JPEG, stripped of metadata and kept in
 * the private bucket. Never accept a URL or arbitrary storage key as evidence. */
export function createRussianSportEvidence({pool,media,requireAdmin}={}){
 if(!pool||!media)throw fail('MEDIA_NOT_CONFIGURED',503);
 return Object.freeze({
  async upload(uid,bytes,mime){
   if(!Object.hasOwn(formats,mime))throw fail('MEDIA_UNSUPPORTED_TYPE',415);
   if(!Buffer.isBuffer(bytes)||!bytes.length)throw fail('MEDIA_INVALID_FILE',400);
   if(bytes.length>EVIDENCE_MAX_BYTES)throw fail('MEDIA_TOO_LARGE',413);
   const {rows}=await pool.query("SELECT id FROM sb78.users WHERE id=$1 AND status='active' AND raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb",[uid]);
   if(rows.length!==1)throw fail('MEDIA_ACCOUNT_UNAVAILABLE',403);
   let normalized;
   try{
    const img=sharp(bytes,{limitInputPixels:24000000,failOn:'error'});
    const info=await img.metadata();
    if(info.format!==formats[mime]||(info.pages||1)!==1)throw Error('Invalid image');
    normalized=await img.rotate().resize({width:2400,height:2400,fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).jpeg({quality:90}).toBuffer();
   }catch{throw fail('MEDIA_INVALID_FILE',400);}
   return media.upload(uid,normalized,'image/jpeg',{purpose:'sport-verification'});
  },
  async readForAdmin(token,input={}){
   if(typeof requireAdmin!=='function')throw fail('ADMIN_CONFIG_REQUIRED',503);
   const session=await requireAdmin(token);
   if(session?.authorized!==true||typeof session.email!=='string'||!session.email)throw fail('ADMIN_ACCESS_DENIED',401);
   const {userId,requestId,requestVersion,evidenceId}=input||{};
   if(typeof userId!=='string'||!userId||userId.length>128||typeof requestId!=='string'||!/^[a-f0-9]{64}$/.test(requestId)||!uuid(requestVersion)||!uuid(evidenceId))throw fail('ADMIN_INVALID_INPUT',400);
   const db=await pool.connect();
   try{
    await db.query('BEGIN');
    const {rows:[row]}=await db.query("SELECT raw_profile->'sportVerificationRequests'->$2 AS request FROM sb78.users WHERE id=$1 FOR SHARE",[userId,requestId]);
    const req=row?.request;
    if(!req||req.id!==requestId||!Array.isArray(req.evidenceIds)||!req.evidenceIds.includes(evidenceId))throw fail('ADMIN_EVIDENCE_NOT_FOUND',404);
    if(req.requestVersion!==requestVersion)throw fail('ADMIN_VERIFICATION_STALE',409);
    const asset=await db.query("SELECT id FROM sb78.media_assets WHERE id=$1 AND owner_user_id=$2 AND provider='supabase_storage' AND public_url='' AND media_type='image' AND metadata->>'visibility'='private' AND metadata->>'purpose'='sport-verification' FOR SHARE",[evidenceId,userId]);
    if(asset.rowCount!==1)throw fail('ADMIN_EVIDENCE_NOT_FOUND',404);
    // Reuse the owner-only media integrity checks. No global admin media access.
    const result=await media.read(userId,evidenceId);
    if(result.mimeType!=='image/jpeg')throw fail('ADMIN_EVIDENCE_NOT_FOUND',404);
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,request_id) VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),session.email,'sportId.evidence.read','sportVerificationRequest',requestId,requestVersion]);
    await db.query('COMMIT');
    return result;
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  }
 });
}
