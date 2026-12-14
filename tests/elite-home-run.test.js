import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
async function load(entry){const b=await build({entryPoints:[entry],bundle:true,write:false,format:'esm',platform:'node'});return import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));}
const {getHomeUpcoming}=await load('src/lib/homeOverview.ts');
const {acceptRunPoint,distanceMeters,readPersonalRuns,savePersonalRun,getRunSummary,formatRunTime}=await load('src/lib/runTracking.ts');
const point=(lat,lng,at,accuracy=5)=>({lat,lng,at,accuracy});
const origin=point(59.94,30.3,1000);

test('home overview lists upcoming public and joined sessions in chronological order, never canceled or undated records',()=>{
 const now=Date.parse('2027-01-10T12:00:00+03:00');
 const t=(id,dateKey,time,extra={})=>({id,dateKey,time,...extra});
 const list=[t('late','2027-01-11','10:00'),t('first','2027-01-10','13:00'),t('past','2027-01-10','11:00'),t('legacy',undefined,'14:00'),t('cancel','2027-01-10','14:00',{cancelledAt:'2027-01-10'}),t('draft','2027-01-10','14:30',{isOfficial:true,officialStatus:'draft'}),t('published','2027-01-10','15:00',{isOfficial:true,officialStatus:'published'}),t('completed','2027-01-10','16:00',{isCompleted:true}),t('invalid','2027-02-30','11:00'),t('bad time','2027-01-10','24:00'),t('another','2027-01-12','12:00'),t('fifth','2027-01-13','12:00')];
 assert.deepEqual(getHomeUpcoming(list,now).map(t=>t.id),['first','published','late','another']);
});
test('GPS measurement rejects poor accuracy, jitter, stale timestamps and impossible jumps',()=>{
 const first=acceptRunPoint([],origin,1);assert.equal(first.meters,0);
 assert.equal(acceptRunPoint([first.point],point(59.940001,30.3,5000),1),null);
 assert.equal(acceptRunPoint([first.point],point(59.941,30.3,5000,100),1),null);
 assert.equal(acceptRunPoint([first.point],point(60.1,30.3,2000),1),null);
 assert.equal(acceptRunPoint([first.point],point(59.9401,30.3,1000),1),null);
 const second=acceptRunPoint([first.point],point(59.9401,30.3,5000),1);
 assert.ok(second && second.meters>11 && second.meters<12);
 assert.equal(Math.round(distanceMeters(origin,point(59.941,30.3,9000))),111);
});
test('GPS pauses and long gaps never add connecting distance',()=>{
 const first=acceptRunPoint([],origin,1).point;
 const resumed=acceptRunPoint([first],point(59.95,30.3,5000),2);assert.equal(resumed.meters,0);assert.equal(resumed.point.segment,2);
 const gap=acceptRunPoint([first],point(59.95,30.3,90000),1);assert.equal(gap.meters,0);assert.equal(gap.point.segment,2);
});
test('personal GPS history stays account-scoped, deduplicated and separate from server credits',()=>{
 const values=new Map();globalThis.localStorage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)};
 const run={id:'run',endedAt:1000,durationMs:123000,meters:450,points:[origin],early:true};
 assert.equal(savePersonalRun('a',run),true);assert.equal(savePersonalRun('a',run),true);
 assert.equal(readPersonalRuns('a').length,1);assert.equal(readPersonalRuns('b').length,0);
 assert.deepEqual(getRunSummary('a',900),{km:.45,count:1});assert.deepEqual(getRunSummary('a',2000),{km:0,count:0});
 assert.equal(formatRunTime(3723000),'01:02:03');
 globalThis.localStorage={getItem(){throw Error('unavailable')},setItem(){throw Error('full')}};
 assert.deepEqual(readPersonalRuns('a'),[]);assert.equal(savePersonalRun('a',run),false);
});

test('a repeat route must follow start, checkpoints and finish and cover the required distance; local results are not rankings', async()=>{
 const {completedPersonalRoute}=await load('src/lib/runTracking.ts');
 const points=[point(59.94,30.3,1000),point(59.941,30.3,30000),point(59.942,30.3,60000)];
 const target={meters:222,points};
 assert.equal(completedPersonalRoute(target,points,220),true);
 assert.equal(completedPersonalRoute(target,[points[0],points[2]],222),false);
 assert.equal(completedPersonalRoute(target,points,90),false);
 assert.equal(completedPersonalRoute(target,[points[2],points[1],points[0]],222),false);
});
test('saved run deletion is scoped to the authenticated local history',async()=>{
 const {deletePersonalRun,savePersonalRun,readPersonalRuns}=await load('src/lib/runTracking.ts');
 const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
 const run={id:'same',endedAt:1000,durationMs:1000,meters:0,points:[origin],early:false};
 assert.equal(savePersonalRun('a',run),true);assert.equal(savePersonalRun('b',run),true);
 assert.equal(deletePersonalRun('a','same'),true);assert.equal(readPersonalRuns('a').length,0);assert.equal(readPersonalRuns('b').length,1);
});

test('unfinished run recovery is device-local, account-scoped, and never contributes to weekly summary before save',async()=>{
 const {savePendingRun,readPendingRun,clearPendingRun,savePersonalRun,getRunSummary}=await load('src/lib/runTracking.ts');
 const v=new Map();globalThis.localStorage={getItem:k=>v.get(k)||null,setItem:(k,x)=>v.set(k,x),removeItem:k=>v.delete(k)};
 const run={id:'draft',endedAt:Date.now(),durationMs:100000,meters:240,points:[origin],early:false};
 assert.equal(savePendingRun('a',{run,phase:'paused',updatedAt:Date.now()}),true);assert.equal(readPendingRun('a').run.meters,240);assert.equal(readPendingRun('b'),null);assert.equal(getRunSummary('a',0).km,0);
 assert.equal(savePendingRun('a',{run,phase:'result',updatedAt:Date.now()}),true);assert.equal(readPendingRun('a').phase,'result');
 assert.equal(savePersonalRun('a',run),true);assert.equal(readPendingRun('a'),null);assert.equal(getRunSummary('a',0).km,.24);assert.equal(clearPendingRun('a'),true);
});
test('pace is derived from GPS distance and active duration, and is withheld for insufficient data',async()=>{
 const {formatRunPace}=await load('src/lib/runTracking.ts');assert.equal(formatRunPace(30*60*1000,5000),'6:00');assert.equal(formatRunPace(305000,1000),'5:05');assert.equal(formatRunPace(1000,40),null);assert.equal(formatRunPace(0,500),null);
 const {RUN_CARD_SIZES}=await load('src/lib/runCard.ts');assert.deepEqual(RUN_CARD_SIZES.landscape,{width:1600,height:900});assert.deepEqual(RUN_CARD_SIZES.story,{width:1080,height:1920});
});

 test('GPS point capacity accepts the final point and rejects overflow',async()=>{
 const {MAX_RUN_POINTS,acceptRunPoint}=await load('src/lib/runTracking.ts');
 const first=acceptRunPoint([],origin,1).point;
 const points=Array(MAX_RUN_POINTS-1).fill(first);
 const last=acceptRunPoint(points,point(59.9401,30.3,5000),1);
 assert.ok(last);assert.equal(acceptRunPoint([...points,last.point],point(59.9402,30.3,9000),1),null);
 });
test('overview orders activities by actual start across local time zones',()=>{
 const now=Date.parse('2027-01-10T00:00:00Z');
 const dateKey='2027-01-10';
 const west={id:'west',dateKey,time:'09:00',districtId:'spb-centralny'};
 const east={id:'east',dateKey,time:'11:00',districtId:'khb-centralny'};
 const ended={id:'ended',dateKey,time:'09:00',districtId:'khb-centralny'};
 assert.deepEqual(getHomeUpcoming([west,east,ended],now).map(t=>t.id),['east','west']);
});
