import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/services/russianPush.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {createRussianPushClient}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const device={token:'synthetic-device-token',platform:'android'},session={uid:'a',sessionId:'one',accessToken:'token'};
const json=x=>new Response(JSON.stringify(x),{headers:{'content-type':'application/json'}});
test('registration confirms server result and logout revokes the registered token',async()=>{
 const calls=[],push=createRussianPushClient({session:async()=>session,request:async(path,init)=>{calls.push(path);assert.equal(init.headers.Authorization,'Bearer token');return json(path.endsWith('/register')?{registered:true}:{revoked:true});}});
 await push.register(device);await push.revokeBeforeLogout();assert.deepEqual(calls,['/notifications/devices/register','/notifications/devices/revoke']);
});
test('uncertain registration is still revoked on explicit logout',async()=>{
 const calls=[],push=createRussianPushClient({session:async()=>session,request:async path=>{calls.push(path);if(path.endsWith('/register'))throw Error('network');return json({revoked:true});}});
 await assert.rejects(push.register(device));await push.revokeBeforeLogout();assert.equal(calls.at(-1),'/notifications/devices/revoke');
});
test('late registration cannot adopt a new login for the same account',async()=>{
 let current=session,release;const blocked=new Promise(r=>release=r),calls=[];
 const push=createRussianPushClient({session:async()=>current,request:async path=>{calls.push(path);if(path.endsWith('/register')){await blocked;return json({registered:true});}return json({revoked:true});}});
 const pending=push.register(device);await new Promise(r=>setImmediate(r));current={...session,sessionId:'two'};release();await assert.rejects(pending,/Аккаунт изменился/);assert.deepEqual(calls,['/notifications/devices/register','/notifications/devices/revoke']);
});
