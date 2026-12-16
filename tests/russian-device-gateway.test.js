import test from 'node:test';
import assert from 'node:assert/strict';
import {request} from 'node:http';
import {createRussianUiGateway} from '../server/russian-ui-gateway.js';
import {deviceApiUrl,devicePublicImage,DEVICE_TEST_ORIGIN} from '../shared/russian-device-test.js';
test('only fixed HTTPS device API and dynamic public image paths are mapped',()=>{
 assert.equal(deviceApiUrl('/auth/login',true),DEVICE_TEST_ORIGIN+'/stage-api/auth/login');
 assert.equal(deviceApiUrl('/auth/login'),'/stage-api/auth/login');
 for(const p of ['https://evil.test','//evil.test','/../auth/login','/auth/login?x=1'])assert.throws(()=>deviceApiUrl(p,true));
 const img='/catalog-photos/asset-'+'a'.repeat(64)+'.webp';
 assert.equal(devicePublicImage(img,true),DEVICE_TEST_ORIGIN+img);
 assert.equal(devicePublicImage('/elite/home-hero.webp',true),'/elite/home-hero.webp');
 assert.equal(devicePublicImage(img),img);
});
test('VPN gateway requires proxy credential and exact WebView origin, not caller stage key',async()=>{
 const stageKey='a'.repeat(64),deviceProxyKey='b'.repeat(64),calls=[];
 assert.throws(()=>createRussianUiGateway({stageKey,deviceProxyKey:stageKey}));
 assert.throws(()=>createRussianUiGateway({stageKey,deviceProxyKey,dist:'dist'}));
 const app=createRussianUiGateway({stageKey,deviceProxyKey,fetchImpl:async(url,init)=>{calls.push({url,init});return url.includes('/catalog/photos/')?new Response(Buffer.from('fixture'),{headers:{'content-type':'image/webp'}}):new Response('{}',{headers:{'content-type':'application/json'}});}});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const headers={Host:'127.0.0.1:3015',Origin:'https://localhost','X-SB78-Device-Proxy-Key':deviceProxyKey,'X-SB78-UI':'1',Authorization:'Bearer fixture'};
 const send=(path,patch={},method='GET')=>new Promise((resolve,reject)=>{const req=request('http://127.0.0.1:'+server.address().port+path,{method,headers:{...headers,...patch}},res=>{res.resume();res.on('end',()=>resolve({status:res.statusCode,headers:res.headers}));});req.on('error',reject);req.end();});
 try{
  for(const patch of [{'X-SB78-Device-Proxy-Key':''},{Origin:'https://evil.test'},{Origin:''},{Host:'device-test.sportbuddy78.pro'},{'X-SB78-Stage-Key':'fake'},{'X-Forwarded-For':'1.2.3.4'}])assert.equal((await send('/stage-api/profile/me',patch)).status,403);
  const pre=await send('/stage-api/profile/me',{'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization,x-sb78-ui'},'OPTIONS');
  assert.equal(pre.status,204);assert.equal(pre.headers['access-control-allow-origin'],'https://localhost');assert.equal(pre.headers['access-control-allow-credentials'],undefined);
  assert.equal((await send('/stage-api/profile/me',{'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'x-sb78-stage-key'},'OPTIONS')).status,403);
  assert.equal((await send('/stage-api/profile/me',{Authorization:''})).status,401);
  for(const path of ['/admin-stage-api/auth/session','/stage-api/admin/auth/session','/stage-api/premium/checkout-test','/stage-api/notifications/devices/register','/health','/index.html'])assert.equal((await send(path)).status,404);
  assert.equal((await send('/stage-api/profile/me?x=1')).status,403);
  assert.equal(calls.length,0);
  const ok=await send('/stage-api/profile/me',{'Sec-Fetch-Site':'cross-site'});assert.equal(ok.status,200);assert.equal(ok.headers['access-control-allow-origin'],'https://localhost');
  assert.deepEqual(calls[0].init.headers,{'X-SB78-Stage-Key':stageKey,Authorization:'Bearer fixture'});assert.equal(calls[0].url,'http://127.0.0.1:3011/profile/me');
  const img='/catalog-photos/asset-'+'c'.repeat(64)+'.webp';
  assert.equal((await send(img,{Origin:'https://evil.test'})).status,403);
  assert.equal((await send(img,{'X-SB78-Device-Proxy-Key':''})).status,403);
  const photo=await send(img,{Origin:''});assert.equal(photo.status,200);assert.equal(photo.headers['cross-origin-resource-policy'],'cross-origin');assert.deepEqual(calls[1].init.headers,{'X-SB78-Stage-Key':stageKey});
  assert.equal((await send('/catalog-photos/asset-'+'.'.repeat(64)+'.webp')).status,404);
  assert.equal(calls.length,2);
 }finally{await new Promise(r=>server.close(r));}
});
