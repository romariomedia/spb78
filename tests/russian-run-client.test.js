import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/services/russianRuns.ts'],bundle:true,write:false,format:'esm',platform:'node',plugins:[{name:'run-io',setup(b){
 b.onResolve({filter:/^\.\.\/lib\/(runTracking|runSyncQueue)$/},a=>({path:a.path,namespace:'fixture'}));
 b.onLoad({filter:/.*/,namespace:'fixture'},a=>({loader:'js',contents:a.path.endsWith('runTracking')?
 'export const MAX_LOCAL_GPS_HISTORY=60,gpsActivityOf=r=>r.activity||"run",limitPersonalHistory=r=>r;export const readPersonalRuns=k=>globalThis.__runFixture.history.get(k)||[];export const replacePersonalRuns=(k,v)=>(globalThis.__runFixture.history.set(k,v),true);export const deletePersonalRun=(k,id)=>replacePersonalRuns(k,readPersonalRuns(k).filter(r=>r.id!==id));export const savePersonalRun=(k,r)=>replacePersonalRuns(k,[...readPersonalRuns(k).filter(x=>x.id!==r.id),r]);':
 'export const runSyncEnabled=k=>globalThis.__runFixture.consent.has(k);export const readRunOperations=async k=>[...(globalThis.__runFixture.queue.get(k)||[])];export const completeRunOperation=async op=>{const rows=globalThis.__runFixture.queue.get(op.uid)||[];if(!rows.some(x=>x.nonce===op.nonce))return false;globalThis.__runFixture.queue.set(op.uid,rows.filter(x=>x.nonce!==op.nonce));return true;};'
 }));
}}]});
const {createRussianRunClient,russianRunStorageKey}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
const uid='runner',key=russianRunStorageKey(uid);
const point={lat:59.94,lng:30.3,accuracy:3,at:1000,segment:1};
const run={id:'a',endedAt:2000,meters:20,durationMs:1000,points:[point],early:false,activity:'run',syncState:'pending'};
const summary={id:'a',startedAt:1000,endedAt:2000,meters:10,durationMs:1000,elapsedMs:1000,pointCount:1,breaks:0,early:false,validation:'gps_plausibility',rankingEligible:false};
function fixture(){
 const history=new Map([[key,[run]],[uid,[{...run,id:'legacy'}]]]),queue=new Map([[key,[{uid:key,id:'a',nonce:'upload',kind:'save',run}]]]),consent=new Set([key]);
 globalThis.__runFixture={history,queue,consent};return globalThis.__runFixture;
}
test('isolated RUN adapter sends only opted-in new identity history and merges server result',async()=>{
 const state=fixture(),calls=[];
 const client=createRussianRunClient({session:async()=>({uid,accessToken:'stage-token',sessionId:'login-1'}),online:()=>true,request:async(path,init)=>{
  assert.equal(path,'/run/personal');assert.equal(init.headers.Authorization,'Bearer stage-token');assert.equal(init.redirect,'error');
  const body=JSON.parse(init.body);calls.push(body);
  assert.equal('uid' in body,false);assert.equal('meters' in body,false);
  return body.action==='save'?json({run:summary,created:true}):json({runs:[summary],deletedIds:[],nextCursor:null});
 }});
 assert.equal(client.storageKey(uid),key);assert.notEqual(key,uid);
 const result=await client.syncPersonalRuns(uid);
 assert.equal(result.pending,0);assert.equal(result.changed,true);assert.equal(state.history.get(key)[0].meters,10);
 assert.equal(state.history.get(uid)[0].id,'legacy');assert.deepEqual(calls.map(b=>b.action),['save','list']);
});
test('offline and opt-out never upload, and RUN_DELETED clears the queued local run',async()=>{
 const state=fixture();let calls=0;
 const client=createRussianRunClient({session:async()=>({uid,accessToken:'token',sessionId:'login-1'}),online:()=>false,request:async()=>{calls++;throw Error('unexpected');}});
 assert.equal((await client.syncPersonalRuns(uid)).pending,1);assert.equal(calls,0);
 state.consent.clear();await client.syncPersonalRuns(uid);assert.equal(calls,0);
 state.consent.add(key);
 const online=createRussianRunClient({session:async()=>({uid,accessToken:'token',sessionId:'login-1'}),online:()=>true,request:async(path,init)=>JSON.parse(init.body).action==='save'?json({error:'RUN_DELETED'},410):json({runs:[],deletedIds:['a'],nextCursor:null})});
 const result=await online.syncPersonalRuns(uid);assert.equal(result.pending,0);assert.deepEqual(state.history.get(key),[]);
});
test('late response after account switch or same-account relogin does not update history',async()=>{
 const state=fixture();let current={uid,accessToken:'token',sessionId:'login-1'};
 const client=createRussianRunClient({session:async()=>current,online:()=>true,request:async()=>{current={...current,sessionId:'login-2'};return json({run:summary,created:true});}});
 const result=await client.syncPersonalRuns(uid);
 assert.equal(result.pending,1);assert.equal(state.history.get(key)[0].meters,20);assert.equal(state.queue.get(key).length,1);
 current={uid:'other',accessToken:'other-token',sessionId:'other-login'};
 await assert.rejects(client.loadRunTrack(uid,'a'),/Аккаунт изменился/);
});
test('ranking and track reject malformed responses; pending deletes remain queued on transport failure',async()=>{
 const state=fixture();
 const client=createRussianRunClient({session:async()=>({uid,accessToken:'token',sessionId:'login-1'}),online:()=>true,request:async()=>json({run:{id:'other'}})});
 await assert.rejects(client.loadRunTrack(uid,'a'),/некорректную пробежку/);
 await assert.rejects(client.loadCourseRanking(uid,'course','v1'),/некорректный рейтинг/);
 state.queue.set(key,[{uid:key,id:'a',nonce:'delete',kind:'delete'}]);
 const result=await client.syncPersonalRuns(uid);
 assert.equal(result.pending,1);assert.equal(state.queue.get(key)[0].kind,'delete');
});
