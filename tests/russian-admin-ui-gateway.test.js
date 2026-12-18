import test from 'node:test';
import assert from 'node:assert/strict';
import {request} from 'node:http';
import {createRussianAdminUiGateway} from '../server/russian-admin-ui-gateway.js';
const key='a'.repeat(64),token='b'.repeat(64);
function http(url,method,headers,body){return new Promise((resolve,reject)=>{const req=request(url,{method,headers},res=>{const parts=[];res.on('data',x=>parts.push(x));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(parts)}));});req.on('error',reject);req.end(body);});}
test('private admin gateway uses exact routes and server-only key',async()=>{
 const calls=[],app=createRussianAdminUiGateway({stageKey:key,fetchImpl:async(url,init)=>{calls.push({url,init});return new Response('{}',{headers:{'content-type':'application/json'}});}});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{
  const originUrl='http://127.0.0.1:'+server.address().port,base=originUrl+'/admin-stage-api',headers={Host:'127.0.0.1:3014','X-SB78-Admin-UI':'1',Origin:'http://127.0.0.1:3014',Authorization:'Bearer '+token,'Content-Type':'application/json'};
  assert.equal((await http(originUrl+'/health','GET',headers)).status,200);
  assert.equal((await http(originUrl+'/health','GET',{...headers,Host:'evil.test'})).status,403);
  assert.equal((await http(base+'/auth/session','GET',headers)).status,200);
  assert.equal(calls[0].url,'http://127.0.0.1:3012/auth/session');assert.equal(calls[0].init.headers['X-SB78-Admin-Stage-Key'],key);
  assert.equal(calls[0].init.headers.Origin,undefined);
  assert.equal((await http(base+'/storage/dashboard','GET',headers)).status,200);assert.equal(calls.at(-1).url,'http://127.0.0.1:3012/storage/dashboard');
  assert.equal((await http(base+'/storage/dashboard','POST',headers,'{}')).status,404);
  assert.equal((await http(base+'/diagnostics/dashboard','GET',headers)).status,200);assert.equal(calls.at(-1).url,'http://127.0.0.1:3012/diagnostics/dashboard');
  assert.equal((await http(base+'/diagnostics/dashboard','POST',headers,'{}')).status,404);
  assert.equal((await http(base+'/diagnostics/dashboard','GET',{...headers,Authorization:''})).status,401);
  for(const extra of [{Host:'evil.test'},{Origin:'https://evil.test'},{'X-Forwarded-For':'127.0.0.1'},{'X-SB78-Admin-Stage-Key':key},{'X-SB78-UI':'1','X-SB78-Admin-UI':''}])assert.equal((await http(base+'/auth/session','GET',{...headers,...extra})).status,403);
  assert.equal((await http(base+'/auth/session','GET',{...headers,Authorization:'Bearer user-jwt'})).status,401);
  assert.equal((await http(base+'/partners/feed','GET',headers)).status,404);
  for(const path of ['/events/list','/events/mutate']){assert.equal((await http(base+path,'GET',headers)).status,404);assert.equal((await http(base+path,'POST',headers,'{}')).status,200);assert.equal(calls.at(-1).url,'http://127.0.0.1:3012'+path);}
  assert.equal((await http(base+'/partners/campaign-media/retirement-history','GET',headers)).status,404);
  assert.equal((await http(base+'/partners/campaign-media/retirement-history','POST',headers,'{}')).status,200);
  for(const path of ['/rewards/stock/review','/finance/dashboard','/finance/reviews','/finance/costs','/finance/costs/record']){
   assert.equal((await http(base+path,'GET',headers)).status,404);
   assert.equal((await http(base+path,'POST',{...headers,Authorization:''},'{}')).status,401);
   assert.equal((await http(base+path,'POST',headers,'{}')).status,200);assert.equal(calls.at(-1).url,'http://127.0.0.1:3012'+path);
  }
  assert.equal((await http(base+'/auth/request-otp','POST',{...headers,Authorization:''},'{}')).status,200);
  assert.equal((await http(base+'/auth/request-otp','POST',headers,'{}')).status,400);
  assert.equal((await http(base+'/partners/campaign-videos/upload/fixture','POST',{...headers,'Content-Type':'video/mp4'},Buffer.from('0000ftyp123456789'))).status,200);
  assert.equal(calls.at(-1).init.headers['Content-Type'],'video/mp4');
  assert.equal((await http(base+'/events/poster/upload','POST',{...headers,'Content-Type':'image/png'},Buffer.from('fixture'))).status,200);
  assert.equal(calls.at(-1).url,'http://127.0.0.1:3012/events/poster/upload');
  assert.equal((await http(base+'/events/poster/upload','POST',headers,'{}')).status,415);
  assert.equal((await http(base+'/partners/campaign-videos/preview','POST',headers,'{}')).status,502);
  assert.equal((await http(base+'/auth/session?x=1','GET',headers)).status,403);
 }finally{await new Promise(r=>server.close(r));}
});
