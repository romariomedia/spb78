import test from 'node:test';
import assert from 'node:assert/strict';
import {createRussianAdminStageApp} from '../server/russian-admin-stage-app.js';
import {createRussianAdminSmtp} from '../server/russian-admin-smtp.js';
const key='a'.repeat(64),token='b'.repeat(64),email='admin@example.test';
test('admin stage is isolated, validates bearer session and strips OTP secrets',async t=>{
 const calls=[];
 const auth={
  requestOtp:async()=>({status:200,payload:{expiresAt:'expiry',retryAfterSeconds:60,code:'1234'}}),
  verifyOtp:async()=>({status:200,payload:{sessionId:token,expiresAt:'expiry',code:'1234'}}),
  requireAdmin:async value=>{if(value!==token)throw Object.assign(Error('private'),{code:'ADMIN_ACCESS_DENIED',status:401});return {email,expiresAt:'expiry',authorized:true};},
  revoke:async value=>{await auth.requireAdmin(value);return {ok:true};}
 };
 const verification={
  list:async(value,input)=>{await auth.requireAdmin(value);calls.push(['list',input.status]);return {requests:[],nextCursor:null};},
  review:async(value,input)=>{await auth.requireAdmin(value);calls.push(['review',input.operation]);return {ok:true};}
 };
 const rewards={listTrainingIntegrity:async(value,input)=>{await auth.requireAdmin(value);calls.push(['integrity',input.filter]);return {items:[],nextCursor:null};},reviewTrainingIntegrity:async(value,input)=>{await auth.requireAdmin(value);calls.push(['integrity-review',input.outcome]);return {changed:true};}};
 const finance=Object.fromEntries(['dashboard','listReviews','listCosts','recordCost'].map(name=>[name,async(value)=>{await auth.requireAdmin(value);return {ok:true};}]));
 const app=createRussianAdminStageApp({auth,verification,rewards,finance,stageKey:key});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));
 const request=(path,{body,headers={}}={})=>fetch('http://127.0.0.1:'+server.address().port+path,{method:body?'POST':'GET',headers:{'x-sb78-admin-stage-key':key,...(body?{'content-type':'application/json'}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});
 const bearer={authorization:'Bearer '+token};
 assert.equal((await request('/health',{headers:{'x-sb78-admin-stage-key':'bad'}})).status,404);
 for(const header of ['origin','forwarded','x-forwarded-for','x-forwarded-host','x-forwarded-proto'])assert.equal((await request('/health',{headers:{[header]:'bad'}})).status,403);
 assert.equal((await request('/health')).headers.get('cache-control'),'no-store');
 assert.equal((await request('/auth/me')).status,404);
 assert.deepEqual(await (await request('/auth/request-otp',{body:{email,password:'fixture'}})).json(),{expiresAt:'expiry',retryAfterSeconds:60});
 assert.deepEqual(await (await request('/auth/verify-otp',{body:{email,code:'1234'}})).json(),{sessionId:token,expiresAt:'expiry'});
 for(const path of ['/verification/list','/verification/review','/auth/revoke']){
  assert.equal((await request(path,{body:{sessionId:token,authorized:true}})).status,401);
  assert.equal((await request(path,{body:{},headers:{authorization:'Bearer '+'c'.repeat(64)}})).status,401);
 }
 for(const path of ['/rewards/integrity/list','/rewards/integrity/review'])assert.equal((await request(path,{body:{sessionId:token}})).status,401);
 for(const path of ['/finance/dashboard','/finance/reviews','/finance/costs','/finance/costs/record']){
  assert.equal((await request(path,{body:{sessionId:token}})).status,401);
  assert.equal((await request(path,{body:{},headers:{authorization:'Bearer '+'c'.repeat(64)}})).status,401);
  assert.equal((await request(path,{body:{},headers:bearer})).status,200);
 }
 assert.deepEqual(calls,[]);
 assert.deepEqual(await (await request('/auth/session',{headers:bearer})).json(),{authorized:true,email,expiresAt:'expiry'});
 assert.equal((await request('/verification/list',{body:{status:'pending'},headers:bearer})).status,200);
 assert.equal((await request('/verification/review',{body:{operation:'approve'},headers:bearer})).status,200);
 assert.deepEqual(calls,[['list','pending'],['review','approve']]);
 assert.equal((await request('/auth/revoke',{body:{},headers:bearer})).status,200);
});
test('SMTP enforces TLS and a single configured recipient',async()=>{
 const env={SB_ADMIN_STAGE_EMAIL:email,SB_ADMIN_SMTP_HOST:'smtp.example.test',SB_ADMIN_SMTP_PORT:'587',SB_ADMIN_SMTP_USER:email,SB_ADMIN_SMTP_PASS:'fixture'};
 let options,message;
 const createTransport=opts=>{options=opts;return {verify:async()=>true,sendMail:async m=>{message=m;return {accepted:[email]};}};};
 assert.throws(()=>createRussianAdminSmtp({...env,SB_ADMIN_SMTP_PORT:'25'},{createTransport}),{code:'ADMIN_SMTP_CONFIG_REQUIRED'});
 const smtp=createRussianAdminSmtp(env,{createTransport});
 assert.equal(options.requireTLS,true);assert.equal(options.tls.rejectUnauthorized,true);
 assert.equal(options.secure,false);
 assert.equal(await smtp.verify(),true);
 await assert.rejects(smtp.sendOtp({email:'other@example.test',code:'1234'}),{code:'ADMIN_SMTP_CONFIG_REQUIRED'});
 await smtp.sendOtp({email,code:'1234'});
 assert.equal(message.to,email);assert.equal(message.from,email);assert.match(message.text,/1234/);
 assert.equal(message.subject.includes('1234'),false);
});
