import {createHash,randomUUID} from 'node:crypto';

const MIB=1024*1024;
export const RUSSIAN_MEDIA_LIMITS=Object.freeze({image:10*MIB,video:25*MIB});
const failure=(code,status=400)=>Object.assign(new Error(code),{code,status});
const signatures=Object.freeze({
 'image/jpeg':{kind:'image',extension:'jpg',valid:b=>b.length>=4&&b[0]===0xff&&b[1]===0xd8&&b[2]===0xff},
 'image/png':{kind:'image',extension:'png',valid:b=>b.length>=8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))},
 'image/webp':{kind:'image',extension:'webp',valid:b=>b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'},
 'video/mp4':{kind:'video',extension:'mp4',valid:b=>b.length>=16&&b.toString('ascii',4,8)==='ftyp'}
});
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const objectKey=/^private\/[a-zA-Z0-9_-]{1,128}\/[a-f0-9-]{36}\.(jpg|png|webp|mp4)$/;
const bucketPattern=/^sb78-[a-z0-9-]{4,60}$/;
const pathEncoded=key=>key.split('/').map(encodeURIComponent).join('/');

function inspect(bytes,contentType){
 const mime=typeof contentType==='string'?contentType.split(';',1)[0].trim().toLowerCase():'';
 const type=Object.hasOwn(signatures,mime)?signatures[mime]:null;
 if(!type)throw failure('MEDIA_UNSUPPORTED_TYPE',415);
 if(!Buffer.isBuffer(bytes)||bytes.length===0||!type.valid(bytes))throw failure('MEDIA_INVALID_FILE',400);
 if(bytes.length>RUSSIAN_MEDIA_LIMITS[type.kind])throw failure('MEDIA_TOO_LARGE',413);
 return {...type,mime,bytes:bytes.length};
}
function credentials(env){
 let url;
 try{url=new URL(env.SB_SUPABASE_LOCAL_URL);}catch{throw failure('MEDIA_STORAGE_CONFIG_INVALID',503);}
 if(url.protocol!=='http:'||!['127.0.0.1','[::1]'].includes(url.hostname)||
    !url.port||url.pathname!=='/'||url.search||url.hash||url.username||url.password)
   throw failure('MEDIA_STORAGE_CONFIG_INVALID',503);
 const bucket=String(env.SB_RUSSIAN_PRIVATE_MEDIA_BUCKET||'');
 const secret=String(env.SB_SUPABASE_SERVICE_ROLE_KEY||'');
 if(!bucketPattern.test(bucket)||secret.length<32||/\s/.test(secret))
   throw failure('MEDIA_STORAGE_CONFIG_INVALID',503);
 if(secret.startsWith('sb_secret_'))return {origin:url.origin,bucket,secret};
 try{
  const parts=secret.split('.');
  if(parts.length!==3)throw Error();
  const claims=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));
  if(claims.role!=='service_role')throw Error();
 }catch{throw failure('MEDIA_STORAGE_CONFIG_INVALID',503);}
 return {origin:url.origin,bucket,secret};
}

/** Server-only, loopback-only private Supabase Storage API. The service key must
 * never reach a browser, APK, public route or repository. A dedicated bucket
 * must already exist and have public=false; this adapter never creates one.
 */
export function createRussianStorageClient({env=process.env,fetchImpl=fetch}={}){
 const {origin,bucket,secret}=credentials(env);
 const base=origin+'/storage/v1/';
 const headers={apikey:secret,Authorization:'Bearer '+secret};
 async function request(url,options={}){
  let response;
  try{response=await fetchImpl(url,{...options,headers:{...headers,...(options.headers||{})},
   redirect:'error',signal:AbortSignal.timeout(20000)});}
  catch{throw failure('MEDIA_STORAGE_UNAVAILABLE',503);}
  if(!response.ok)throw failure('MEDIA_STORAGE_UNAVAILABLE',503);
  return response;
 }
 function assetUrl(key,authenticated=false){
  if(typeof key!=='string'||!objectKey.test(key))throw failure('MEDIA_INVALID_KEY');
  return base+'object/'+(authenticated?'authenticated/':'')+encodeURIComponent(bucket)+'/'+pathEncoded(key);
 }
 return Object.freeze({
  async verifyPrivateBucket(){
   const response=await request(base+'bucket/'+encodeURIComponent(bucket));
   let info;try{info=await response.json();}catch{throw failure('MEDIA_STORAGE_CONFIG_INVALID',503);}
   if(info?.name!==bucket||info.public!==false)throw failure('MEDIA_STORAGE_BUCKET_NOT_PRIVATE',503);
   return true;
  },
  async put(key,bytes,mime){
   if(!Buffer.isBuffer(bytes))throw failure('MEDIA_INVALID_FILE');
   await request(assetUrl(key),{method:'POST',headers:{'Content-Type':mime,'x-upsert':'false'},body:bytes});
  },
  async get(key,maxBytes=RUSSIAN_MEDIA_LIMITS.video){
   const response=await request(assetUrl(key,true));
   const announced=Number(response.headers.get('content-length'));
   if(Number.isFinite(announced)&&announced>maxBytes)throw failure('MEDIA_TOO_LARGE',413);
   let size=0;const chunks=[];
   if(!response.body)throw failure('MEDIA_STORAGE_UNAVAILABLE',503);
   for await(const chunk of response.body){
    size+=chunk.byteLength;
    if(size>maxBytes)throw failure('MEDIA_TOO_LARGE',413);
    chunks.push(Buffer.from(chunk));
   }
   return Buffer.concat(chunks,size);
  },
  async remove(key){
   if(typeof key!=='string'||!objectKey.test(key))throw failure('MEDIA_INVALID_KEY');
   // Supabase Storage object removal API accepts an array of object keys.
   await request(base+'object/'+encodeURIComponent(bucket),{
    method:'DELETE',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({prefixes:[key]})
   });
  }
 });
}

/** Stage-only upload/read service. Raw media is accessible ONLY to its owner.
 * Publication, shared visibility, client switching and background processing
 * remain separate launch gates.
 */
export function createRussianMediaService({pool,storage}={}){
 if(!pool||!storage||typeof storage.put!=='function'||typeof storage.get!=='function')
  throw failure('MEDIA_NOT_CONFIGURED',503);
 async function active(uid,db=pool){
  if(typeof uid!=='string'||!/^[-a-zA-Z0-9_]{1,128}$/.test(uid))throw failure('MEDIA_ACCOUNT_UNAVAILABLE',403);
  const {rows}=await db.query("SELECT id FROM sb78.users WHERE id=$1 AND status='active' AND raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb",[uid]);
  if(rows.length!==1)throw failure('MEDIA_ACCOUNT_UNAVAILABLE',403);
 }
 return Object.freeze({
  async upload(uid,bytes,contentType,{purpose='general',db=pool,partnerScope=null}={}){
   if(!['general','sport-verification','avatar','portfolio','feed-image','feed-video','story-image','story-video','partner-video'].includes(purpose))throw failure('MEDIA_INVALID_FILE');
   if(purpose==='partner-video'?(!partnerScope||!['venue','massage'].includes(partnerScope.type)||typeof partnerScope.id!=='string'||!/^[A-Za-z0-9_:-]{1,180}$/.test(partnerScope.id)):partnerScope!==null)throw failure('MEDIA_INVALID_FILE');
   const info=inspect(bytes,contentType);
   await active(uid,db);
   if(['avatar','portfolio','feed-image','story-image'].includes(purpose)&&info.mime!=='image/jpeg')throw failure('MEDIA_UNSUPPORTED_TYPE',415);
   if(['feed-video','story-video','partner-video'].includes(purpose)&&(info.mime!=='video/mp4'||info.bytes>8*MIB))throw failure('MEDIA_INVALID_FILE');
   const id=randomUUID(),key='private/'+uid+'/'+id+'.'+info.extension;
   const hash=createHash('sha256').update(bytes).digest('hex');
   let stored=false;
   try{
    await storage.put(key,bytes,info.mime);stored=true;
    await db.query(
     "INSERT INTO sb78.media_assets(id,owner_user_id,provider,provider_key,public_url,media_type,mime_type,bytes,sha256,metadata) VALUES($1,$2,'supabase_storage',$3,'',$4,$5,$6,$7,$8::jsonb)",
     [id,uid,key,info.kind,info.mime,info.bytes,hash,JSON.stringify({visibility:'private',stage:true,...(purpose!=='general'?{purpose}:{}),...(partnerScope?{partnerSubjectType:partnerScope.type,partnerSubjectId:partnerScope.id}:{})})]
    );
   }catch(error){
    if(stored&&typeof storage.remove==='function')await storage.remove(key).catch(()=>{});
    if(error?.code?.startsWith('MEDIA_'))throw error;
    throw failure('MEDIA_UPLOAD_FAILED',503);
   }
   return {id,mediaType:info.kind,mimeType:info.mime,bytes:info.bytes};
  },
  async read(uid,id){
   if(typeof id!=='string'||!uuid.test(id))throw failure('MEDIA_INVALID_ID');
   await active(uid);
   const {rows}=await pool.query(
    "SELECT provider_key,mime_type,bytes,sha256 FROM sb78.media_assets WHERE id=$1 AND owner_user_id=$2 AND provider='supabase_storage' AND metadata->>'visibility'='private' AND cleanup_state='live'",
    [id,uid]
   );
   if(rows.length!==1)throw failure('MEDIA_NOT_FOUND',404);
   const row=rows[0];
   if(!signatures[row.mime_type]||!objectKey.test(row.provider_key)||!row.provider_key.startsWith('private/'+uid+'/'))
    throw failure('MEDIA_NOT_FOUND',404);
   const maximum=RUSSIAN_MEDIA_LIMITS[signatures[row.mime_type].kind];
   const expected=Number(row.bytes);
   if(!Number.isSafeInteger(expected)||expected<1||expected>maximum)throw failure('MEDIA_NOT_FOUND',404);
   const bytes=await storage.get(row.provider_key,maximum);
   if(!Buffer.isBuffer(bytes)||bytes.length!==expected||!signatures[row.mime_type].valid(bytes)||
      createHash('sha256').update(bytes).digest('hex')!==row.sha256)
    throw failure('MEDIA_STORAGE_INTEGRITY_FAILED',503);
   return {bytes,mimeType:row.mime_type};
  }
 });
}
