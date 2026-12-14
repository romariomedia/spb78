import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/services/russianNativeRun.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {createRussianNativeRunCoordinator}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const key='supabase:runner',uid='runner';
function fixture(){
 const storage=new Map(),calls=[];
 globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 let current={uid,sessionId:'login-1'};
 const points=[{lat:59.94,lng:30.3,accuracy:3,at:1000,segment:1},{lat:59.9401,lng:30.3,accuracy:3,at:5000,segment:1}];
 let snapshot={exists:true,runId:'draft',activity:'run',state:'recording',reason:'',segment:1,firstAt:1000,elapsedMs:4000,count:2,points,courseId:'fixture',courseRevision:'v1'};
 const bridge={stopOther:async opts=>{calls.push(['select',opts.keepUid]);},start:async opts=>{calls.push(['start',opts.uid]);return {accepted:true};},snapshot:async opts=>{calls.push(['snapshot',opts.uid]);return snapshot;},pause:async opts=>{calls.push(['pause',opts.uid]);snapshot={...snapshot,state:'paused'};return snapshot;},clear:async opts=>{calls.push(['clear',opts.uid]);}};
 const api=createRussianNativeRunCoordinator({bridge,session:async()=>current,now:()=>6000});
 return {storage,calls,bridge,api,change:s=>{current=s;},points};
}
test('recover pauses current namespaced journal, stores locally and never reads legacy draft',async()=>{
 const f=fixture();
 f.storage.set('sb78_personal_run_draft_v1:'+uid,'legacy-value');
 assert.equal(await f.api.activate(uid),key);
 const recovered=await f.api.recover(uid);
 assert.equal(recovered.status,'restored');assert.equal(recovered.draft.phase,'paused');
 assert.equal(recovered.draft.run.points.length,2);assert.ok(recovered.draft.run.meters>10);
 assert.equal(recovered.draft.run.rankingConsent,undefined);
 assert.ok(f.storage.has('sb78_personal_run_draft_v1:'+key));
 assert.equal(f.storage.get('sb78_personal_run_draft_v1:'+uid),'legacy-value');
 assert.deepEqual(f.calls,[['select',key],['snapshot',key],['pause',key]]);
});
test('recovery preserves another draft and does not erase native data',async()=>{
 const f=fixture();
 const draft={run:{id:'other',activity:'run',endedAt:5000,durationMs:4000,meters:11,points:f.points,early:false},phase:'result',updatedAt:6000};
 const storageKey='sb78_personal_run_draft_v1:'+key;f.storage.set(storageKey,JSON.stringify(draft));
 await f.api.activate(uid);assert.deepEqual(await f.api.recover(uid),{status:'conflict'});
 assert.equal(f.storage.get(storageKey),JSON.stringify(draft));
 assert.equal(f.calls.some(c=>c[0]==='clear'),false);
});
test('logout invalidates queued recording and same-account relogin invalidates old lease',async()=>{
 const f=fixture();await f.api.activate(uid);
 const start=f.api.start(uid,{runId:'draft',segment:1,firstAt:0,elapsedMs:0});
 const stop=f.api.deactivate();
 await assert.rejects(start,/Аккаунт изменился/);await stop;
 assert.equal(f.calls.some(c=>c[0]==='start'),false);
 assert.deepEqual(f.calls.at(-1),['select',undefined]);
 await f.api.activate(uid);f.change({uid,sessionId:'login-2'});
 await assert.rejects(f.api.recover(uid),/Аккаунт изменился/);
 assert.equal(f.storage.size,0);
});
test('a late native start is stopped if the login changed while the bridge was busy',async()=>{
 const f=fixture();
 f.bridge.start=async()=>{f.change({uid:'other',sessionId:'login-2'});return {accepted:true};};
 await f.api.activate(uid);
 await assert.rejects(f.api.start(uid,{runId:'draft',segment:1,firstAt:0,elapsedMs:0}),/Аккаунт изменился/);
 assert.deepEqual(f.calls.at(-1),['select',undefined]);
});
