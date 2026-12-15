import {createHash,createCipheriv,randomBytes} from 'node:crypto';
import {RUSSIAN_MEDIA_LIMITS} from './russian-media.js';
const magic=Buffer.from('SB78MEDIA1');
const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4'};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const sha=b=>createHash('sha256').update(b).digest('hex');
function validate(r){
 const ext=extensions[r.mime_type],n=Number(r.bytes);
 if(!uuid.test(r.id)||!ext||!/^[-A-Za-z0-9_]{1,128}$/.test(r.owner_user_id??'')||r.provider_key!=='private/'+r.owner_user_id+'/'+r.id+'.'+ext||r.public_url!==''||r.visibility!=='private'||!Number.isSafeInteger(n)||n<1||n>RUSSIAN_MEDIA_LIMITS[ext==='mp4'?'video':'image']||!/^[a-f0-9]{64}$/.test(r.sha256??''))throw Error('MEDIA_BACKUP_REGISTRY_INVALID');
 return n;
}
export async function exportRussianMedia({pool,storage,write,key}={}){
 if(!pool||typeof storage?.get!=='function'||typeof storage.verifyPrivateBucket!=='function'||typeof write!=='function'||!Buffer.isBuffer(key)||key.length!==32)throw Error('MEDIA_BACKUP_CONFIG_INVALID');
 await storage.verifyPrivateBucket();
 const iv=randomBytes(12),header=Buffer.concat([magic,iv]),cipher=createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(header);await write(header);
 const line=async record=>{const encrypted=cipher.update(JSON.stringify(record)+'\n','utf8');if(encrypted.length)await write(encrypted);};
 async function scan(emit){
  let after=null,count=0,bytes=0;const digest=createHash('sha256');
  for(;;){
   const {rows}=await pool.query("SELECT id::text,owner_user_id,provider_key,public_url,mime_type,bytes,sha256,metadata->>'visibility' AS visibility,cleanup_state FROM sb78.media_assets WHERE provider='supabase_storage' AND cleanup_state<>'deleted' AND ($1::uuid IS NULL OR id>$1::uuid) ORDER BY id LIMIT 100",[after]);
   if(!rows.length)break;
   for(const r of rows){
    if(r.cleanup_state!=='live')throw Error('MEDIA_BACKUP_CLEANUP_IN_PROGRESS');
    const n=validate(r);digest.update(JSON.stringify([r.id,r.owner_user_id,r.provider_key,r.mime_type,n,r.sha256])+'\n');count++;bytes+=n;
    if(emit){const b=await storage.get(r.provider_key,n);if(!Buffer.isBuffer(b)||b.length!==n||sha(b)!==r.sha256)throw Error('MEDIA_BACKUP_INTEGRITY_FAILED');await line({type:'object',id:r.id,key:r.provider_key,mime:r.mime_type,bytes:n,sha256:r.sha256,data:b.toString('base64')});}
   }
   after=rows.at(-1).id;
  }
  return {count,bytes,digest:digest.digest('hex')};
 }
 const before=await scan(false);await line({type:'header',version:1,scope:'registered-live-media'});
 const exported=await scan(true),after=await scan(false);
 if(before.digest!==exported.digest||before.digest!==after.digest||before.count!==after.count)throw Error('MEDIA_BACKUP_REGISTRY_CHANGED');
 await line({type:'footer',...exported});
 const final=cipher.final();if(final.length)await write(final);await write(cipher.getAuthTag());
 return {objects:exported.count,bytes:exported.bytes};
}
