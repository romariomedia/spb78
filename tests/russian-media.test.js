import test from 'node:test';
import assert from 'node:assert/strict';
import {createRussianMediaService,createRussianStorageClient,RUSSIAN_MEDIA_LIMITS} from '../server/russian-media.js';
import {createRussianStageApp} from '../server/russian-stage-app.js';

const uid='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.from('fixture-png-data')]);
function fixtures(){
 const objects=new Map(),assets=new Map(),calls=[];
 const pool={async query(sql,args=[]){
  calls.push({sql,args});
  if(sql.includes('FROM sb78.users'))return {rows:args[0]==='disabled'?[]:[{id:args[0]}]};
  if(sql.startsWith('INSERT INTO sb78.media_assets')){
   assets.set(args[0],{owner:args[1],key:args[2],kind:args[3],mime_type:args[4],bytes:args[5],hash:args[6],metadata:JSON.parse(args[7])});
   return {rows:[],rowCount:1};
  }
  if(sql.includes('FROM sb78.media_assets')){
   const row=assets.get(args[0]);
   return {rows:row?.owner===args[1]?[{provider_key:row.key,mime_type:row.mime_type,bytes:row.bytes,sha256:row.hash}]:[]};
  }
  throw Error('Unexpected SQL '+sql);
 }};
 const storage={
  async put(key,bytes,mime){assert.ok(key.startsWith('private/'+uid+'/'));objects.set(key,{bytes:Buffer.from(bytes),mime});},
  async get(key){return objects.get(key)?.bytes??Buffer.alloc(0);},
  async remove(key){objects.delete(key);}
 };
 return {objects,assets,calls,pool,storage,media:createRussianMediaService({pool,storage})};
}
test('private Russian media only accepts declared image/video types with matching magic',async()=>{
 const {media,calls}=fixtures();
 for(const [bytes,mime] of [
  [Buffer.from('not a jpeg'),'image/jpeg'],
  [png,'image/svg+xml'],
  [Buffer.from('video'),'video/mp4'],
  [Buffer.alloc(0),'image/png']
 ])await assert.rejects(media.upload(uid,bytes,mime),error=>error.code.startsWith('MEDIA_'));
 assert.equal(calls.length,0);
 assert.equal(RUSSIAN_MEDIA_LIMITS.image,10*1024*1024);
 assert.equal(RUSSIAN_MEDIA_LIMITS.video,25*1024*1024);
});
test('upload persists private ownership and hash; only owner can read raw bytes',async()=>{
 const {media,assets,objects}=fixtures();
 const saved=await media.upload(uid,png,'image/png');
 assert.equal(saved.mediaType,'image');assert.equal(saved.mimeType,'image/png');assert.equal(saved.bytes,png.length);
 assert.ok(saved.id);assert.equal(saved.publicUrl,undefined);
 const row=assets.get(saved.id);
 assert.equal(row.metadata.visibility,'private');
 assert.equal(row.metadata.stage,true);
 assert.match(row.hash,/^[a-f0-9]{64}$/);
 assert.equal(objects.size,1);
 const result=await media.read(uid,saved.id);
 assert.deepEqual(result.bytes,png);
 await assert.rejects(media.read(other,saved.id),{code:'MEDIA_NOT_FOUND'});
 await assert.rejects(media.read(uid,'../escape'),{code:'MEDIA_INVALID_ID'});
 await assert.rejects(media.upload('disabled',png,'image/png'),{code:'MEDIA_ACCOUNT_UNAVAILABLE'});
 assert.equal(objects.size,1);
});
test('failed database insert cleans up remote uploaded object when possible',async()=>{
 const storageObjects=new Set();
 const pool={query:async sql=>{
  if(sql.includes('FROM sb78.users'))return {rows:[{id:uid}]};
  throw Object.assign(Error('DB fail'),{code:'23505'});
 }};
 const storage={
  async put(key){storageObjects.add(key);},
  async get(){return png;},
  async remove(key){storageObjects.delete(key);}
 };
 const media=createRussianMediaService({pool,storage});
 await assert.rejects(media.upload(uid,png,'image/png'),{code:'MEDIA_UPLOAD_FAILED'});
 assert.equal(storageObjects.size,0);
});
test('private Storage adapter rejects remote origins, anon keys and public bucket',async()=>{
 const jwt=(role)=>['header',Buffer.from(JSON.stringify({role})).toString('base64url'),'signature'].join('.');
 const base={SB_SUPABASE_LOCAL_URL:'http://127.0.0.1:8000',SB_RUSSIAN_PRIVATE_MEDIA_BUCKET:'sb78-private-media'};
 assert.throws(()=>createRussianStorageClient({env:{...base,SB_SUPABASE_SERVICE_ROLE_KEY:jwt('anon')}}),{code:'MEDIA_STORAGE_CONFIG_INVALID'});
 assert.throws(()=>createRussianStorageClient({env:{...base,SB_SUPABASE_LOCAL_URL:'https://remote.test:8000',SB_SUPABASE_SERVICE_ROLE_KEY:'sb_secret_'+'x'.repeat(48)}}),{code:'MEDIA_STORAGE_CONFIG_INVALID'});
 const requests=[];
 const client=createRussianStorageClient({
  env:{...base,SB_SUPABASE_SERVICE_ROLE_KEY:'sb_secret_'+'x'.repeat(48)},
  fetchImpl:async(url,options)=>{
   requests.push({url,options});
   if(url.includes('/bucket/'))return Response.json({name:'sb78-private-media',public:true});
   return new Response(png,{status:200,headers:{'content-length':String(png.length)}});
  }
 });
 await assert.rejects(client.verifyPrivateBucket(),{code:'MEDIA_STORAGE_BUCKET_NOT_PRIVATE'});
 assert.equal(requests.length,1);
 assert.ok(requests[0].url.startsWith('http://127.0.0.1:8000/'));
});
test('stage media routes are opt-in, operator-only, use verified subject and return no public URL',async t=>{
 const key='b'.repeat(64),assets=new Map();
 const pool={query:async(sql)=>({rows:sql.includes('user_identities')?[{id:uid,status:'active'}]:[]})};
 const media={
  async upload(user,bytes,mime){assert.equal(user,uid);assert.equal(mime,'image/png');assert.deepEqual(bytes,png);
   assets.set('22222222-2222-4222-8222-222222222222',Buffer.from(bytes));
   return {id:'22222222-2222-4222-8222-222222222222',mediaType:'image',mimeType:mime,bytes:bytes.length};
  },
  async read(user,id){assert.equal(user,uid);assert.equal(id,'22222222-2222-4222-8222-222222222222');
   return {mimeType:'image/png',bytes:assets.get(id)};
  }
 };
 const auth={verifyUserToken:async token=>{
  if(token!=='fixture')throw Object.assign(Error('denied'),{code:'LOCAL_AUTH_DENIED',status:401});
  return {provider:'supabase',providerUserId:uid,email:'test@example.test'};
 }};
 const run=async(m)=>{
  const app=createRussianStageApp({pool,auth,registration:{},media:m,stageKey:key,allowedEmail:'test@example.test'});
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  return 'http://127.0.0.1:'+server.address().port;
 };
 const noMedia=await run(undefined);
 const authHeaders={'x-sb78-stage-key':key,Authorization:'Bearer fixture'};
 assert.equal((await fetch(noMedia+'/media/upload',{method:'POST',headers:{...authHeaders,'content-type':'image/png'},body:png})).status,404);
 const base=await run(media);
 assert.equal((await fetch(base+'/media/upload',{method:'POST',headers:{Authorization:'Bearer fixture','content-type':'image/png'},body:png})).status,404);
 assert.equal((await fetch(base+'/media/upload',{method:'POST',headers:{'x-sb78-stage-key':key,'content-type':'image/png'},body:png})).status,401);
 const response=await fetch(base+'/media/upload',{method:'POST',headers:{...authHeaders,'content-type':'image/png'},body:png});
 assert.equal(response.status,201);
 const saved=await response.json();
 assert.equal(saved.id,'22222222-2222-4222-8222-222222222222');
 assert.equal(saved.url,undefined);
 const read=await fetch(base+'/media/'+saved.id,{headers:authHeaders});
 assert.equal(read.status,200);assert.equal(read.headers.get('content-type'),'image/png');
 assert.deepEqual(Buffer.from(await read.arrayBuffer()),png);
});
