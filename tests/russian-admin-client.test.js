import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const out=await build({entryPoints:['src/services/russianAdmin.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {createRussianAdminClient}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
const at='2027-01-02T00:00:00.000Z',email='admin@example.test',token='a'.repeat(64),now=()=>Date.parse('2027-01-01T23:00:00.000Z');
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
function fixture(overrides={}){
 const calls=[];
 const handlers={'/auth/request-otp':()=>json({expiresAt:at,retryAfterSeconds:60}),'/auth/verify-otp':()=>json({sessionId:token,expiresAt:at}),'/auth/session':()=>json({authorized:true,email,expiresAt:at}),'/auth/revoke':()=>json({ok:true}),'/premium/prices':()=>json({monthlyRub:790,yearlyRub:5900,revision:1}),'/premium/grant':()=>json({userId:'owner',days:30,premiumUntil:at,created:true}),...overrides};
 const client=createRussianAdminClient({now,request:async(path,init)=>{calls.push({path,init});assert.equal(init.cache,'no-store');assert.equal(init.redirect,'error');assert.equal('x-sb78-admin-stage-key' in init.headers,false);return handlers[path](init);}});
 return {client,calls,login:async()=>{await client.requestOtp(email,'synthetic-password');await client.verifyOtp('1234');}};
}
test('admin is independent and only exposes verified session metadata',async()=>{
 const f=fixture();await assert.rejects(f.client.premiumPrices(),{status:401});await f.login();
 assert.deepEqual(f.client.getSession(),{email,expiresAt:at});
 assert.equal(f.calls[0].init.headers.Authorization,undefined);assert.equal(f.calls[1].init.headers.Authorization,undefined);
 assert.equal(f.calls[2].init.headers.Authorization,'Bearer '+token);
 assert.equal((await f.client.premiumPrices()).monthlyRub,790);
 await f.client.logout();assert.equal(f.client.getSession(),null);await assert.rejects(f.client.premiumPrices(),{status:401});
});
test('failed server session verification never authorizes client',async()=>{
 const f=fixture({'/auth/session':()=>json({authorized:true,email:'other@example.test',expiresAt:at})});
 await assert.rejects(f.login());assert.equal(f.client.getSession(),null);
});
test('grant retry uses original UUID after uncertain result',async()=>{
 let attempt=0;const keys=[];
 const f=fixture({'/premium/grant':i=>{keys.push(JSON.parse(i.body).requestId);return ++attempt===1?json({error:'ADMIN_STAGE_UNAVAILABLE'},503):json({userId:'owner',days:30,premiumUntil:at,created:false});}});
 await f.login();const input={userId:'owner',days:30,reason:'Synthetic grant'};
 await assert.rejects(f.client.grantPremium(input));assert.equal((await f.client.grantPremium(input)).created,false);assert.equal(keys[0],keys[1]);
});
test('logout discards an outstanding response and 401 clears current session',async()=>{
 let resolve;const pending=new Promise(r=>{resolve=r;});const f=fixture({'/premium/prices':()=>pending});await f.login();
 const result=f.client.premiumPrices();await new Promise(r=>setImmediate(r));await f.client.logout();resolve(json({monthlyRub:790,yearlyRub:5900,revision:1}));await assert.rejects(result,/Сессия администратора изменилась/);
 const g=fixture({'/premium/prices':()=>json({error:'ADMIN_ACCESS_DENIED'},401)});await g.login();await assert.rejects(g.client.premiumPrices(),{status:401});assert.equal(g.client.getSession(),null);
});
