import test from 'node:test';
import assert from 'node:assert/strict';
import {request as httpRequest} from 'node:http';
function localFetch(url,{headers={},method='GET',body}={}){return new Promise((resolve,reject)=>{const req=httpRequest(url,{headers,method},res=>{res.resume();res.on('end',()=>resolve({status:res.statusCode}));});req.on('error',reject);req.end(body);});}
import {createRussianUiGateway} from '../server/russian-ui-gateway.js';
test('stage gateway only forwards explicit local UI paths and never forwards browser origin or caller key',async()=>{
 const key='a'.repeat(64),calls=[];
 const app=createRussianUiGateway({stageKey:key,fetchImpl:async(url,init)=>{calls.push({url,init});return new Response(JSON.stringify({profile:{id:'fixture'}}),{headers:{'content-type':'application/json'}});}});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{
  const base='http://127.0.0.1:'+server.address().port,headers={Host:'127.0.0.1:3013','X-SB78-UI':'1',Authorization:'Bearer fixture'};
  const ok=await localFetch(base+'/stage-api/profile/me',{headers});assert.equal(ok.status,200);assert.equal(calls[0].url,'http://127.0.0.1:3011/profile/me');assert.equal(calls[0].init.headers['X-SB78-Stage-Key'],key);
  assert.equal((await localFetch(base+'/stage-api/profile/me',{headers:{...headers,Origin:'https://example.test'}})).status,403);
  assert.equal((await localFetch(base+'/stage-api/profile/me',{headers:{...headers,'X-SB78-Stage-Key':'forged'}})).status,403);
  assert.equal((await localFetch(base+'/stage-api/admin/auth/session',{headers})).status,404);
  assert.equal((await localFetch(base+'/stage-api/media/upload',{method:'POST',headers})).status,404);
  assert.equal((await localFetch(base+'/stage-api/profile/me',{headers:{Host:'127.0.0.1:3013'}})).status,403);
  assert.equal((await localFetch(base+'/stage-api/profile/me',{headers:{...headers,Host:'example.test'}})).status,403);
  const people=await localFetch(base+'/stage-api/friends/list',{headers});assert.equal(people.status,200);
  assert.equal(calls[1].url,'http://127.0.0.1:3011/friends/list');
  assert.equal((await localFetch(base+'/stage-api/chats/direct/list',{headers:{...headers,Authorization:''}})).status,401);
  assert.equal((await localFetch(base+'/stage-api/matches/state',{headers})).status,200);
  assert.equal(calls[2].url,'http://127.0.0.1:3011/matches/state');
  assert.equal(calls.length,3);
  for(const path of ['/notifications/devices/register','/notifications/devices/revoke','/notifications/settings','/profiles/nearby','/chats/direct/typing','/chats/direct/typing-status','/complaints','/sport-id/profile','/sport-id/claim','/sport-id/redeem','/sport-id/publication','/sport-id/verification/request','/sport-id/trainers','/sport-id/trainer/save','/sport-id/trainer/submit','/sport-id/trainer/cancel','/sport-id/trainer/services','/sport-id/trainer/bookings/list','/sport-id/trainer/bookings/mutate','/sport-id/trainer/bookings/notifications/read','/trainings/home','/rewards/redeem','/rewards/usage','/rewards/box','/business/dashboard','/business/legal-profile','/business/contracts']){
   assert.equal((await localFetch(base+'/stage-api'+path,{method:'POST',headers:{...headers,'Content-Type':'application/json',Authorization:''}})).status,401);
   assert.equal((await localFetch(base+'/stage-api'+path,{method:'POST',headers:{...headers,'Content-Type':'application/json'}})).status,200);
   assert.equal(calls.at(-1).url,'http://127.0.0.1:3011'+path);
   assert.equal((await localFetch(base+'/stage-api'+path,{headers})).status,['/business/legal-profile','/notifications/settings'].includes(path)?200:404);
  }
  for(const path of ['/notifications/settings','/sport-id/state','/sport-id/rewards','/sport-id/verification/requests','/sport-id/trainer','/sport-id/trainer/bookings/notifications','/premium/state','/rewards/state','/rewards/promos','/business/state','/business/legal-profile','/trainings/weekly-credits']){
   assert.equal((await localFetch(base+'/stage-api'+path,{headers:{...headers,Authorization:''}})).status,401);
   assert.equal((await localFetch(base+'/stage-api'+path,{headers})).status,200);
   assert.equal(calls.at(-1).url,'http://127.0.0.1:3011'+path);
  }
  assert.equal((await localFetch(base+'/stage-api/sport-id/verification/evidence',{method:'POST',headers:{...headers,'Content-Type':'application/json'}})).status,415);
  assert.equal((await localFetch(base+'/stage-api/sport-id/verification/evidence',{method:'POST',headers:{...headers,'Content-Type':'image/jpeg'}})).status,200);
  assert.equal((await localFetch(base+'/stage-api/sport-id/public/fixture',{headers})).status,404);
  for(const path of ['/premium/checkout-test','/premium/reconcile-test','/business/checkout-test','/business/reconcile-test','/admin/rewards/issue-promo'])assert.equal((await localFetch(base+'/stage-api'+path,{method:'POST',headers:{...headers,'Content-Type':'application/json'}})).status,404);
  const runBody=JSON.stringify({action:'save',points:'x'.repeat(32*1024)});
  const runHeaders={...headers,'Content-Type':'application/json','Content-Length':Buffer.byteLength(runBody)};
  assert.equal((await localFetch(base+'/stage-api/run/personal',{method:'POST',headers:{...runHeaders,Authorization:''},body:runBody})).status,401);
  assert.equal((await localFetch(base+'/stage-api/run/personal',{method:'POST',headers:runHeaders,body:runBody})).status,200);
  assert.equal(calls.at(-1).url,'http://127.0.0.1:3011/run/personal');
  assert.equal(calls.at(-1).init.body.toString(),runBody);
  assert.equal((await localFetch(base+'/stage-api/run/courses',{headers})).status,200);
  assert.equal((await localFetch(base+'/stage-api/run/arbitrary',{headers})).status,404);
  assert.equal((await localFetch(base+'/stage-api/complaints/arbitrary',{method:'POST',headers:{...headers,'Content-Type':'application/json'}})).status,404);
 }finally{await new Promise(r=>server.close(r));}
});

test('campaign video gateway requires user bearer and never exposes admin media routes',async()=>{
 const key='a'.repeat(64),calls=[];
 const app=createRussianUiGateway({stageKey:key,fetchImpl:async(url,init)=>{calls.push({url,init});return new Response(Buffer.from('0000ftyp123456789'),{headers:{'content-type':'video/mp4'}});}});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{
  const base='http://127.0.0.1:'+server.address().port,headers={Host:'127.0.0.1:3013','X-SB78-UI':'1',Authorization:'Bearer fixture'},asset='a'.repeat(64),path='/partners/campaign-videos/fixture/'+asset;
  assert.equal((await localFetch(base+'/stage-api'+path,{headers:{...headers,Authorization:''}})).status,401);
  assert.equal((await localFetch(base+'/stage-api'+path,{headers})).status,200);
  assert.equal(calls[0].url,'http://127.0.0.1:3011'+path);assert.equal(calls[0].init.headers.Authorization,'Bearer fixture');
  for(const endpoint of ['/partners/campaign-videos/upload/fixture','/partners/campaign-videos/select','/partners/campaign-videos/confirm-archive','/partners/campaign-media/retirement-history']){
   assert.equal((await localFetch(base+'/stage-api'+endpoint,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{}'})).status,404);
  }
  assert.equal(calls.length,1);
 }finally{await new Promise(r=>server.close(r));}
});
