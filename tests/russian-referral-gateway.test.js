import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {request} from 'node:http';
import {createRussianUiGateway} from '../server/russian-ui-gateway.js';
test('exact local invitation route loads isolated SPA without weakening host or cross-site restrictions',async()=>{
 const dist=await mkdtemp(join(tmpdir(),'sb78-referral-'));
 await writeFile(join(dist,'index.html'),'<!doctype html><title>private test fixture</title>');
 const app=createRussianUiGateway({dist,stageKey:'a'.repeat(64),fetchImpl:async()=>{throw Error('No upstream request permitted');}});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const send=(path,headers={})=>new Promise((resolve,reject)=>{const req=request({hostname:'127.0.0.1',port:server.address().port,path,headers:{Host:'127.0.0.1:3013',...headers}},res=>{const parts=[];res.on('data',x=>parts.push(x));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(parts).toString()}));});req.on('error',reject);req.end();});
 try{
  const path='/invite?ref=SB78R-0123456789ABCDEFABCD',r=await send(path);assert.equal(r.status,200);assert.match(r.body,/private test fixture/);assert.equal(r.headers['referrer-policy'],'no-referrer');assert.equal(r.headers['cache-control'],'no-store');
  assert.equal((await send(path,{Host:'sportbuddy78.pro'})).status,403);
  assert.equal((await send(path,{'Sec-Fetch-Site':'cross-site'})).status,403);
  assert.equal((await send(path,{'X-Forwarded-Host':'sportbuddy78.pro'})).status,403);
 }finally{await new Promise(resolve=>server.close(resolve));await rm(dist,{recursive:true,force:true});}
});
