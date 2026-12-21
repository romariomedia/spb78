import {randomBytes} from 'node:crypto';
import {resolve} from 'node:path';
import {bind,gateway} from './russian-public-runtime.mjs';
import {publicServices} from '../server/russian-public-services.js';
import {PRODUCTION_ORIGIN as site,PRODUCTION_WEBVIEW_ORIGIN as mobile} from '../server/russian-production-policy.js';

export async function smoke(env,dist,withNginx=false){
 const key=()=>randomBytes(32).toString('hex');
 const productionKey=key(),ingressKey=key();
 const service=await publicServices(env,productionKey);
 const close=[service.close];
 let step='BIND_API';
 try{
  close.unshift(await bind(service.app,'api'));
  step='BIND_GATEWAY';
  close.unshift(await bind(gateway(productionKey,ingressKey,dist),'gateway'));
  const client={'X-SB78-Client-IP':'127.0.0.1'};
  const ingress={...client,'X-SB78-Ingress-Key':ingressKey};
  const web={...ingress,'X-SB78-UI':'1',Origin:site};
  const android={...web,Origin:mobile};
  async function check(name,path,headers,status,port=3023,method='GET'){
   step=name;
   const r=await fetch('http://127.0.0.1:'+port+path,{headers,method,signal:AbortSignal.timeout(10000),redirect:'error'});
   if(r.status!==status)throw Error('HTTP_'+r.status);
   if(headers.Origin===mobile&&r.headers.get('access-control-allow-origin')!==mobile)throw Error('CORS');
   return r.text();
  }
  await check('API_PRIVATE','/health',{},404,3021);
  const api=JSON.parse(await check('API_HEALTH','/health',{...client,'X-SB78-Production-Key':productionKey},200,3021));
  if(!api.candidate||api.status!=='ok')throw Error('IDENTITY');
  await check('INGRESS_PRIVATE','/',{},404);
  const home=await check('HOME','/',ingress,200);
  if(!home.includes('content="migrated-production"'))throw Error('BUILD_MARKER');
  await check('FAVICON','/favicon.ico',ingress,200);
  await check('INVITE','/invite',ingress,200);
  await check('PREFLIGHT','/api/auth/offer',{...android,'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'x-sb78-ui'},204,3023,'OPTIONS');
  const paths=[];
  if(env.SB_PUSH_ENCRYPTION_KEY)paths.push('/notifications/devices/register','/notifications/devices/revoke');
  if(env.SB_ANALYTICS_EXCLUDE_EMAIL)paths.push('/analytics/pulse');
  for(const path of paths){
   await check('ANDROID_PREFLIGHT_'+path,'/api'+path,{...android,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type,authorization,x-sb78-ui'},204,3023,'OPTIONS');
   await check('AUTH_REQUIRED_'+path,path,{...client,'X-SB78-Production-Key':productionKey,'Content-Type':'application/json'},401,3021,'POST');
  }
  console.log('PROBE_PROTECTED_ROUTES',paths.length);
  const offer=JSON.parse(await check('WEB_OFFER','/api/auth/offer',web,200));
  const other=JSON.parse(await check('ANDROID_OFFER','/api/auth/offer',android,200));
  if(!Number.isInteger(offer.trialDays)||offer.goals?.length!==3||JSON.stringify(other)!==JSON.stringify(offer))throw Error('OFFER');
  const content=JSON.parse(await check('PRESENTATION','/api/presentation',web,200));
  if(!Array.isArray(content.items))throw Error('CONTENT');
  await check('SESSION_REQUIRED','/api/auth/me',web,401);
  await check('ADMIN_HIDDEN','/admin-stage-api/presentation',ingress,404);
  await check('STAGE_HIDDEN','/stage-api/presentation',ingress,404);
  await check('FOREIGN_ORIGIN','/api/auth/offer',{...web,Origin:'https://invalid.example'},403);
  if(withNginx){
   step='NGINX';
   await (await import('./sb78-nginx-probe.mjs')).probeNginx(ingressKey);
  }
  console.log('PUBLIC_PROBE_OK',JSON.stringify({trialDays:offer.trialDays,goals:offer.goals,items:content.items.length,pushConfigured:!!env.SB_PUSH_ENCRYPTION_KEY,analyticsConfigured:!!env.SB_ANALYTICS_EXCLUDE_EMAIL}));
 }catch(e){console.error('PROBE_STEP',step,/^HTTP_[0-9]{3}$/.test(e.message)?e.message:'FAILED');throw e;}
 finally{for(const stop of close)await stop();}
}
if(process.argv[1]&&resolve(process.argv[1])===import.meta.filename){
 if(process.argv[2]!=='--local-only')throw Error('LOCAL_ONLY_REQUIRED');
 smoke(process.env,resolve('dist-migrated-production'),process.argv[3]==='--nginx').then(()=>console.log('PROBE_CLOSED')).catch(e=>{
  console.error('PUBLIC_PROBE_FAILED',/^[A-Z_]{4,60}$/.test(e.code||'')?e.code:'CHECK_RUNTIME');process.exitCode=1;
 });
}
