import test from 'node:test';
import assert from 'node:assert/strict';
import {request} from 'node:http';
import {collectStageReadiness} from '../ops/russian-stage-readiness.mjs';
import {createRussianStageApp} from '../server/russian-stage-app.js';
import {createRussianAdminStageApp} from '../server/russian-admin-stage-app.js';
import {createRussianUiGateway} from '../server/russian-ui-gateway.js';
import {createRussianAdminUiGateway} from '../server/russian-admin-ui-gateway.js';

const userStageKey='a'.repeat(64),adminStageKey='b'.repeat(64);
const keys={userStageKey,adminStageKey};
const stubJson=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
function localRequest(port,url,init){
 const target=new URL(url);
 return new Promise((ok,bad)=>{
  const req=request({hostname:'127.0.0.1',port,path:target.pathname,method:init.method,headers:{...init.headers,Host:target.host},signal:init.signal},res=>{
   const chunks=[];res.on('data',x=>chunks.push(x));res.on('error',bad);
   res.on('end',()=>ok(new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers})));
  });
  req.on('error',bad);req.end(init.body);
 });
}
async function fixture(t,{omitRewards=false,omitReferrals=false}={}){
 const calls=[],ports={};
 const protectedService=new Proxy({},{
  get(_target,method){return async()=>{calls.push(String(method));throw Error('UNEXPECTED_PROTECTED_SERVICE_CALL');};}
 });
 const pool={query:async sql=>{
  assert.ok(['SELECT 1 FROM sb78.users LIMIT 1','SELECT 1 FROM sb78.registration_intents LIMIT 1'].includes(sql));
  return {rows:[]};
 }};
 const serviceOptions=names=>Object.fromEntries(names.split(' ').map(name=>[name,protectedService]));
 const makeFetch=async(url,init)=>{
  const target=new URL(url);assert.equal(target.hostname,'127.0.0.1');
  return localRequest(ports[target.port],url,init);
 };
 const servers=[
  [3011,createRussianStageApp({pool,allowedEmail:'synthetic@example.test',stageKey:userStageKey,
   ...serviceOptions('auth registration social images videos stories matches friends directChats trainings cityDirectory cityMeetings places sportId trainer trainerCatalog trainerBookings runs premium feedPartners business businessCrm businessLegal partnerCards partnerAds'),
   ...(!omitRewards?{rewards:protectedService}:{}),...(!omitReferrals?{referrals:protectedService}:{})})],
  [3012,createRussianAdminStageApp({stageKey:adminStageKey,...serviceOptions('auth verification moderation complaints analytics storageMonitoring systemDiagnostics partners partnerAds campaignImages campaignVideos places events business businessCrm premium finance ascent'),...(!omitRewards?{rewards:protectedService}:{}),...(!omitReferrals?{referrals:protectedService}:{})})],
  [3013,createRussianUiGateway({stageKey:userStageKey,fetchImpl:async()=>{calls.push('user_gateway_forward');throw Error('UNEXPECTED_UPSTREAM');}})],
  [3014,createRussianAdminUiGateway({stageKey:adminStageKey,fetchImpl:async()=>{calls.push('admin_gateway_forward');throw Error('UNEXPECTED_UPSTREAM');}})]
 ];
 for(const [port,app] of servers){
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));ports[port]=server.address().port;
  t.after(()=>new Promise(r=>server.close(r)));
 }
 return {fetchImpl:makeFetch,calls};
}
test('real stage APIs/gateways reject anonymous access on all required routes, without invoking protected services',async t=>{
 const f=await fixture(t);
 const result=await collectStageReadiness({...keys,fetchImpl:f.fetchImpl});
 assert.deepEqual(result.results.filter(x=>x.outcome!=='pass'),[]);
 assert.equal(result.routeChecksPassed,true);assert.equal(result.releaseReady,false);
 assert.equal(result.passed,result.total);assert.equal(result.total,160);
 assert.deepEqual(f.calls,[]);
 assert.ok(!JSON.stringify(result).includes(userStageKey));
 assert.ok(!JSON.stringify(result).includes(adminStageKey));
});
test('healthy services and allowlisted UI are insufficient when BOX handlers were not mounted',async t=>{
 const f=await fixture(t,{omitRewards:true});
 const result=await collectStageReadiness({...keys,fetchImpl:f.fetchImpl});
 assert.equal(result.routeChecksPassed,false);
 assert.equal(result.results.find(x=>x.service==='user_api'&&x.check==='box').outcome,'not_mounted');
 assert.equal(result.results.find(x=>x.service==='user_ui'&&x.check==='box').outcome,'pass');
 assert.equal(result.results.find(x=>x.service==='admin_api'&&x.check==='box_stock').outcome,'not_mounted');
 assert.deepEqual(f.calls,[]);
});
test('referral state can be mounted while registration-code actions and admin referrals are missing',async t=>{
 const f=await fixture(t,{omitReferrals:true});
 const r=await collectStageReadiness({...keys,fetchImpl:f.fetchImpl});
 assert.equal(r.routeChecksPassed,false);
 assert.equal(r.results.find(x=>x.service==='user_api'&&x.check==='referrals_state').outcome,'pass');
 for(const check of ['referrals_code','referrals_recheck','referrals_apply']){
  assert.equal(r.results.find(x=>x.service==='user_api'&&x.check===check).outcome,'not_mounted');
  assert.equal(r.results.find(x=>x.service==='user_ui'&&x.check===check).outcome,'pass');
 }
 for(const check of ['referrals_settings','referrals_applications','referrals_simulations']){
  assert.equal(r.results.find(x=>x.service==='admin_api'&&x.check===check).outcome,'not_mounted');
  assert.equal(r.results.find(x=>x.service==='admin_ui'&&x.check===check).outcome,'pass');
 }
 assert.deepEqual(f.calls,[]);
});
test('bad identity stops that service probe and secrets are never included in the report',async()=>{
 const calls=[];
 const r=await collectStageReadiness({...keys,fetchImpl:async(url,init)=>{
  calls.push([url,init]);return stubJson({status:'ok',production:true,echo:adminStageKey});
 }});
 assert.equal(r.routeChecksPassed,false);assert.equal(r.total,4);
 assert.ok(calls.every(([url])=>url.endsWith('/health')));
 assert.ok(!JSON.stringify(r).includes(adminStageKey));
 await assert.rejects(collectStageReadiness({userStageKey,adminStageKey:userStageKey,fetchImpl:()=>assert.fail()}),/KEYS_REQUIRED/);
});
