import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
const b=await build({stdin:{contents:"export {limitDeviceTransport} from './src/stage/deviceTransport';",resolveDir:process.cwd()},bundle:true,format:'esm',platform:'node',write:false});
const {limitDeviceTransport}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('device transport bounds parallel requests, aborts queued jobs and never retries mutations',async()=>{
 const started=[],releases=[];
 let active=0,peak=0;
 const send=(path,init)=>new Promise((resolve,reject)=>{
  started.push(path);active++;peak=Math.max(peak,active);
  releases.push(()=>{active--;path==='/mutation'?reject(new TypeError('network')):resolve(new Response('{}'));});
 });
 const request=limitDeviceTransport(send,2,4);
 const a=request('/a',{}),b=request('/b',{});
 const controller=new AbortController();
 const cancelled=request('/cancelled',{signal:controller.signal});
 const cancellation=assert.rejects(cancelled,{name:'AbortError'});
 const mutation=request('/mutation',{method:'POST'});
 const rejected=assert.rejects(mutation,TypeError);
 await tick();assert.deepEqual(started,['/a','/b']);
 controller.abort();await cancellation;
 releases.shift()();await a;await tick();
 assert.deepEqual(started,['/a','/b','/mutation']);assert.equal(peak,2);
 releases.shift()();await b;
 releases.shift()();await rejected;await tick();
 assert.deepEqual(started,['/a','/b','/mutation']);
});
test('queue capacity is bounded and pre-aborted requests are not sent',async()=>{
 let release;
 const request=limitDeviceTransport(()=>new Promise(resolve=>{release=resolve;}),1,1);
 const first=request('/a',{});const ctrl=new AbortController();
 const second=request('/b',{signal:ctrl.signal});const cancel=assert.rejects(second,{name:'AbortError'});
 await assert.rejects(request('/overflow',{}),/Много запросов/);
 ctrl.abort();await cancel;await tick();release(new Response('{}'));await first;
 await assert.rejects(request('/aborted',{signal:ctrl.signal}),{name:'AbortError'});
});
test('isolated event feed is keyed and loaded by the current account city',()=>{
 const source=readFileSync(new URL('../src/stage/StageFeed.tsx',import.meta.url),'utf8');
 assert.ok(source.includes("city={cityFromRecord({locationName:account.city})}"));
 assert.ok(source.includes("key={account.city}"));
 assert.ok(source.includes("cityDirectory.list('event',city"));
 assert.ok(!source.includes("cityDirectory.list('event','spb'"));
});
