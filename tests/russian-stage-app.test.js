import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRussianStageApp} from '../server/russian-stage-app.js';
const key='a'.repeat(64),email='test@example.test',uid='12345678-1234-1234-1234-123456789abc';
const identity={provider:'supabase',providerUserId:uid,email};
const session={accessToken:'access',refreshToken:'refresh',expiresIn:3600};
test('operator-only auth stage enforces mailbox, pending intent, verified identity and explicit mapping',async t=>{
 const calls=[];
 const pool={query:async sql=>({rows:sql.includes('user_identities')?[{id:uid,status:'active'}]:sql.includes('display_name')?[{id:uid,display_name:'Synthetic Athlete',location_name:'Хабаровск'}]:[]})};
 const registration={begin:async()=>{calls.push('begin');return {intentId:uid,status:'confirmation_required'};},checkPendingIntent:async({intentId})=>{
  calls.push('check');if(intentId!==uid)throw Object.assign(Error('private error'),{code:'FRESH_INVALID_INTENT',status:400});
 },complete:async()=>{calls.push('complete');return {uid};}};
 const auth={verifyEmailOtp:async()=>{calls.push('otp');return session;},verifyEmailTokenHash:async()=>{calls.push('hash');return session;},signIn:async()=>session,refresh:async()=>session,
  verifyUserToken:async token=>{if(token!=='access')throw Object.assign(Error('private error'),{code:'LOCAL_AUTH_DENIED',status:401});calls.push('verify');return identity;}};
 const app=createRussianStageApp({pool,auth,registration,stageKey:key,allowedEmail:email});
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base=`http://127.0.0.1:${server.address().port}`;
 const request=(path,{body,headers={}}={})=>fetch(base+path,{method:body?'POST':'GET',headers:{'x-sb78-stage-key':key,...(body?{'content-type':'application/json'}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});
 assert.equal((await request('/health',{headers:{'x-sb78-stage-key':'wrong'}})).status,404);
 assert.equal((await request('/health',{headers:{origin:'https://example.test'}})).status,403);
 assert.equal((await request('/health',{headers:{'x-forwarded-for':'1.2.3.4'}})).status,403);
 assert.deepEqual(await (await request('/health')).json(),{status:'ok',stage:'russian-auth',production:false});
 assert.equal((await request('/auth/register',{body:{email:'other@example.test'}})).status,403);assert.deepEqual(calls,[]);
 assert.equal((await request('/auth/register',{body:{email}})).status,202);
 assert.equal((await request('/auth/confirm',{body:{email,otp:'123456',intentId:'wrong'}})).status,400);
 assert.deepEqual(calls,['begin','check']);
 assert.deepEqual(await (await request('/auth/confirm',{body:{email,otp:'123456',intentId:uid}})).json(),{...session,uid});
 assert.deepEqual(calls,['begin','check','check','otp','verify','complete']);
 assert.equal((await request('/auth/confirm',{body:{email,otp:'123456',tokenHash:'hash',intentId:uid}})).status,400);
 assert.deepEqual(await (await request('/auth/confirm',{body:{email,tokenHash:'a'.repeat(56),intentId:uid}})).json(),{...session,uid});
 assert.deepEqual(calls.slice(-4),['check','hash','verify','complete']);
 assert.equal((await request('/auth/me')).status,401);
 assert.deepEqual(await (await request('/auth/me',{headers:{authorization:'Bearer access'}})).json(),{uid,name:'Synthetic Athlete',city:'Хабаровск'});
 assert.deepEqual(await (await request('/auth/login',{body:{email,password:'fixture'}})).json(),{...session,uid});
 assert.deepEqual(await (await request('/auth/refresh',{body:{refreshToken:'refresh'}})).json(),{...session,uid});
 const denied=await request('/auth/me',{headers:{authorization:'Bearer invalid'}});assert.equal(denied.status,401);assert.deepEqual(await denied.json(),{error:'LOCAL_AUTH_DENIED'});
 assert.equal((await request('/admin')).status,404);
});
test('stage requires explicit strong key and one mailbox',()=>{
 assert.throws(()=>createRussianStageApp({pool:{},auth:{},registration:{},stageKey:'short',allowedEmail:email}),/STAGE_CONFIG_REQUIRED/);
 assert.throws(()=>createRussianStageApp({pool:{},auth:{},registration:{},stageKey:key,allowedEmail:''}),/STAGE_CONFIG_REQUIRED/);
});

test('training HTTP routes require verified identity and never trust body uid',async t=>{
 const calls=[];
 const pool={query:async sql=>({rows:sql.includes('user_identities')?[{id:uid,status:'active'}]:[]})};
 const auth={verifyUserToken:async token=>{
  if(token==='foreign')return {...identity,email:'other@example.test'};
  if(token!=='access')throw Object.assign(Error('private'),{code:'LOCAL_AUTH_DENIED',status:401});
  return identity;
 }};
 const routes={'list':'list','create':'create','membership':'membership','update':'update','checkin-challenge':'checkinChallenge','checkin':'checkin','complete':'complete','credit':'credit','rate':'rate','messages':'messages','send-message':'sendMessage','cancel':'cancel'};
 const trainings=Object.fromEntries(Object.values(routes).map(method=>[method,async(subject,body,sessionDigest)=>{
  calls.push({method,subject});
  if(method==='checkin'||method==='checkinChallenge')assert.equal(sessionDigest,createHash('sha256').update('access').digest('hex'));
  if(body.trainingId==='foreign')throw Object.assign(Error('private'),{code:'TRAINING_ACCESS_DENIED',status:403});
  return {ok:true};
 }]));
 const app=createRussianStageApp({pool,auth,registration:{},trainings,stageKey:key,allowedEmail:email});
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const request=(route,token,body={uid:'forged',userId:'forged'})=>fetch('http://127.0.0.1:'+server.address().port+'/trainings/'+route,{method:'POST',headers:{'x-sb78-stage-key':key,'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
 for(const [route,method] of Object.entries(routes)){
  assert.equal((await request(route)).status,401);
  assert.equal((await request(route,'forged')).status,401);
  assert.equal((await request(route,'access')).status,route==='create'?201:200);
  assert.deepEqual(calls.at(-1),{method,subject:uid});
 }
 assert.equal(calls.length,12);
 assert.equal((await request('messages','foreign')).status,403);
 assert.equal((await request('messages','expired')).status,401);
 const denied=await request('messages','access',{trainingId:'foreign',uid:'forged'});
 assert.equal(denied.status,403);assert.deepEqual(await denied.json(),{error:'TRAINING_ACCESS_DENIED'});
 assert.equal(calls.length,13);
});

test('Sport ID verification stage routes bind requests to authenticated owner',async t=>{
 const calls=[];
 const pool={query:async sql=>({rows:sql.includes('user_identities')?[{id:uid,status:'active'}]:[]})};
 const auth={verifyUserToken:async token=>{
  if(token==='foreign')return {...identity,email:'other@example.test'};
  if(token!=='access')throw Object.assign(Error('private'),{code:'LOCAL_AUTH_DENIED',status:401});
  return identity;
 }};
 const sportId={
  verificationRequests:async subject=>{calls.push(['history',subject]);return {requests:[]};},
  requestVerification:async(subject,body)=>{
   calls.push(['submit',subject]);
   if(body.claimType==='invalid')throw Object.assign(Error('private'),{code:'SOCIAL_INVALID_INPUT',status:400});
   return {request:{status:'pending'}};
  },
  publicPassport:async slug=>({sportId:{public:{slug}}})
 };
 const app=createRussianStageApp({pool,auth,registration:{},sportId,stageKey:key,allowedEmail:email});
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const request=(route,token,body,stageKey=key)=>fetch('http://127.0.0.1:'+server.address().port+'/sport-id/'+route,{method:body?'POST':'GET',headers:{'x-sb78-stage-key':stageKey,...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const body={uid:'forged',userId:'forged',claimType:'rank'};
 for(const [route,payload] of [['verification/requests?uid=forged',undefined],['verification/request',body]]){
  assert.equal((await request(route,'access',payload,'wrong')).status,404);
  assert.equal((await request(route,undefined,payload)).status,401);
  assert.equal((await request(route,'expired',payload)).status,401);
  assert.equal((await request(route,'foreign',payload)).status,403);
 }
 assert.deepEqual(calls,[]);
 assert.deepEqual(await (await request('verification/requests?uid=forged','access')).json(),{requests:[]});
 assert.deepEqual(await (await request('verification/request','access',body)).json(),{request:{status:'pending'}});
 assert.deepEqual(calls,[['history',uid],['submit',uid]]);
 const denied=await request('verification/request','access',{claimType:'invalid'});
 assert.equal(denied.status,400);
 assert.deepEqual(await denied.json(),{error:'SOCIAL_INVALID_INPUT'});
 assert.equal((await request('verification/requests','access',{})).status,404);
 assert.equal((await request('public/test',undefined,undefined,'wrong')).status,404);
 const publicResponse=await request('public/test');
 assert.equal(publicResponse.status,200);
 assert.equal(publicResponse.headers.get('cache-control'),'no-store');
 assert.deepEqual(await publicResponse.json(),{sportId:{public:{slug:'test'}}});
});

test('RUN HTTP stage authenticates before GPS parsing and keeps other JSON limits',async t=>{
 const calls=[];
 const pool={query:async sql=>({rows:sql.includes('user_identities')?[{id:uid,status:'active'}]:[]})};
 const auth={verifyUserToken:async token=>{
  if(token==='foreign')return {...identity,email:'other@example.test'};
  if(token!=='access')throw Object.assign(Error('private'),{code:'LOCAL_AUTH_DENIED',status:401});
  return identity;
 }};
 const runs={courses:async subject=>{calls.push(['courses',subject]);return {courses:[]};},action:async(subject,body)=>{
  calls.push(['action',subject,body.action]);
  if(body.action==='consent')throw Object.assign(Error('private'),{code:'RUN_CONSENT_REQUIRED',status:428});
  if(body.action==='trace')throw Object.assign(Error('private'),{code:'RUN_TRACE_SPEED',status:422});
  if(body.action==='deleted')throw Object.assign(Error('private'),{code:'RUN_DELETED',status:410});
  return {ok:true};
 }};
 const app=createRussianStageApp({pool,auth,registration:{},runs,stageKey:key,allowedEmail:email});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));
 const request=(path,token,body,stageKey=key)=>fetch('http://127.0.0.1:'+server.address().port+path,{method:body===undefined?'GET':'POST',headers:{'x-sb78-stage-key':stageKey,...(token?{authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const large={action:'save',points:'x'.repeat(30000)};
 assert.equal((await request('/run/personal',undefined,large)).status,401);
 assert.equal((await request('/run/personal','foreign',large)).status,403);
 assert.equal((await request('/run/personal','access',large,'bad')).status,404);
 assert.deepEqual(calls,[]);
 assert.equal((await request('/run/personal','access',large)).status,200);
 assert.deepEqual(calls.at(-1),['action',uid,'save']);
 assert.equal((await request('/run/courses','access')).status,200);
 assert.deepEqual(calls.at(-1),['courses',uid]);
 for(const [action,status,code] of [['consent',428,'RUN_CONSENT_REQUIRED'],['trace',422,'RUN_TRACE_SPEED'],['deleted',410,'RUN_DELETED']]){
  const r=await request('/run/personal','access',{action});assert.equal(r.status,status);assert.deepEqual(await r.json(),{error:code});
 }
 const oversized=await request('/run/personal','access',{action:'save',points:'x'.repeat(2*1024*1024)});
 assert.equal(oversized.status,413);assert.deepEqual(await oversized.json(),{error:'RUN_BODY_LIMIT'});
 assert.equal((await request('/auth/login','access',large)).status,413);
 assert.equal(calls.length,5);
});

test('stage budget permits normal navigation but bounds credential attempts and resets after a minute',async t=>{
 let clock=1000;
 const app=createRussianStageApp({pool:{query:async()=>({rows:[]})},auth:{},registration:{},stageKey:key,allowedEmail:email,now:()=>clock});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));
 const request=async(path,body)=>{const r=await fetch('http://127.0.0.1:'+server.address().port+path,{method:body?'POST':'GET',headers:{'x-sb78-stage-key':key,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();return {status:r.status,retry:r.headers.get('retry-after'),data};};
 for(let i=0;i<12;i++)assert.equal((await request('/auth/register',{email:'wrong@example.test'})).status,403);
 assert.equal((await request('/auth/register',{email:'wrong@example.test'})).status,429);
 for(let i=0;i<107;i++)assert.equal((await request('/health')).status,200);
 const denied=await request('/health');assert.equal(denied.status,429);assert.equal(denied.retry,'60');
 clock+=60000;assert.equal((await request('/health')).status,200);assert.equal((await request('/auth/register',{email:'wrong@example.test'})).status,403);
});
