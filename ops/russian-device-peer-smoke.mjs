#!/usr/bin/env node
// Run from the approved VPN peer, not the VPS. No user credentials.
import {DEVICE_TEST_ORIGIN,DEVICE_WEBVIEW_ORIGIN} from '../shared/russian-device-test.js';
import {resolve} from 'node:path';
export async function devicePeerSmoke(fetchImpl=fetch){
 const cases=[
  {name:'cors',path:'/stage-api/profile/me',method:'OPTIONS',headers:{Origin:DEVICE_WEBVIEW_ORIGIN,'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization,x-sb78-ui'},expected:204,cors:true},
  {name:'anonymous',path:'/stage-api/profile/me',headers:{Origin:DEVICE_WEBVIEW_ORIGIN,'X-SB78-UI':'1'},expected:401,cors:true},
  {name:'wrong-origin',path:'/stage-api/profile/me',headers:{Origin:'https://invalid.example','X-SB78-UI':'1'},expected:403},
  {name:'admin',path:'/stage-api/admin/auth/session',headers:{Origin:DEVICE_WEBVIEW_ORIGIN,'X-SB78-UI':'1'},expected:404,cors:true},
  {name:'payment',path:'/stage-api/premium/checkout-test',method:'POST',headers:{Origin:DEVICE_WEBVIEW_ORIGIN,'X-SB78-UI':'1','Content-Type':'application/json'},body:'{}',expected:404,cors:true},
  {name:'push-register',path:'/stage-api/notifications/devices/register',method:'POST',headers:{Origin:DEVICE_WEBVIEW_ORIGIN,'X-SB78-UI':'1','Content-Type':'application/json'},body:'{}',expected:404,cors:true},
  {name:'stage-key-injection',path:'/stage-api/profile/me',headers:{Origin:DEVICE_WEBVIEW_ORIGIN,'X-SB78-UI':'1','X-SB78-Stage-Key':'invalid'},expected:401,cors:true},
  {name:'no-html',path:'/',headers:{},expected:404}
 ];
 const checks=[];
 for(const c of cases){try{
  const res=await fetchImpl(DEVICE_TEST_ORIGIN+c.path,{method:c.method??'GET',headers:c.headers,body:c.body,redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(7000)});
  const cors=res.headers.get('access-control-allow-origin');
  const ok=res.status===c.expected&&(c.cors?cors===DEVICE_WEBVIEW_ORIGIN:cors===null)&&res.headers.get('access-control-allow-credentials')===null;
  await res.body?.cancel().catch(()=>{});checks.push({name:c.name,status:res.status,ok});
 }catch{checks.push({name:c.name,status:null,ok:false});}}
 return {checks,passed:checks.every(x=>x.ok),publicIsolationVerified:false,deviceLoginVerified:false};
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(import.meta.filename)){if(process.argv[2]!=='--vpn-peer'||process.argv.length!==3){console.error('EXPLICIT_VPN_PEER_REQUIRED');process.exitCode=1;}else{const r=await devicePeerSmoke();console.log(JSON.stringify(r,null,2));if(!r.passed)process.exitCode=2;}}
