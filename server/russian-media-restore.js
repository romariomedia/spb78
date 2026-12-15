import {createDecipheriv,createHash} from 'node:crypto';
import {RUSSIAN_MEDIA_LIMITS} from './russian-media.js';
const magic=Buffer.from('SB78MEDIA1'),headerSize=22,tagSize=16,chunkSize=256*1024,maxLine=36*1024*1024;
const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4'};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const sha=b=>createHash('sha256').update(b).digest('hex');
function invalid(){return Error('MEDIA_RESTORE_ARCHIVE_INVALID');}
function object(record,previous){
 const {id,key,mime,bytes,sha256,data}=record,ext=extensions[mime];
 if(!uuid.test(id)||id<=previous||!ext||typeof key!=='string'||!Number.isSafeInteger(bytes)||bytes<1||bytes>RUSSIAN_MEDIA_LIMITS[ext==='mp4'?'video':'image']||!/^[a-f0-9]{64}$/.test(sha256)||typeof data!=='string'||data.length!==4*Math.ceil(bytes/3))throw invalid();
 const owner=key.split('/')[1];
 if(!/^[-A-Za-z0-9_]{1,128}$/.test(owner??'')||key!=='private/'+owner+'/'+id+'.'+ext)throw invalid();
 const content=Buffer.from(data,'base64');
 if(content.length!==bytes||content.toString('base64')!==data||sha(content)!==sha256)throw invalid();
 return {id,key,mime,bytes,sha256,owner,content};
}
// onObject is restricted to an uncommitted local staging area. Never publish or upload until this function succeeds.
export async function inspectRussianMediaArchive({size,readAt,key,onObject=async()=>{}}={}){
 if(!Number.isSafeInteger(size)||size<=headerSize+tagSize||typeof readAt!=='function'||!Buffer.isBuffer(key)||key.length!==32)throw invalid();
 async function read(pos,len){const b=await readAt(pos,len);if(!Buffer.isBuffer(b)||b.length!==len)throw invalid();return b;}
 const header=await read(0,headerSize);if(!header.subarray(0,magic.length).equals(magic))throw invalid();
 const decipher=createDecipheriv('aes-256-gcm',key,header.subarray(magic.length));decipher.setAAD(header);decipher.setAuthTag(await read(size-tagSize,tagSize));
 const digest=createHash('sha256');let previous='',count=0,bytes=0,phase='header',parts=[],length=0,footer;
 async function record(line){
  let r;try{r=JSON.parse(line.toString('utf8'));}catch{throw invalid();}
  if(!r||typeof r!=='object'||Array.isArray(r)||phase==='done')throw invalid();
  if(phase==='header'){if(r.type!=='header'||r.version!==1||r.scope!=='registered-live-media')throw invalid();phase='objects';return;}
  if(r.type==='footer'){footer={count,bytes,digest:digest.digest('hex')};if(r.count!==count||r.bytes!==bytes||r.digest!==footer.digest)throw invalid();phase='done';return;}
  if(r.type!=='object')throw invalid();
  const o=object(r,previous);previous=o.id;count++;bytes+=o.bytes;if(!Number.isSafeInteger(bytes))throw invalid();
  digest.update(JSON.stringify([o.id,o.owner,o.key,o.mime,o.bytes,o.sha256])+'\n');
  await onObject(o);
 }
 async function consume(buffer){
  let start=0;
  while(start<buffer.length){
   const end=buffer.indexOf(10,start),stop=end<0?buffer.length:end,part=buffer.subarray(start,stop);
   length+=part.length;if(length>maxLine)throw invalid();parts.push(part);
   if(end<0)break;
   await record(Buffer.concat(parts,length));parts=[];length=0;start=end+1;
  }
 }
 for(let pos=headerSize;pos<size-tagSize;){const n=Math.min(chunkSize,size-tagSize-pos);await consume(decipher.update(await read(pos,n)));pos+=n;}
 let final;try{final=decipher.final();}catch{throw invalid();}
 await consume(final);
 if(length!==0||phase!=='done'||!footer)throw invalid();
 return footer;
}
export async function restoreVerifiedMedia({archive,pool,storage,stage}={}){
 if(!pool||!storage||typeof storage.verifyPrivateBucket!=='function'||typeof storage.put!=='function'||typeof storage.get!=='function'||typeof stage?.put!=='function'||typeof stage?.get!=='function'||typeof stage?.entries!=='function')throw invalid();
 // Stage locally; a bad tag or malformed archive prevents any Storage writes.
 const report=await inspectRussianMediaArchive({...archive,onObject:o=>stage.put(o.id,o.content)});
 await storage.verifyPrivateBucket();
 // Compare the entire restored registry before publishing any object.
 const digest=createHash('sha256');let after=null,count=0,bytes=0;
 async function scan(fn){
  let cursor=null;
  for(;;){
   const {rows}=await pool.query("SELECT id::text,owner_user_id,provider_key,public_url,mime_type,bytes,sha256,metadata->>'visibility' AS visibility,cleanup_state FROM sb78.media_assets WHERE provider='supabase_storage' AND cleanup_state<>'deleted' AND ($1::uuid IS NULL OR id>$1::uuid) ORDER BY id LIMIT 100",[cursor]);
   if(!rows.length)break;
   for(const r of rows){if(r.cleanup_state!=='live'||r.public_url!==''||r.visibility!=='private')throw Error('MEDIA_RESTORE_REGISTRY_MISMATCH');await fn(r);}
   cursor=rows.at(-1).id;
  }
 }
 await scan(async r=>{
  const b=await stage.get(r.id),o=object({id:r.id,key:r.provider_key,mime:r.mime_type,bytes:Number(r.bytes),sha256:r.sha256,data:b.toString('base64')},after??'');after=o.id;
  if(o.owner!==r.owner_user_id)throw Error('MEDIA_RESTORE_REGISTRY_MISMATCH');
  digest.update(JSON.stringify([o.id,o.owner,o.key,o.mime,o.bytes,o.sha256])+'\n');count++;bytes+=o.bytes;
 });
 if(count!==report.count||bytes!==report.bytes||digest.digest('hex')!==report.digest)throw Error('MEDIA_RESTORE_REGISTRY_MISMATCH');
 // Private bucket must be dedicated and empty; storage.put uses x-upsert=false.
 // A transport failure may leave partial uploads in that isolated bucket; never delete existing data or retry blindly.
 let restored=0;
 await scan(async r=>{
  const b=await stage.get(r.id);
  if(b.length!==Number(r.bytes)||sha(b)!==r.sha256)throw Error('MEDIA_RESTORE_REGISTRY_MISMATCH');
  await storage.put(r.provider_key,b,r.mime_type);
  const check=await storage.get(r.provider_key,b.length);
  if(!Buffer.isBuffer(check)||check.length!==b.length||sha(check)!==r.sha256)throw Error('MEDIA_RESTORE_READBACK_FAILED');
  restored++;
 });
 if(restored!==report.count)throw Error('MEDIA_RESTORE_REGISTRY_MISMATCH');
 return {objects:restored,bytes:report.bytes};
}
