import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/lib/gpsActivityMetrics.ts'],bundle:true,write:false,format:'esm',platform:'node'});const {averageSpeedKmh,estimateActiveKcal,approximateMet,formatActiveKcal,parseEnergyWeight,gpsCardMetrics}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const c=await build({entryPoints:['src/lib/runTracking.ts'],bundle:true,write:false,format:'esm',platform:'node'});const {acceptRunPoint,savePersonalRun,getRunSummary,readPersonalRuns}=await import('data:text/javascript;base64,'+Buffer.from(c.outputFiles[0].text).toString('base64'));
const p=(m,at)=>({lat:59.94+m/111195,lng:30.3,at,accuracy:3,segment:1});
test('average speed is based on distance and active duration and withheld with insufficient movement',()=>{
 assert.equal(averageSpeedKmh(1800000,5000),10);assert.equal(averageSpeedKmh(3600000,20000),20);assert.equal(averageSpeedKmh(0,1000),null);assert.equal(averageSpeedKmh(1000,3),null);assert.equal(averageSpeedKmh(1000,1000),null);assert.equal(averageSpeedKmh(3600000,50000,'run'),null);assert.equal(averageSpeedKmh(3600000,50000,'bike'),50);
});
test('MET estimate is optional, bounded, activity-specific, rounded and excludes rest',()=>{
 const run={activity:'run',meters:5000,durationMs:1800000,energyWeightKg:70};const bike={activity:'bike',meters:10000,durationMs:1800000,energyWeightKg:70};
 assert.equal(approximateMet('run',10),9.3);assert.equal(approximateMet('bike',20),8);assert.equal(estimateActiveKcal(run),290);assert.equal(estimateActiveKcal(bike),245);assert.equal(formatActiveKcal(bike),'≈245');
 assert.equal(estimateActiveKcal({...run,energyWeightKg:undefined}),null);assert.equal(estimateActiveKcal({...run,energyWeightKg:10}),null);assert.equal(estimateActiveKcal({...run,meters:50}),null);assert.equal(estimateActiveKcal({...bike,meters:30000}),null);assert.equal(parseEnergyWeight('70,5'),70.5);assert.equal(parseEnergyWeight(''),undefined);
 assert.equal(gpsCardMetrics({...run,id:'r',endedAt:1,points:[],early:false}).length,4);assert.equal(gpsCardMetrics({...bike,id:'b',endedAt:1,points:[],early:false}).length,3);
});
test('cycle GPS accepts plausible bike speed without loosening the running limit; history totals remain separate',()=>{
 const point=p(0,1000);assert.equal(acceptRunPoint([point],p(60,5000),1,'run'),null);assert.ok(acceptRunPoint([point],p(60,5000),1,'bike'));assert.equal(acceptRunPoint([point],p(100,5000),1,'bike'),null);
 const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};const date=Date.now();const common={endedAt:date,durationMs:1800000,points:[point],early:false};
 savePersonalRun('a',{...common,id:'run',meters:5000});savePersonalRun('a',{...common,id:'bike',activity:'bike',meters:20000,energyWeightKg:70});
 assert.deepEqual(getRunSummary('a',date-100),{km:5,count:1});assert.deepEqual(getRunSummary('a',date-100,'bike'),{km:20,count:1});assert.equal(readPersonalRuns('b').length,0);assert.equal(readPersonalRuns('a').find(r=>r.id==='bike').energyWeightKg,70);
});

test('local cache reserves thirty positions for each activity, so cycling cannot evict running history',()=>{
 const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};const base=Date.now()-100000;
 for(let i=0;i<35;i++)for(const activity of ['run','bike'])savePersonalRun('u',{id:`${activity}-${i}`,activity,endedAt:base+i*1000,durationMs:100000,meters:500,points:[p(0,1000)],early:false});
 const records=readPersonalRuns('u');assert.equal(records.length,60);assert.equal(records.filter(r=>r.activity==='run').length,30);assert.equal(records.filter(r=>r.activity==='bike').length,30);
});
