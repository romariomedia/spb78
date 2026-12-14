import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/services/russianImages.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {createRussianImageClient}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const id='12345678-1234-1234-1234-123456789012',json=v=>new Response(JSON.stringify(v),{headers:{'content-type':'application/json'}});
function fixture(handler){let session={uid:'a',sessionId:'one',accessToken:'token'};const client=createRussianImageClient({uid:'a',sessionId:'one',session:async()=>session,request:async(path,init)=>{assert.equal(init.headers.Authorization,'Bearer token');assert.equal(init.cache,'no-store');return handler(path,init);}});return {client,change:v=>{session=v;}};}
test('upload only accepts normalized private reference, not public URL',async()=>{
 const f=fixture((path,i)=>{assert.equal(path,'/images/upload/avatar');assert.equal(i.headers['Content-Type'],'image/png');return json({id,purpose:'avatar',mediaType:'image',mimeType:'image/jpeg',bytes:4});});
 assert.equal((await f.client.upload(new Blob(['fixture'],{type:'image/png'}),'avatar')).id,id);
 await assert.rejects(f.client.upload(new Blob(['fixture'],{type:'image/svg+xml'}),'avatar'));
 const g=fixture(()=>json({id,purpose:'avatar',mediaType:'image',mimeType:'image/jpeg',bytes:4,publicUrl:'https://example.test'}));
 await assert.rejects(g.client.upload(new Blob(['fixture'],{type:'image/png'}),'avatar'));
});
test('photo profile uses revision and only matching IDs',async()=>{
 const f=fixture((path,i)=>{assert.equal(path,'/images/profile');const p=JSON.parse(i.body);return json({...p,revision:p.revision+1});});
 assert.equal((await f.client.setProfile({avatarAssetId:id,portfolioAssetIds:[],revision:0})).revision,1);
 await assert.rejects(f.client.setProfile({avatarAssetId:id,portfolioAssetIds:[id,id],revision:0}));
});
test('private image read rejects malformed bytes and late response after logout',async()=>{
 const bad=fixture(()=>new Response('not jpeg',{headers:{'content-type':'image/jpeg'}}));
 await assert.rejects(bad.client.read(id));
 let finish;const pending=new Promise(r=>{finish=r;});const f=fixture(()=>pending);const task=f.client.read(id);await new Promise(r=>setImmediate(r));f.change(null);finish(new Response(new Uint8Array([255,216,255,217]),{headers:{'content-type':'image/jpeg'}}));await assert.rejects(task,/Аккаунт изменился/);
});
