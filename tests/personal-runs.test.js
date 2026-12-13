import test from 'node:test';
import assert from 'node:assert/strict';
import {validateRunTrace,distanceMeters,MAX_RUN_POINTS} from '../server/run-policy.js';
import {preparePersonalRun,splitRunTrace,nextRunRate,runAction,MAX_PERSONAL_RUNS} from '../server/personal-runs.js';
import {createRunHandler} from '../api/personal-runs.js';
import {RUN_RANKING_CONSENT_VERSION,RUN_SYNC_CONSENT_VERSION} from '../shared/run-limits.js';

const now=Date.UTC(2026,11,13,6);
const point=(m,seconds,segment=1,accuracy=3)=>({lat:59.94+m/111195,lng:30.3,accuracy,at:now-3600000+seconds*1000,segment});
const valid=[point(0,0),point(10,4),point(20,8),point(30,12)];
const body=(id='run-a',points=valid)=>({action:'save',id,points,early:false,consentVersion:RUN_SYNC_CONSENT_VERSION});
test('server derives distance and time from contiguous fixes, ignoring pauses and long gaps',()=>{
 const points=[...valid,point(200,40,2),point(210,44,2),point(400,120,2),point(410,124,2)];
 const r=validateRunTrace(points,now);assert.equal(r.ok,true);
 assert.ok(Math.abs(r.meters-50)<0.2);assert.equal(r.activeMs,20000);assert.equal(r.elapsedMs,124000);assert.equal(r.breaks,2);
 assert.ok(Math.abs(distanceMeters(point(0,0),point(10,4))-10)<0.1);
});
test('stationary GPS noise within combined uncertainty does not inflate distance',()=>{
 const jitter=Array.from({length:100},(_,i)=>point(i%2===0?-8:8,i*4,1,9));
 assert.deepEqual(validateRunTrace(jitter,now),{ok:false,reason:'duration_or_distance'});
 const slow=Array.from({length:20},(_,i)=>point(i*3,i*4,1,4));
 const r=validateRunTrace(slow,now);assert.equal(r.ok,true);assert.ok(r.meters>45&&r.meters<58);
});
test('rejects malformed points, time ordering, impossible speeds, future time and excessive duration or point count',()=>{
 for(const points of [[valid[0]],Array(MAX_RUN_POINTS+1).fill(valid[0])])assert.equal(validateRunTrace(points,now).reason,'point_count');
 for(const p of [{...valid[1],lat:91},{...valid[1],accuracy:36},{...valid[1],at:now+31000},{...valid[1],segment:-1},{...valid[1],segment:1.2}])assert.equal(validateRunTrace([valid[0],p],now).reason,'invalid_point');
 assert.equal(validateRunTrace([valid[0],{...valid[1],at:valid[0].at}],now).reason,'point_order');
 assert.equal(validateRunTrace([valid[0],point(10,4,0)],now).reason,'point_order');
 assert.equal(validateRunTrace([valid[0],point(100,1)],now).reason,'speed');
 const old=now-25*3600000;assert.equal(validateRunTrace([{...valid[0],at:old},{...valid[1],at:now}],now).reason,'duration_or_distance');
});
test('request validation ignores no client metrics or owner fields, requires explicit consent, chunks are bounded',()=>{
 for(const forged of [{...body(),uid:'victim'},{...body(),meters:999},{...body(),durationMs:0},{...body(),endedAt:now},{...body(),rankingEligible:true}])assert.throws(()=>preparePersonalRun(forged,now),e=>e.status===400);
 assert.throws(()=>preparePersonalRun({...body(),consentVersion:'old'},now),e=>e.status===428);
 assert.throws(()=>preparePersonalRun({...body(),id:'../other'},now),e=>e.status===400);
 const raw=Array.from({length:MAX_RUN_POINTS},(_,i)=>point(i*5,i*2));
 const chunks=splitRunTrace(raw);assert.equal(chunks.length,24);assert.ok(chunks.every(c=>Buffer.byteLength(c)<100*1024));assert.equal(chunks.flatMap(c=>JSON.parse(c)).length,MAX_RUN_POINTS);
 const p=preparePersonalRun(body(),now);assert.equal(p.record.endedAt,valid.at(-1).at);assert.ok(p.record.meters>29&&p.record.meters<31);assert.equal(p.record.activeMs,12000);
});
test('rate limits separate read/write counters, reset after a minute and fail closed at limit',()=>{
 let v;for(let i=0;i<20;i++)v=nextRunRate(v,'write',now);
 assert.throws(()=>nextRunRate(v,'write',now),e=>e.status===429);
 assert.equal(nextRunRate(v,'read',now).read,1);
 assert.equal(nextRunRate(v,'write',now+60000).write,1);
});
class FakeDb {
 constructor(){this.store=new Map();this.tail=Promise.resolve();}
 collection(name){return new Collection(this,name);}
 put(path,data){this.store.set(path,structuredClone(data));}
 snap(path){const v=this.store.get(path);return {id:path.split('/').at(-1),exists:v!==undefined,data:()=>structuredClone(v),ref:new Doc(this,path)};}
 async runTransaction(fn){
  const work=this.tail.then(async()=>{const writes=[];const tx={get:async ref=>this.snap(ref.path),create:(ref,data)=>writes.push(['create',ref.path,data]),set:(ref,data,opts)=>writes.push(['set',ref.path,data,opts]),delete:ref=>writes.push(['delete',ref.path])};const value=await fn(tx);
    for(const [op,path,data,opts] of writes){if(op==='delete')this.store.delete(path);else if(op==='create'){assert.ok(!this.store.has(path));this.put(path,data);}else this.put(path,opts?.merge?{...this.store.get(path),...data}:data);}
    return value;});this.tail=work.catch(()=>{});return work;
 }
}
class Doc {constructor(db,path){this.db=db;this.path=path;}collection(name){return new Collection(this.db,this.path+'/'+name);}get(){return Promise.resolve(this.db.snap(this.path));}}
class Collection {constructor(db,path){this.db=db;this.path=path;this.max=Infinity;this.cursor=null;this.order='endedAt';}doc(id){return new Doc(this.db,this.path+'/'+id);}orderBy(field){if(typeof field==='string')this.order=field;return this;}limit(n){this.max=n;return this;}startAfter(endedAt,id){this.cursor={endedAt,id};return this;}async get(){const prefix=this.path+'/';let docs=[...this.db.store.keys()].filter(k=>k.startsWith(prefix)&&!k.slice(prefix.length).includes('/')).map(k=>this.db.snap(k));docs.sort((a,b)=>this.order==='bestElapsedMs'?a.data().bestElapsedMs-b.data().bestElapsedMs||a.id.localeCompare(b.id):b.data().endedAt-a.data().endedAt||b.id.localeCompare(a.id));if(this.cursor)docs=docs.filter(d=>d.data().endedAt<this.cursor.endedAt||(d.data().endedAt===this.cursor.endedAt&&d.id.localeCompare(this.cursor.id)<0));return {docs:docs.slice(0,this.max)};}}
const dbFor=()=>{const db=new FakeDb();db.put('users/a',{});db.put('users/b',{});return db;};
test('server saves idempotently, rejects conflicting payloads, and isolates both history and trace by UID',async()=>{
 const db=dbFor();
 const results=await Promise.all([runAction(db,'a',body(),now),runAction(db,'a',body(),now)]);
 assert.equal(results.filter(r=>r.created).length,1);assert.equal(results[0].run.rankingEligible,false);
 assert.equal(db.store.get('runAccounts/a').count,1);
 assert.deepEqual((await runAction(db,'a',{action:'get',id:'run-a'},now)).run.points,valid);
 assert.deepEqual((await runAction(db,'b',{action:'list'},now)).runs,[]);
 await assert.rejects(runAction(db,'b',{action:'get',id:'run-a'},now),e=>e.status===404);
 await assert.rejects(runAction(db,'a',body('run-a',[...valid,point(40,16)]),now),e=>e.code==='RUN_CONFLICT');
 await runAction(db,'b',{action:'delete',id:'run-a'},now);
 assert.equal((await runAction(db,'a',{action:'list'},now)).runs.length,1);
});
test('deletion removes every trace chunk; tombstone prevents delayed retry/resurrection and is returned only to owner',async()=>{
 const db=dbFor();await runAction(db,'a',body(),now);
 await runAction(db,'a',{action:'delete',id:'run-a'},now);
 assert.equal(db.store.get('runAccounts/a').count,0);
 assert.ok(![...db.store.keys()].some(k=>k.startsWith('runAccounts/a/runs/run-a')));
 assert.deepEqual((await runAction(db,'a',{action:'list',knownIds:['run-a']},now)).deletedIds,['run-a']);
 assert.deepEqual((await runAction(db,'b',{action:'list',knownIds:['run-a']},now)).deletedIds,[]);
 await assert.rejects(runAction(db,'a',body(),now),e=>e.status===410);
 await runAction(db,'a',{action:'delete',id:'late'},now);await assert.rejects(runAction(db,'a',body('late'),now),e=>e.status===410);
});
test('history pages without tracks, quota and suspended/missing profiles prevent new storage',async()=>{
 const db=dbFor();for(let i=0;i<32;i++)db.put('runAccounts/a/runs/r'+String(i).padStart(2,'0'),{endedAt:now-i,startedAt:now-i-100,meters:100,activeMs:100,elapsedMs:100,pointCount:2,breaks:0,early:false,chunkCount:1,hash:'fixture'});
 const first=await runAction(db,'a',{action:'list'},now);assert.equal(first.runs.length,30);assert.ok(first.nextCursor);assert.ok(first.runs.every(r=>!('points' in r)&&!('hash' in r)));
 const last=await runAction(db,'a',{action:'list',cursor:first.nextCursor},now);assert.equal(last.runs.length,2);
 db.put('runAccounts/a',{count:MAX_PERSONAL_RUNS});await assert.rejects(runAction(db,'a',body(),now),e=>e.code==='RUN_QUOTA');
 db.put('users/a',{isSuspended:true});await assert.rejects(runAction(db,'a',{action:'list'},now),e=>e.status===403);
 await assert.rejects(runAction(db,'missing',body(),now),e=>e.status===404);
});
test('API requires an authenticated non-revoked token and rejects body identity overrides',async()=>{
 const db=dbFor();let revoke;const handler=createRunHandler({verify:async(token,check)=>{revoke=check;if(token==='bad')throw Object.assign(Error('bad'),{code:'auth/id-token-revoked'});return {uid:'a'};},db:()=>db,now:()=>now});
 const request=async(token,body)=>{const res={headers:{},statusCode:200,setHeader(k,v){this.headers[k]=v;},status(n){this.statusCode=n;return this;},json(value){this.data=value;return this;}};await handler({method:'POST',headers:token?{authorization:'Bearer '+token}:{},body},res);return res;};
 assert.equal((await request('',body())).statusCode,401);
 assert.equal((await request('bad',body())).statusCode,401);assert.equal(revoke,true);
 assert.equal((await request('ok',{...body(),ownerId:'b'})).statusCode,400);
 const accepted=await request('ok',body());assert.equal(accepted.statusCode,200);assert.equal(accepted.headers['Cache-Control'],'private, no-store');
 assert.ok(db.store.has('runAccounts/a/runs/run-a'));assert.ok(!db.store.has('runAccounts/b/runs/run-a'));
});

const courseGeo=Array.from({length:21},(_,i)=>({lat:59.94+i*10/111195,lng:30.3}));
const officialFixture={id:'test-course',revision:'v1',status:'verified',meters:200,geometry:courseGeo,images:[1,2,3].map(i=>({src:`/elite/test-${i}.webp`,alt:'fixture',kind:'illustration'})),measurement:{method:'field_survey',measuredAt:'2026-12-01',evidence:'synthetic test fixture only',pedestrianAccessConfirmed:true}};
const lookup=id=>id===officialFixture.id?officialFixture:undefined;
const officialTrace=(s=4)=>courseGeo.map((p,i)=>({...p,accuracy:3,segment:1,at:now-3600000+i*s*1000}));
const courseBody=(id,points=officialTrace(),consent=true)=>({...body(id,points),courseId:officialFixture.id,courseRevision:officialFixture.revision,...(consent?{rankingConsent:RUN_RANKING_CONSENT_VERSION}:{})});
const rankRequest={action:'leaderboard',courseId:'test-course',courseRevision:'v1'};
const courseAction=(db,uid,payload)=>runAction(db,uid,payload,now,lookup);
test('only complete canonical courses with explicit ranking consent enter the ranking; private run status stays separate',async()=>{
 const db=dbFor();const privateRun=await courseAction(db,'a',courseBody('private',officialTrace(),false));assert.equal(privateRun.run.courseStatus,'passed');assert.equal(privateRun.run.rankingEligible,false);
 const partial=await courseAction(db,'a',courseBody('partial',officialTrace().slice(0,-4)));assert.equal(partial.run.rankingEligible,false);
 const early=await courseAction(db,'a',{...courseBody('early'),early:true});assert.equal(early.run.rankingEligible,false);
 const unavailable=await runAction(db,'a',{...body('pending'),courseId:'park-300',courseRevision:'v1',rankingConsent:RUN_RANKING_CONSENT_VERSION},now);assert.equal(unavailable.run.courseStatus,'course_unavailable');assert.equal(unavailable.run.rankingEligible,false);
 assert.deepEqual(await runAction(db,'b',{action:'leaderboard',courseId:'park-300',courseRevision:'v1'},now),{available:false,entries:[]});
 assert.equal((await courseAction(db,'b',rankRequest)).entries.length,0);
});
test('ranking is idempotent, uses total time, one best per participant, hides private data and recomputes after delete',async()=>{
 const db=dbFor();const first=await courseAction(db,'a',courseBody('slow',officialTrace(5)));assert.equal(first.run.rankingEligible,true);assert.equal(first.run.courseElapsedMs,100000);
 assert.equal((await courseAction(db,'a',courseBody('slow',officialTrace(5)))).created,false);
 const duplicate=await courseAction(db,'a',courseBody('duplicate',officialTrace(5)));assert.equal(duplicate.run.rankingEligible,false);assert.equal(duplicate.run.courseStatus,'duplicate');
 const shifted=await courseAction(db,'a',courseBody('shifted',officialTrace(5).map(p=>({...p,at:p.at+30000,accuracy:4}))));assert.equal(shifted.run.courseStatus,'duplicate');
 const fast=await courseAction(db,'a',courseBody('fast',officialTrace(4)));assert.equal(fast.run.rankingEligible,true);
 await courseAction(db,'b',courseBody('other',officialTrace(6)));
 const list=await courseAction(db,'b',rankRequest);assert.deepEqual(list.entries.map(e=>[e.rank,e.elapsedMs,e.isMine]),[[1,80000,false],[2,120000,true]]);
 assert.ok(list.entries.every(e=>Object.keys(e).sort().join(',')==='alias,elapsedMs,isMine,rank'));
 await courseAction(db,'a',{action:'delete',id:'fast'});assert.equal((await courseAction(db,'b',rankRequest)).entries[0].elapsedMs,100000);
 await courseAction(db,'a',{action:'delete',id:'slow'});assert.equal((await courseAction(db,'b',rankRequest)).entries.length,1);
 assert.ok(![...db.store.entries()].filter(([k])=>k.includes('runCourseRankings')).some(([,v])=>v.attempts?.some(a=>['fast','slow'].includes(a.id))));
});

test('bike tracks use their own speed bound and identity; no run ranking or client kcal/weight fields',async()=>{
 const db=dbFor();const cycling=[point(0,0),point(60,4),point(120,8)];
 assert.equal(validateRunTrace(cycling,now).reason,'speed');assert.equal(validateRunTrace(cycling,now,'bike').ok,true);assert.equal(validateRunTrace([point(0,0),point(100,4)],now,'bike').reason,'speed');
 const result=await runAction(db,'a',{...body('cycle',cycling),activity:'bike'},now);assert.equal(result.run.activity,'bike');assert.equal(result.run.rankingEligible,false);
 assert.equal((await runAction(db,'a',{...body('cycle',cycling),activity:'bike'},now)).created,false);
 assert.equal((await runAction(db,'a',{action:'get',id:'cycle'},now)).run.activity,'bike');
 await assert.rejects(runAction(db,'a',{...body('cycle',valid),activity:'run'},now),e=>e.code==='RUN_CONFLICT');
 await assert.rejects(runAction(db,'a',{...body('bad',cycling),activity:'bike',courseId:'test-course',courseRevision:'v1',rankingConsent:RUN_RANKING_CONSENT_VERSION},now),e=>e.status===400);
 for(const payload of [{activity:'car'},{activity:null},{energyWeightKg:70},{calories:500},{averageSpeed:99}])assert.throws(()=>preparePersonalRun({...body(),...payload},now),e=>e.status===400);
 const legacy=await runAction(db,'a',body('legacy'),now);assert.equal(legacy.run.activity,'run');assert.equal((await runAction(db,'a',{...body('legacy'),activity:'run'},now)).created,false);
});

test('server accepts up to sixty cache IDs across both activity types and rejects larger batches',async()=>{
 const db=dbFor();const knownIds=Array.from({length:60},(_,i)=>`known-${i}`);const result=await runAction(db,'a',{action:'list',knownIds},now);assert.deepEqual(result.deletedIds,[]);
 await assert.rejects(runAction(db,'a',{action:'list',knownIds:[...knownIds,'overflow']},now),e=>e.status===400);
});
