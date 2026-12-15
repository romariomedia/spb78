import assert from 'node:assert/strict';
import {performance,monitorEventLoopDelay} from 'node:perf_hooks';
import {setImmediate as yieldLoop} from 'node:timers/promises';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianTrainingService} from '../../server/russian-trainings.js';
import {createRussianCityDirectory} from '../../server/russian-city-directory.js';
import {createRussianSocialService} from '../../server/russian-social.js';
import {createRussianDirectChatService} from '../../server/russian-direct-chats.js';
if(process.env.SB_MIGRATION_CI!=='yes'||process.env.CI!=='true'||process.env.GITHUB_ACTIONS!=='true'||process.env.SB_POSTGRES_URL!=='postgres://sb78_api:fixture-ci-db-password-123@127.0.0.1:5432/postgres'||typeof global.gc!=='function')throw Error('Disposable GitHub CI only, with --expose-gc');
const pool=createRussianPostgresPool();
const rounds=24,clients=8,delay=monitorEventLoopDelay({resolution:20});
const mib=n=>Math.round(n/1048576*100)/100;
const snapshots=[],stats={};let peakRss=0,peakHeap=0,peakExternal=0;
function sample(){const m=process.memoryUsage();peakRss=Math.max(peakRss,m.rss);peakHeap=Math.max(peakHeap,m.heapUsed);peakExternal=Math.max(peakExternal,m.external);return {rssMiB:mib(m.rss),heapMiB:mib(m.heapUsed),externalMiB:mib(m.external),arrayBuffersMiB:mib(m.arrayBuffers)};}
async function checkpoint(name){await yieldLoop();global.gc();await yieldLoop();global.gc();const m=process.memoryUsage();snapshots.push({name,...sample()});return m.heapUsed;}
try{
 // Reuse the committed synthetic fixtures from the preceding CI steps, with
 // their explicit clocks. Never inspect real accounts or remote databases.
 const {rows:[read]}=await pool.query("SELECT m.user_id AS uid FROM sb78.training_members m JOIN sb78.trainings t ON t.id=m.training_id WHERE t.id LIKE 'readload_%' AND t.status='completed' GROUP BY m.user_id HAVING count(*)=120");
 const {rows:[feed]}=await pool.query("SELECT p.author_user_id AS uid,p.id FROM sb78.feed_posts p WHERE p.content='Synthetic feed load' AND p.created_at=$1 ORDER BY p.id LIMIT 1",[new Date('2033-02-28T23:59:00Z')]);
 // Both the blocked fixture and the viewer belong to all groups. Explicitly
 // select the viewer by its nonempty block list rather than by UUID order.
 const {rows:[viewer]}=await pool.query("SELECT u.id AS uid FROM sb78.users u JOIN sb78.training_members m ON m.user_id=u.id WHERE m.training_id LIKE 'chatload_%' AND u.raw_profile ? 'blockedUserIds' GROUP BY u.id HAVING count(*)=105");
 assert.ok(read?.uid&&feed?.uid&&viewer?.uid);
 const direct=createRussianDirectChatService({pool}),groups=createRussianTrainingService({pool,now:()=>Date.parse('2034-01-01T00:00:00Z')});
 const tr=createRussianTrainingService({pool,now:()=>Date.parse('2032-03-01T00:00:00Z')});
 const city=createRussianCityDirectory({pool,now:()=>Date.parse('2032-03-01T00:00:00Z')});
 const social=createRussianSocialService({pool,now:()=>Date.parse('2033-03-01T00:00:00Z')});
 const {chats}=await direct.list(viewer.uid);assert.equal(chats.length,100);
 const target=chats[0].targetUserId;
 const cases=[
  ['home',()=>tr.home(read.uid,{cityId:'khb'}),r=>assert.equal(r.trainings.length,4)],
  ['archive',()=>tr.list(read.uid,{cityId:'khb',history:true}),r=>assert.equal(r.trainings.length,100)],
  ['events',()=>city.list(read.uid,{kind:'event',city:'spb',limit:100}),r=>assert.equal(r.items.length,100)],
  ['feed',()=>social.listFeed(feed.uid,null,true),r=>{assert.equal(r.posts.length,50);assert.ok(r.posts.every(p=>p.format==='summary'&&!Object.hasOwn(p,'comments')));}],
  ['comments',()=>social.listComments(feed.uid,{postId:feed.id}),r=>assert.equal(r.comments.length,50)],
  ['directInbox',()=>direct.list(viewer.uid),r=>assert.equal(r.chats.length,100)],
  ['trainingInbox',()=>groups.inbox(viewer.uid),r=>assert.equal(r.groups.length,100)],
  ['directHistory',()=>direct.history(viewer.uid,{targetUserId:target}),r=>assert.equal(r.messages.length,50)]
 ];
 async function once(i,record=true){const [name,work,check]=cases[i];const t=performance.now(),value=await work();check(value);const elapsed=performance.now()-t,bytes=Buffer.byteLength(JSON.stringify(value));assert.ok(bytes<=256*1024,'Mixed response must remain bounded');sample();if(record){const list=stats[name]??(stats[name]=[]);list.push({ms:elapsed,bytes});}}
 for(let i=0;i<2;i++)await Promise.all(cases.map((_,j)=>once(j,false)));
 const baseline=await checkpoint('afterWarmup');delay.enable();const start=performance.now();
 for(let i=0;i<rounds;i++){
  await Promise.all(Array.from({length:clients},(_,j)=>once((i+j)%cases.length)));
  if((i+1)%8===0)await checkpoint('round'+(i+1));
 }
 delay.disable();const end=await checkpoint('afterRun'),elapsed=performance.now()-start;
 const growth=end-baseline;
 // Conservative guard for retained JS heap, not RSS, timing or a proof of
 // absence of leaks. A longer soak and browser memory profiling are separate.
 assert.ok(growth<=32*1024*1024,'Retained heap grew by over 32 MiB after warmup');
 const paths=Object.fromEntries(Object.entries(stats).map(([k,v])=>{const t=v.map(x=>x.ms).sort((a,b)=>a-b);return [k,{requests:t.length,p50Ms:Math.round(t[Math.floor(t.length/2)]),p95Ms:Math.round(t[Math.ceil(t.length*.95)-1]),maxResponseBytes:Math.max(...v.map(x=>x.bytes))}];}));
 console.log('Mixed workload benchmark '+JSON.stringify({fixture:{rounds,clients,requests:rounds*clients},elapsedMs:Math.round(elapsed),requestsPerSecond:Math.round(rounds*clients*1000/elapsed),memory:{peakRssMiB:mib(peakRss),peakHeapMiB:mib(peakHeap),peakExternalMiB:mib(peakExternal),retainedHeapGrowthMiB:mib(growth),processMaxRssMiB:mib(process.resourceUsage().maxRSS*1024),snapshots},eventLoopP95Ms:Math.round(delay.percentile(95)/1e6*100)/100,paths}));
}finally{delay.disable();await pool.end();}
