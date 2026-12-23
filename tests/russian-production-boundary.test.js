import test from 'node:test';
import assert from 'node:assert/strict';
import {request} from 'node:http';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createProductionBudget,productionClientAddress,PRODUCTION_ORIGIN,PRODUCTION_WEBVIEW_ORIGIN} from '../server/russian-production-policy.js';
import {createRussianProductionApi,createRussianStageApp} from '../server/russian-stage-app.js';
import {createRussianProductionGateway} from '../server/russian-production-gateway.js';
import {publicApiRoute,publicAssetUpstream} from '../server/russian-user-http-contract.js';

const key='a'.repeat(64),ingress='b'.repeat(64),stageKey='c'.repeat(64),uid='12345678-1234-1234-1234-123456789abc',email='fixture@example.test';
const internal={Host:'127.0.0.1:3021','X-SB78-Production-Key':key,'X-SB78-Client-IP':'192.0.2.1'};
const edge={Host:'127.0.0.1:3023','X-SB78-Ingress-Key':ingress,'X-SB78-Client-IP':'192.0.2.1','X-SB78-UI':'1'};
const post={'Content-Type':'application/json',Origin:PRODUCTION_ORIGIN};
const bearer={Authorization:'Bearer fixture'};
async function listen(t,app){const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));return server.address().port;}
function send(port,path,{method='GET',headers={},body,signal}={}){
 return new Promise((ok,bad)=>{const req=request({hostname:'127.0.0.1',port,path,method,headers,signal},res=>{const parts=[];res.on('data',x=>parts.push(x));res.on('end',()=>{const bytes=Buffer.concat(parts);ok({status:res.statusCode,headers:res.headers,bytes,json:()=>JSON.parse(bytes.toString())});});});req.on('error',bad);req.end(body);});
}
const payload=body=>JSON.stringify(body);
function dependencies(){
 const seen=[];
 const pool={query:async(sql,params)=>{seen.push(['db',sql,params]);return {rows:sql.includes('user_identities')?[]:[]};}};
 const auth={verifyUserToken:async()=>({provider:'supabase',providerUserId:uid,email}),verifyEmailTokenHash:async()=>{seen.push(['hash']);throw Error('UNEXPECTED_HASH');}};
 const registration={begin:async input=>{seen.push(['register',input.email]);return {status:'confirmation_required',intentId:uid};}};
 return {opts:{pool,auth,registration},seen};
}

test('trusted address canonicalization groups IPv6 and mapped IPv4 without accepting lists, zones or injected values',()=>{
 assert.equal(productionClientAddress('192.0.2.1'),'192.0.2.1');
 assert.equal(productionClientAddress('::ffff:192.0.2.1'),'192.0.2.1');
 assert.equal(productionClientAddress('2001:0db8:0:1:0:0:abcd:ef'),'2001:db8:0:1::/64');
 assert.equal(productionClientAddress('2001:db8:0:1::99'),'2001:db8:0:1::/64');
 for(const bad of ['127.0.0.1, 192.0.2.1','127.0.0.1:80','[::1]','fe80::1%eth0',' 192.0.2.1','192.0.02.1','example.test','',null])assert.equal(productionClientAddress(bad),null,String(bad));
});
test('credential budgets isolate email and IP, expire, and refuse unbounded key creation',()=>{
 let now=1000;const b=createProductionBudget({secret:key,now:()=>now});
 for(let i=0;i<4;i++)b.credential('/auth/register',email);
 assert.throws(()=>b.credential('/auth/register',email),{code:'PRODUCTION_RATE_LIMITED',retryAfter:900});
 b.credential('/auth/register','other@example.test');b.credential('/auth/login',email);
 for(let i=0;i<16;i++)b.request('2001:db8:0:1::'+(i+1).toString(16),'/auth/login');
 assert.throws(()=>b.request('2001:db8:0:1::ff','/auth/login'),{code:'PRODUCTION_RATE_LIMITED'});
 b.request('2001:db8:0:2::1','/auth/login');
 for(let i=0;i<180;i++)b.identity(uid);assert.throws(()=>b.identity(uid),{code:'PRODUCTION_RATE_LIMITED'});
 now+=15*60000;b.credential('/auth/register',email);b.identity(uid);b.request('2001:db8:0:1::1','/auth/login');
 const bounded=createProductionBudget({secret:key,maxKeys:2,now:()=>now});
 bounded.credential('/auth/login','a@example.test');bounded.credential('/auth/login','b@example.test');
 assert.throws(()=>bounded.credential('/auth/login','c@example.test'),{code:'PRODUCTION_RATE_LIMITED'});assert.equal(bounded.size(),2);
 now+=15*60000;bounded.credential('/auth/login','c@example.test');assert.equal(bounded.size(),1);
});
test('explicit candidate constructors fail on mixed scope, shared keys or test payment services',()=>{
 const {opts}=dependencies();
 assert.throws(()=>createRussianProductionApi({...opts,productionKey:key}),/PRODUCTION_CANDIDATE_CONFIG_REQUIRED/);
 for(const conflict of [{allowedEmail:email},{stageKey},{payments:{}},{businessPayments:{}}])assert.throws(()=>createRussianProductionApi({...opts,productionCandidate:true,productionKey:key,...conflict}),/PRODUCTION_CANDIDATE_CONFIG_REQUIRED/);
 assert.throws(()=>createRussianStageApp({...opts,stageKey,allowedEmail:email,productionCandidate:true}),/STAGE_CONFIG_REQUIRED/);
 assert.throws(()=>createRussianProductionGateway({productionCandidate:true,ingressKey:key,productionKey:key}),/PRODUCTION_KEYS_MUST_DIFFER/);
 assert.throws(()=>createRussianProductionGateway({productionCandidate:true,ingressKey:ingress,productionKey:'bad'}),/PRODUCTION_KEY_REQUIRED/);
 assert.throws(()=>createRussianProductionGateway({ingressKey:ingress,productionKey:key}),/PRODUCTION_CANDIDATE_CONFIG_REQUIRED/);
});
test('public API rejects direct access, spoofing, raw media, admin and test checkout before any service call',async t=>{
 const {opts,seen}=dependencies(),port=await listen(t,createRussianProductionApi({...opts,productionCandidate:true,productionKey:key}));
 for(const headers of [{},{...internal,'X-SB78-Production-Key':stageKey},{...internal,Host:'sportbuddy78.pro'},{...internal,Origin:PRODUCTION_ORIGIN},{...internal,'X-Forwarded-For':'192.0.2.9'},{...internal,'X-Real-IP':'192.0.2.9'},{...internal,'X-SB78-Client-IP':'192.0.2.1, 192.0.2.2'},{...internal,'X-SB78-Stage-Key':stageKey},{...internal,'X-SB78-Ingress-Key':ingress}]){
  const r=await send(port,'/auth/me',{headers});assert.equal(r.status,404);
 }
 for(const [method,path] of [['GET','/admin/auth/session'],['POST','/premium/checkout-test'],['POST','/business/reconcile-test'],['POST','/media/upload'],['GET','/media/123'],['GET','/auth/me?uid=other'],['GET','/auth//me']]){
  assert.equal((await send(port,path,{method,headers:internal})).status,404,path);
 }
 assert.equal((await send(port,'/auth/me',{headers:internal})).status,401);
 assert.equal((await send(port,'/checkout/start',{method:'POST',headers:{...internal,'Content-Type':'application/json'},body:'{}'})).status,401);
 const h=await send(port,'/health',{headers:internal});assert.equal(h.status,200);assert.deepEqual(h.json(),{status:'ok',scope:'russian-production-api-candidate',production:false,candidate:true});
 seen.length=0;
 const r=await send(port,'/auth/confirm',{method:'POST',headers:{...internal,'Content-Type':'application/json'},body:payload({email,intentId:uid,tokenHash:'x'.repeat(40)})});assert.equal(r.status,400);assert.equal(r.json().error,'PRODUCTION_OTP_ONLY');assert.deepEqual(seen,[]);
});
test('gateway permits exact web and app CORS, registration, and only the reviewed asset/API contract',async t=>{
 const calls=[],publicImage='/catalog-photos/asset-'+'f'.repeat(64)+'.webp';
 const gateway=createRussianProductionGateway({productionCandidate:true,ingressKey:ingress,productionKey:key,fetchImpl:async(url,init)=>{
  calls.push({url,init});
  if(url.includes('/catalog/photos/'))return new Response('asset',{headers:{'Content-Type':'image/webp'}});
  return new Response('{"status":"confirmation_required"}',{status:202,headers:{'Content-Type':'application/json'}});
 }});
 const port=await listen(t,gateway);
 for(const headers of [{...edge,'X-SB78-Ingress-Key':stageKey},{...edge,Host:'sportbuddy78.pro'},{...edge,'X-Forwarded-For':'192.0.2.77'},{...edge,'X-SB78-Production-Key':key},{...edge,'X-SB78-Stage-Key':stageKey}]){
  assert.equal((await send(port,'/api/auth/me',{headers})).status,404);
 }
 for(const [method,path] of [['POST','/api/premium/checkout-test'],['POST','/api/business/reconcile-test'],['GET','/api/referrals/simulations'],['POST','/api/media/upload'],['GET','/api/admin/auth/session'],['GET','/api/health'],['GET','/stage-api/auth/me'],['GET','/api/auth/me?uid=other']]){
  assert.equal((await send(port,path,{method,headers:{...edge,...post,...bearer}})).status,404,path);
 }
 assert.equal((await send(port,'/api/auth/register',{method:'POST',headers:{...edge,'Content-Type':'application/json'},body:'{}'})).status,403);
 assert.equal((await send(port,'/api/auth/register',{method:'POST',headers:{...edge,...post,Origin:'https://evil.test'},body:'{}'})).status,403);
 assert.equal((await send(port,'/api/auth/me',{headers:edge})).status,401);
 assert.equal((await send(port,'/api/business/applications',{headers:edge})).status,401);
 assert.equal((await send(port,'/api/business/applications',{method:'POST',headers:{...edge,...post},body:'{}'})).status,401);
 assert.equal((await send(port,'/api/partners/applications/list',{method:'POST',headers:{...edge,...post,...bearer},body:'{}'})).status,404);
 assert.equal((await send(port,'/api/checkout/start',{method:'POST',headers:{...edge,...post},body:'{}'})).status,401);
 assert.equal(calls.length,0);
 const pre=await send(port,'/api/auth/register',{method:'OPTIONS',headers:{...edge,Origin:PRODUCTION_WEBVIEW_ORIGIN,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type,x-sb78-ui'}});
 assert.equal(pre.status,204);assert.equal(pre.headers['access-control-allow-origin'],PRODUCTION_WEBVIEW_ORIGIN);assert.equal(pre.headers['access-control-allow-credentials'],undefined);
 const denied=await send(port,'/api/auth/register',{method:'OPTIONS',headers:{...edge,Origin:PRODUCTION_WEBVIEW_ORIGIN,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'x-sb78-production-key'}});
 assert.equal(denied.status,403);assert.equal(calls.length,0);
 for(const origin of [PRODUCTION_ORIGIN,PRODUCTION_WEBVIEW_ORIGIN]){
  const r=await send(port,'/api/auth/register',{method:'POST',headers:{...edge,...post,Origin:origin,Cookie:'sensitive=discard'},body:'{"email":"fixture@example.test"}'});
  assert.equal(r.status,202);assert.equal(r.headers['access-control-allow-origin'],origin===PRODUCTION_WEBVIEW_ORIGIN?origin:undefined);
  const c=calls.at(-1);assert.equal(c.url,'http://127.0.0.1:3021/auth/register');assert.equal(c.init.redirect,'error');assert.equal(c.init.headers['X-SB78-Production-Key'],key);assert.equal(c.init.headers['X-SB78-Client-IP'],'192.0.2.1');assert.equal(c.init.headers.Cookie,undefined);assert.equal(c.init.headers.Origin,undefined);assert.equal(c.init.headers['X-SB78-Ingress-Key'],undefined);
 }
 const asset=await send(port,publicImage,{headers:{...edge,Origin:PRODUCTION_WEBVIEW_ORIGIN}});assert.equal(asset.status,200);assert.equal(asset.headers['cross-origin-resource-policy'],'cross-origin');assert.equal(calls.at(-1).url,'http://127.0.0.1:3021/catalog/photos/'+'f'.repeat(64));
 assert.equal(publicAssetUpstream('/campaign-images/fixture/'+'a'.repeat(64)+'.webp'),'/partners/campaign-images/fixture/'+'a'.repeat(64));
 assert.equal(publicApiRoute('/catalog/photos/'+'f'.repeat(64),'GET'),true);assert.equal(publicApiRoute('/media/upload','POST'),false);
});
test('production UI only serves a marked build; exact cross-site top-level invite navigation works, not cross-site API access',async t=>{
 const dist=await mkdtemp(join(tmpdir(),'sb78-prod-ui-'));t.after(()=>rm(dist,{recursive:true,force:true}));
 await writeFile(join(dist,'index.html'),'<!doctype html><title>Stage</title>');
 const opts={productionCandidate:true,ingressKey:ingress,productionKey:key,dist};
 assert.throws(()=>createRussianProductionGateway(opts),/PRODUCTION_UI_SCOPE_MISMATCH/);
 await writeFile(join(dist,'index.html'),'<!doctype html><meta name="sb78-build-scope" content="migrated-production"><title>Candidate</title>');
 const port=await listen(t,createRussianProductionGateway({...opts,fetchImpl:async()=>{throw Error('NO_UPSTREAM');}}));
 const nav={...edge,'Sec-Fetch-Site':'cross-site','Sec-Fetch-Mode':'navigate','Sec-Fetch-Dest':'document'};
 const r=await send(port,'/invite?ref=SB78R-0123456789ABCDEFABCD',{headers:nav});assert.equal(r.status,200);assert.match(r.bytes.toString(),/Candidate/);assert.equal(r.headers['referrer-policy'],'no-referrer');
 assert.equal((await send(port,'/invite?ref=SB78R-0123456789ABCDEFABCD&redirect=https://evil.test',{headers:nav})).status,404);
 assert.equal((await send(port,'/api/auth/me',{headers:{...nav,...bearer}})).status,403);
 assert.equal((await send(port,'/health',{headers:edge})).status,404);
});

test('gateway rejects unsupported and oversized requests, oversized replies and redirects; propagates only bounded retry advice',async t=>{
 let calls=0,nextResponse=()=>new Response('{}',{headers:{'Content-Type':'application/json'}});
 const port=await listen(t,createRussianProductionGateway({productionCandidate:true,ingressKey:ingress,productionKey:key,fetchImpl:async()=>{calls++;return nextResponse();}}));
 const headers={...edge,...post};
 assert.equal((await send(port,'/api/auth/register',{method:'POST',headers:{...headers,'Content-Type':'text/plain'},body:'x'})).status,415);assert.equal(calls,0);
 assert.equal((await send(port,'/api/auth/register',{method:'POST',headers,body:'x'.repeat(16*1024+1)})).status,413);assert.equal(calls,0);
 nextResponse=()=>new Response('{}',{status:302,headers:{'Content-Type':'application/json',Location:'https://evil.test'}});
 const redirect=await send(port,'/api/auth/register',{method:'POST',headers,body:'{}'});assert.equal(redirect.status,502);assert.equal(redirect.headers.location,undefined);
 nextResponse=()=>new Response('{}',{status:429,headers:{'Content-Type':'application/json','Retry-After':'42','Set-Cookie':'private=absent'}});
 const retry=await send(port,'/api/auth/register',{method:'POST',headers,body:'{}'});assert.equal(retry.status,429);assert.equal(retry.headers['retry-after'],'42');assert.equal(retry.headers['set-cookie'],undefined);
 nextResponse=()=>new Response('x',{headers:{'Content-Type':'application/json','Content-Length':String(8*1024*1024+1)}});
 const over=await send(port,'/api/auth/register',{method:'POST',headers,body:'{}'});assert.equal(over.status,503);
});

test('public logout requires the caller token, ignores attempts to select another account or scope',async t=>{
 const {opts,seen}=dependencies();
 opts.auth.signOutCurrent=async token=>{seen.push(token);};
 const port=await listen(t,createRussianProductionApi({...opts,productionCandidate:true,productionKey:key}));
 const headers={...internal,'Content-Type':'application/json'};
 const body=payload({scope:'global',uid:'other'});
 assert.ok(publicApiRoute('/auth/logout','POST'));
 assert.equal((await send(port,'/auth/logout',{method:'POST',headers,body})).status,401);
 const r=await send(port,'/auth/logout',{method:'POST',headers:{...headers,...bearer},body});
 assert.equal(r.status,200);assert.deepEqual(r.json(),{signedOut:true});assert.deepEqual(seen,['fixture']);
});

test('recovery hides delivery outcomes, throttles sends and checks linked account before reset',async t=>{
 const {opts,seen}=dependencies();
 opts.auth.requestRecovery=async address=>{seen.push(address);if(address!==email)throw Error('unknown');};
 opts.auth.resetPassword=async(address,otp,password,authorize)=>{
  await authorize({provider:'supabase',providerUserId:uid,email:address});
  seen.push('changed');
 };
 opts.pool.query=async(sql,params)=>({rows:params[1]===uid?[{id:uid,status:'active'}]:[]});
 const port=await listen(t,createRussianProductionApi({...opts,productionCandidate:true,productionKey:key}));
 const postAuth=(path,value)=>send(port,'/auth/'+path,{method:'POST',headers:{...internal,'Content-Type':'application/json'},body:payload(value)});
 for(const address of [email,'unknown@example.test']){
  const r=await postAuth('recover',{email:address});
  assert.equal(r.status,202);assert.deepEqual(r.json(),{accepted:true});
 }
 assert.equal((await postAuth('recover',{email:email.toUpperCase()})).status,429);
 assert.equal((await postAuth('reset',{email,tokenHash:'x'.repeat(64)})).status,400);
 const reset=await postAuth('reset',{email,otp:'123456',password:'Example1'});
 assert.equal(reset.status,200);assert.deepEqual(reset.json(),{changed:true});
 assert.deepEqual(seen,[email,'unknown@example.test','changed']);
});
test('recovery limits are per recipient and independent of regular login',()=>{
 let now=0;const b=createProductionBudget({secret:key,now:()=>now});
 for(let i=0;i<4;i++){b.credential('/auth/recover',email);now+=60000;}
 assert.throws(()=>b.credential('/auth/recover',email),{status:429});
 for(let i=0;i<6;i++)b.credential('/auth/reset',email);
 assert.throws(()=>b.credential('/auth/reset',email),{status:429});
 b.credential('/auth/login',email);b.credential('/auth/recover','other@example.test');
});

test('public poster bursts do not occupy large-media slots, while the global small-image cap remains bounded',async t=>{
 const pending=[];
 const gateway=createRussianProductionGateway({productionCandidate:true,ingressKey:ingress,productionKey:key,fetchImpl:async(url)=>{
  if(url.includes('/catalog/photos/'))return await new Promise(resolve=>pending.push(()=>resolve(new Response('asset',{headers:{'Content-Type':'image/webp'}}))));
  return new Response('{}',{headers:{'Content-Type':'application/json'}});
 }});
 const port=await listen(t,gateway);
 const waitFor=async n=>{for(let i=0;i<200&&pending.length<n;i++)await new Promise(r=>setTimeout(r,5));assert.equal(pending.length,n);};
 const image=i=>'/catalog-photos/asset-'+i.toString(16).padStart(64,'0')+'.webp';
 const requests=[];
 try{
  // Browser loads six catalogue posters at once, from each of two clients.
  for(let i=0;i<12;i++)requests.push(send(port,image(i),{headers:{...edge,'X-SB78-Client-IP':i<6?'192.0.2.1':'192.0.2.2'}}));
  await waitFor(12);
  const retry=await send(port,image(12),{headers:{...edge,'X-SB78-Client-IP':'192.0.2.3'}});
  assert.equal(retry.status,429);
  // Normal API and expensive upload remain independent of small-image slots.
  const offer=await send(port,'/api/auth/offer',{headers:edge});assert.equal(offer.status,200);
  assert.equal((await send(port,'/api/images/upload/avatar',{method:'POST',headers:{...edge,...bearer,Origin:PRODUCTION_ORIGIN,'Content-Type':'image/jpeg'},body:'fixture'})).status,200);
 }finally{for(const release of pending)release();await Promise.all(requests);}
 assert.ok((await Promise.all(requests)).every(r=>r.status===200));
 const again=send(port,image(13),{headers:edge});await waitFor(13);pending.at(-1)();assert.equal((await again).status,200);
});
