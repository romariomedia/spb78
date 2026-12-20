import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/services/russianNativeLifecycle.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {createRussianNativeLifecycle}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
function fixture(available=true,initial=null){
 let account=initial,owner;const listeners=new Set(),calls=[];
 const auth={getAccount:()=>account,subscribe:f=>{listeners.add(f);return()=>listeners.delete(f);}};
 const bridge={async stopOther({keepUid}){owner=keepUid;calls.push(['stop',keepUid]);},async start(opts){assert.equal(opts.uid,owner);calls.push(['start',opts.uid]);return {accepted:true};},async snapshot(opts){assert.equal(opts.uid,owner);return {exists:false};},async pause(opts){assert.equal(opts.uid,owner);return {exists:false};},async clear(opts){assert.equal(opts.uid,owner);},async enableNotification(){return {granted:true};}};
 const lifecycle=createRussianNativeLifecycle({auth,bridge,available});
 const change=(uid,sessionId)=>{account=uid?{uid,sessionId,name:'Test',city:'spb'}:null;listeners.forEach(f=>f());};
 const settled=()=>new Promise(resolve=>{if(lifecycle.getSnapshot().status!=='pending')return resolve();const off=lifecycle.subscribe(()=>{if(lifecycle.getSnapshot().status!=='pending'){off();resolve();}});});
 return {lifecycle,bridge,calls,change,settled};
}
const options={uid:'supabase:runner',runId:'draft',segment:1,firstAt:0,elapsedMs:0};
test('no automatic start; scoped owner, logout and same UID relogin invalidate old driver',async()=>{
 const f=fixture();try{
 await f.settled();assert.deepEqual(f.calls,[['stop',undefined]]);
 f.change('runner','one');await f.settled();assert.equal(f.lifecycle.getSnapshot().status,'ready');
 const d=f.lifecycle.driver('supabase:runner:one','runner');await d.stopOther({keepUid:options.uid});assert.equal(f.calls.some(c=>c[0]==='start'),false);
 await assert.rejects(d.start({...options,uid:'legacy'}));await d.start(options);
 f.change(null);await assert.rejects(d.snapshot({uid:options.uid}));await f.settled();assert.deepEqual(f.calls.at(-1),['stop',undefined]);
 f.change('runner','two');await f.settled();await assert.rejects(d.start(options));assert.equal(f.calls.filter(c=>c[0]==='start').length,1);
 }finally{await f.lifecycle.dispose();}
});
test('late permission response and queued start cannot restart after logout',async()=>{
 const f=fixture();try{
 f.change('runner','one');await f.settled();const d=f.lifecycle.driver('supabase:runner:one','runner');
 let entered,release;const waiting=new Promise(r=>entered=r);f.bridge.enableNotification=()=>{entered();return new Promise(r=>release=r);};
 const pending=d.enableNotification();await waiting;f.change(null);await f.settled();release({granted:true});await assert.rejects(pending);await assert.rejects(d.start(options));assert.equal(f.calls.some(c=>c[0]==='start'),false);
 }finally{await f.lifecycle.dispose();}
});
test('failed native stop blocks recording until confirmed retry; web never touches bridge',async()=>{
 const f=fixture();try{
 await f.settled();const stop=f.bridge.stopOther;f.bridge.stopOther=async()=>{throw Error('offline bridge');};
 f.change('runner','one');await f.settled();assert.equal(f.lifecycle.getSnapshot().status,'error');const d=f.lifecycle.driver('supabase:runner:one','runner');await assert.rejects(d.start(options));f.bridge.stopOther=stop;f.lifecycle.retry();await f.settled();assert.equal(f.lifecycle.getSnapshot().status,'ready');
 }finally{await f.lifecycle.dispose();}
 const web=fixture(false);web.change('runner','one');assert.equal(web.lifecycle.getSnapshot().status,'unavailable');await web.lifecycle.dispose();assert.deepEqual(web.calls,[]);
});

test('cold restore keeps the verified owner recording without an initial stop-all',async()=>{
 const f=fixture(true,{uid:'runner',sessionId:'new',name:'Test',city:'spb'});
 await f.settled();assert.deepEqual(f.calls,[['stop','supabase:runner']]);
 f.change(null);await f.settled();assert.deepEqual(f.calls.at(-1),['stop',undefined]);
});
