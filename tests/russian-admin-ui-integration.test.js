import {request as httpRequest} from 'node:http';
import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRussianAdminUiGateway} from '../server/russian-admin-ui-gateway.js';
import {createRussianAdminStageApp} from '../server/russian-admin-stage-app.js';
const bundle=await build({stdin:{contents:"export {createRussianAdminClient} from './src/services/russianAdmin'; export {createRussianAdminUiTransport} from './src/services/russianAdminUiTransport';",resolveDir:process.cwd()},bundle:true,format:'esm',platform:'node',write:false});
const {createRussianAdminClient,createRussianAdminUiTransport}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const key='a'.repeat(64),token='b'.repeat(64),email='fixture@example.test',expiry='2099-01-01T00:00:00.000Z';
test('admin browser transport bounds concurrency and cancels queued calls',async()=>{
 let active=0,peak=0;const releases=[],calls=[];
 const request=createRussianAdminUiTransport(async(path,init)=>{calls.push(path);assert.equal(init.headers.get('x-sb78-admin-ui'),'1');active++;peak=Math.max(peak,active);await new Promise(r=>releases.push(r));active--;return new Response('{}');});
 const first=[1,2,3].map(()=>request('/auth/session',{}));
 await new Promise(r=>setImmediate(r));assert.equal(calls.length,3);
 const controller=new AbortController(),cancelled=request('/auth/session',{signal:controller.signal});controller.abort();await assert.rejects(cancelled,{name:'AbortError'});
 const last=request('/auth/session',{});assert.equal(calls.length,3);
 releases.shift()();await first[0];await new Promise(r=>setImmediate(r));assert.equal(calls.length,4);assert.equal(peak,3);
 for(const release of releases)release();await Promise.all([...first,last]);assert.equal(active,0);
});
test('synthetic OTP, session, admin request and logout cross both isolated servers',async()=>{
 let valid=false;const auth={
  async requestOtp(input){assert.equal(input.email,email);return {status:200,payload:{expiresAt:expiry,retryAfterSeconds:60}};},
  async verifyOtp(input){assert.equal(input.code,'1234');valid=true;return {status:200,payload:{sessionId:token,expiresAt:expiry}};},
  async requireAdmin(value){if(!valid||value!==token)throw Object.assign(Error('denied'),{code:'ADMIN_ACCESS_DENIED',status:401});return {authorized:true,email,expiresAt:expiry};},
  async revoke(value){await auth.requireAdmin(value);valid=false;return {ok:true};}
 };
 const upstream=createRussianAdminStageApp({auth,verification:{},stageKey:key,premium:{async prices(value){await auth.requireAdmin(value);return {monthlyRub:199,yearlyRub:999,revision:1};}}}).listen(0,'127.0.0.1');
 await new Promise(r=>upstream.once('listening',r));
 const gateway=createRussianAdminUiGateway({stageKey:key,fetchImpl:(url,init)=>fetch(url.replace('http://127.0.0.1:3012','http://127.0.0.1:'+upstream.address().port),init)}).listen(0,'127.0.0.1');
 await new Promise(r=>gateway.once('listening',r));
 try{
  const request=createRussianAdminUiTransport((path,init)=>{const headers=new Headers(init.headers);headers.set('Host','127.0.0.1:3014');return new Promise((resolve,reject)=>{
   const req=httpRequest('http://127.0.0.1:'+gateway.address().port+path,{method:init.method,headers:Object.fromEntries(headers),signal:init.signal},res=>{const parts=[];res.on('data',x=>parts.push(x));res.on('error',reject);res.on('end',()=>resolve(new Response(Buffer.concat(parts),{status:res.statusCode,headers:res.headers})));});
   req.on('error',reject);req.end(init.body);
  });});
  const client=createRussianAdminClient({request});
  await client.requestOtp(email,'synthetic-password');assert.equal(client.getSession(),null);
  await client.verifyOtp('1234');assert.equal(client.getSession().email,email);
  assert.deepEqual(await client.premiumPrices(),{monthlyRub:199,yearlyRub:999,revision:1});
  await client.logout();assert.equal(valid,false);assert.equal(client.getSession(),null);
  await assert.rejects(client.premiumPrices(),{status:401});
 }finally{await new Promise(r=>gateway.close(r));await new Promise(r=>upstream.close(r));}
});
