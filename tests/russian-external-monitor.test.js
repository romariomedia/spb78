import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,chmod,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PUBLIC_SITE,HEARTBEAT_PATH,heartbeatSignature,heartbeatUrl,sendHeartbeat,verifyHeartbeat,heartbeatObservation,probePublicSite} from '../server/russian-external-monitor.js';
import {createHeartbeatReceiver} from '../server/russian-heartbeat-receiver.js';
import {readPrivateState,writePrivateState} from '../server/russian-monitor-private-state.js';
import {advanceIncidents,acknowledgeIncidents,readIncidentState,incidentEmail} from '../server/russian-incident-monitor.js';
const at=Date.parse('2026-12-15T10:00:00Z'),key='a'.repeat(64),minute=60000;
test('signed heartbeat is timestamp-bound, fresh and monotonic',()=>{
 const signature=heartbeatSignature(key,at),body=String(at);
 const r=verifyHeartbeat({body,signature,key,now:at+1000});assert.deepEqual(r,{sentAt:at,receivedAt:at+1000});
 assert.equal(verifyHeartbeat({body,signature,key,now:at+1000,previous:r}),null);
 assert.equal(verifyHeartbeat({body,signature:'b'.repeat(64),key,now:at}),null);
 assert.equal(verifyHeartbeat({body:String(at+1),signature,key,now:at}),null);
 assert.equal(verifyHeartbeat({body,signature,key,now:at+5*minute+1}),null);
 assert.equal(verifyHeartbeat({body,signature,key,now:at-30001}),null);
 assert.equal(heartbeatObservation(r,{required:true,now:at+15*minute}),'good');
 assert.equal(heartbeatObservation(r,{required:true,now:at+15*minute+1}),'bad');
 assert.equal(heartbeatObservation(null,{required:true,now:at}),'bad');
 assert.equal(heartbeatObservation(null,{now:at}),'unknown');
});
test('sender uses only explicitly configured independent HTTPS endpoint',async()=>{
 const url='https://monitor.example.test'+HEARTBEAT_PATH;
 for(const invalid of ['http://monitor.example.test'+HEARTBEAT_PATH,'https://127.0.0.1'+HEARTBEAT_PATH,'https://sportbuddy78.pro'+HEARTBEAT_PATH,'https://monitor.sportbuddy78.pro'+HEARTBEAT_PATH,url+'?x=1',url+'#x','https://user:pass@monitor.example.test'+HEARTBEAT_PATH])assert.throws(()=>heartbeatUrl(invalid));
 let sent;await sendHeartbeat({url,key,now:at,fetchImpl:async(u,init)=>{sent={u,init};return new Response(null,{status:204});}});
 assert.equal(sent.u,url);assert.equal(sent.init.redirect,'error');assert.equal(sent.init.body,String(at));assert.equal(sent.init.headers['X-SB78-Heartbeat-Signature'],heartbeatSignature(key,at));assert.ok(!JSON.stringify(sent).includes(key));
 await assert.rejects(sendHeartbeat({url,key,now:at,fetchImpl:async()=>new Response(null,{status:302})}),/HEARTBEAT_NOT_ACCEPTED/);
});
test('fixed public HTTPS probe distinguishes response type and outage',async()=>{
 let called;assert.equal(await probePublicSite(async(u,init)=>{called={u,init};return new Response('<html></html>',{headers:{'Content-Type':'text/html; charset=utf-8'}});}), 'good');
 assert.equal(called.u,PUBLIC_SITE);assert.equal(called.init.redirect,'error');
 assert.equal(await probePublicSite(async()=>new Response('error',{status:503,headers:{'Content-Type':'text/html'}})),'bad');
 assert.equal(await probePublicSite(async()=>new Response('{}',{headers:{'Content-Type':'application/json'}})),'bad');
 assert.equal(await probePublicSite(async()=>{throw Error('offline');}),'bad');
});
test('receiver rejects replay, malformed requests and public reads',async()=>{
 let receipt=null,writes=0,clock=at;
 const server=createHeartbeatReceiver({key,now:()=>clock,readReceipt:async()=>receipt,writeReceipt:async r=>{receipt=r;writes++;}});
 server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{
  const url='http://127.0.0.1:'+server.address().port+HEARTBEAT_PATH;
  const post=(body,sig)=>fetch(url,{method:'POST',headers:{'Content-Type':'text/plain','X-SB78-Heartbeat-Signature':sig},body});
  assert.equal((await fetch(url)).status,404);
  assert.equal((await post(String(at),'b'.repeat(64))).status,403);assert.equal(writes,0);
  assert.equal((await post(String(at),heartbeatSignature(key,at))).status,204);assert.equal(writes,1);
  assert.equal((await post(String(at),heartbeatSignature(key,at))).status,409);assert.equal(writes,1);
  clock+=minute;assert.equal((await post(String(clock),heartbeatSignature(key,clock))).status,204);assert.equal(writes,2);
  assert.equal((await post('invalid',heartbeatSignature(key,clock))).status,400);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
test('external incidents have isolated fixed keys, debounce and recovery',()=>{
 let r=advanceIncidents(null,{public_https:'bad',heartbeat:'bad'},at,'external');assert.deepEqual(r.notices,[]);
 r=advanceIncidents(r.state,{public_https:'bad',heartbeat:'bad'},at+5*minute,'external');
 assert.deepEqual(r.notices,[{key:'public_https',type:'incident'},{key:'heartbeat',type:'incident'}]);
 assert.match(incidentEmail(r.notices,'external'),/HTTPS/);assert.throws(()=>incidentEmail(r.notices));assert.throws(()=>readIncidentState(r.state));
 const s=acknowledgeIncidents(r.state,r.notices,at+5*minute,'external');
 r=advanceIncidents(s,{public_https:'good',heartbeat:'good'},at+10*minute,'external');assert.deepEqual(r.notices,[]);
 r=advanceIncidents(r.state,{public_https:'good',heartbeat:'good'},at+15*minute,'external');
 assert.equal(r.notices.length,2);assert.ok(r.notices.every(x=>x.type==='recovery'));
});
test('private external state is bounded and rejects symlinks',{skip:typeof process.getuid!=='function'},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sb78-external-'));
 try{
  await chmod(dir,0o700);assert.equal(await readPrivateState(dir,'heartbeat.json'),null);
  await writePrivateState(dir,'heartbeat.json',{sentAt:at,receivedAt:at});
  assert.deepEqual(await readPrivateState(dir,'heartbeat.json'),{sentAt:at,receivedAt:at});
  await assert.rejects(writePrivateState(dir,'../escape',{}));
  await writeFile(join(dir,'other'),'{}',{mode:0o600});await symlink(join(dir,'other'),join(dir,'incidents.json'));
  await assert.rejects(readPrivateState(dir,'incidents.json'));
 }finally{await rm(dir,{recursive:true,force:true});}
});
