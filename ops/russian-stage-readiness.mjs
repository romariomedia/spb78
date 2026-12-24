#!/usr/bin/env node
// Operator-only stage route inventory. Fixed loopback destinations; no session
// tokens, personal records, login/OTP, GPS, purchases, BOX opens or mutations.
import {resolve} from 'node:path';

const services=Object.freeze({
 user_api:{port:3011,stage:'russian-auth',key:'user',header:'X-SB78-Stage-Key'},
 admin_api:{port:3012,stage:'russian-admin',key:'admin',header:'X-SB78-Admin-Stage-Key'},
 user_ui:{port:3013,stage:'russian-user-ui',prefix:'/stage-api',header:'X-SB78-UI'},
 admin_ui:{port:3014,stage:'russian-admin-ui',prefix:'/admin-stage-api',header:'X-SB78-Admin-UI'}
});
const routes=Object.freeze({
 user:[
  ['account','GET','/auth/me'],['profile','GET','/profile/me'],
  ['profile_images','GET','/images/profile'],['feed','POST','/feed/list'],
  ['feed_video','GET','/videos/read/00000000-0000-0000-0000-000000000000'],
  ['stories','GET','/stories/list'],['discovery','POST','/profiles/discover'],
  ['nearby','POST','/profiles/nearby'],['matches','GET','/matches/state'],
  ['invitations','GET','/matches/invitations'],['friends','GET','/friends/list'],
  ['direct_chat','GET','/chats/direct/list'],['notifications','GET','/notifications/list'],
  ['notification_settings','GET','/notifications/settings'],
  ['trainings','POST','/trainings/list'],['training_chat','POST','/trainings/inbox'],
  ['training_credits','GET','/trainings/weekly-credits'],['city','POST','/city/catalog'],
  ['city_meetings','POST','/city/meetings/list'],['places','POST','/places/list'],
  ['sport_id','GET','/sport-id/state'],['ascent_claim','POST','/sport-id/ascent/claim'],['trainer_catalog','POST','/sport-id/trainers'],
  ['trainer_cabinet','GET','/sport-id/trainer'],['trainer_bookings','POST','/sport-id/trainer/bookings/list'],
  ['run','GET','/run/courses'],['premium','GET','/premium/state'],
  ['box','GET','/rewards/state'],['promos','GET','/rewards/promos'],
  ['partners_feed','GET','/partners/feed'],['business','GET','/business/state'],
  ['business_crm','POST','/business/dashboard'],['business_legal','GET','/business/legal-profile'],
  ['partner_cards','GET','/business/cards'],['partner_ads','GET','/business/ad-requests'],
  ['partner_box_analytics','POST','/rewards/partner-analytics'],
  ['referrals_state','GET','/referrals/state'],['referrals_code','POST','/referrals/code'],['referrals_recheck','POST','/referrals/recheck'],['referrals_apply','POST','/referrals/apply']
 ],
 admin:[
  ['admin_session','GET','/auth/session'],['verification','POST','/verification/list'],
  ['moderation','POST','/moderation/users'],['reports','POST','/reports/list'],
  ['analytics','GET','/analytics/dashboard'],['storage','GET','/storage/dashboard'],
  ['diagnostics','GET','/diagnostics/dashboard'],['partners','POST','/partners/list'],
  ['partner_ads','POST','/partners/ad-requests/list'],['campaign_images','POST','/partners/campaign-images/list'],
  ['campaign_videos','POST','/partners/campaign-videos/list'],['places','POST','/places/list'],
  ['events','POST','/events/list'],['business','GET','/business/settings'],
  ['business_crm','POST','/business/crm'],['premium','GET','/premium/prices'],
  ['rewards','GET','/rewards/state'],['ascent_state','GET','/ascent/state'],['ascent_list','POST','/ascent/list'],['ascent_settings','POST','/ascent/settings'],['ascent_merch','POST','/ascent/merch'],['box_stock','POST','/rewards/stock/list'],
  ['box_fulfillment','POST','/rewards/fulfillment/list'],['box_partner_quality','POST','/rewards/partner-quality/list'],
  ['training_integrity','POST','/rewards/integrity/list'],['finance','POST','/finance/dashboard'],
  ['referrals_settings','GET','/referrals/settings'],['referrals_applications','POST','/referrals/applications'],['referrals_simulations','GET','/referrals/simulations']
 ]
});
const keyValid=k=>typeof k==='string'&&/^[a-f0-9]{64}$/.test(k);
const fail=code=>{throw Error(code);};

async function json(response){
 if(!response.body||!/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||'')){
  await response.body?.cancel().catch(()=>{});return null;
 }
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096)return null;chunks.push(Buffer.from(value));}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
 }catch{return null;}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export async function collectStageReadiness({userStageKey,adminStageKey,fetchImpl=fetch}={}){
 if(!keyValid(userStageKey)||!keyValid(adminStageKey)||userStageKey===adminStageKey)fail('STAGE_READINESS_KEYS_REQUIRED');
 const keys={user:userStageKey,admin:adminStageKey},results=[],healthy={};
 async function probe(service,id,method,path,expect,{credentials=true,extra={}}={}){
  const def=services[service];
  const headers={...(def.key&&credentials?{[def.header]:keys[def.key]}:{}),
   ...(def.prefix?{[def.header]:'1'}:{}),...(method==='POST'?{'Content-Type':'application/json'}:{}),...extra};
  let status=null,body=null;
  try{
   const r=await fetchImpl('http://127.0.0.1:'+def.port+path,{method,headers,
    ...(method==='POST'?{body:'{}'}:{}),signal:AbortSignal.timeout(2500),redirect:'error',cache:'no-store'});
   status=r.status;body=await json(r);
  }catch{}
  const passed=expect==='health'?status===200&&body?.status==='ok'&&body?.stage===def.stage&&body?.production===false:
   status===expect.status&&body?.error===expect.error;
  const outcome=passed?'pass':status===null?'unreachable':status===429?'rate_limited':status===404&&expect.status===401&&body?.error==='NOT_FOUND'?'not_mounted':'unexpected';
  results.push({service,check:id,outcome,status});return passed;
 }
 const notFound={status:404,error:'NOT_FOUND'};
 const denied={user:{status:401,error:'STAGE_AUTH_REQUIRED'},admin:{status:401,error:'ADMIN_ACCESS_DENIED'}};
 for(const service of Object.keys(services)){
  healthy[service]=await probe(service,'health','GET','/health','health');
 }
 // Referral POST probes intentionally carry only {} and no bearer. A
 // mounted route must deny anonymous access before invoking any service.
 // Do not probe a service that failed identity/health. In particular do not
 // make feature requests against an unexpected process occupying a port.
 for(const scope of ['user','admin']){
  const api=scope+'_api',ui=scope+'_ui',def=services[api],gateway=services[ui];
  if(healthy[api]){
   await probe(api,'operator_key_required','GET','/health',notFound,{credentials:false});
   await probe(api,'other_stage_key_denied','GET','/health',notFound,{credentials:false,extra:{[def.header]:keys[scope==='user'?'admin':'user']}});
   await probe(api,'origin_denied','GET','/health',{status:403,error:scope==='user'?'STAGE_LOCAL_ONLY':'ADMIN_STAGE_LOCAL_ONLY'},{extra:{Origin:'https://invalid.example'}});
  }
  for(const [id,method,path] of routes[scope]){
   if(healthy[api])await probe(api,id,method,path,denied[scope]);
   if(healthy[ui])await probe(ui,id,method,gateway.prefix+path,denied[scope]);
  }
  if(healthy[ui]){
   const localOnly={status:403,error:scope==='user'?'STAGE_UI_LOCAL_ONLY':'ADMIN_UI_LOCAL_ONLY'};
   await probe(ui,'foreign_origin_denied','GET','/health',localOnly,{extra:{Origin:'https://invalid.example'}});
   await probe(ui,'caller_key_denied','GET',gateway.prefix+(scope==='user'?'/auth/me':'/auth/session'),localOnly,{extra:{[def.header]:'invalid-test-marker'}});
   await probe(ui,'other_api_denied','GET',gateway.prefix+(scope==='user'?'/auth/session':'/auth/me'),notFound);
   await probe(ui,'arbitrary_route_denied','GET',gateway.prefix+'/__sb78_readiness_probe__',notFound);
   // No bearer and no real payment payload; a 401 instead of 404 is a failure
   // because checkout must not be in the browser allowlist in this stage.
   for(const path of ['/premium/checkout-test','/business/checkout-test'])await probe(ui,'checkout_denied'+path,'POST',gateway.prefix+path,notFound);
  }
 }
 const passed=results.filter(x=>x.outcome==='pass').length;
 return {scope:'private_stage_anonymous_route_checks',routeChecksPassed:passed===results.length&&Object.values(healthy).every(Boolean),
  passed,total:results.length,results,releaseReady:false};
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(import.meta.filename)){
 try{
  if(process.argv.length!==3||process.argv[2]!=='--check')fail('STAGE_READINESS_USAGE');
  const result=await collectStageReadiness({userStageKey:process.env.SB_STAGE_OPERATOR_KEY,adminStageKey:process.env.SB_ADMIN_STAGE_KEY});
  console.log(JSON.stringify(result,null,2));
  if(!result.routeChecksPassed)process.exitCode=1;
 }catch(error){
  console.error(['STAGE_READINESS_USAGE','STAGE_READINESS_KEYS_REQUIRED'].includes(error?.message)?error.message:'STAGE_READINESS_FAILED');
  process.exitCode=2;
 }
}
