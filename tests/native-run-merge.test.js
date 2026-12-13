import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/lib/nativeRunMerge.ts'],bundle:true,write:false,format:'esm',platform:'node'});const {mergeNativeRunPoints}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const p=(m,at,segment=1,accuracy=5)=>({lat:59.94+m/111195,lng:30.3,at,accuracy,segment});
test('native replay is incremental, deduplicates GPS timestamps and never connects paused segments',()=>{
 const first=p(0,1000),second=p(10,5000),paused=p(100,9000,2),fourth=p(110,13000,2);
 const merged=mergeNativeRunPoints([first,second],10,4000,1,{points:[first,second,paused,fourth],elapsedMs:8000,segment:2});
 assert.equal(merged.points.length,4);assert.ok(merged.meters>19.8&&merged.meters<20.2);assert.equal(merged.elapsedMs,8000);assert.equal(merged.segment,2);
 const repeated=mergeNativeRunPoints(merged.points,merged.meters,merged.elapsedMs,merged.segment,{points:[first,second,paused,fourth],elapsedMs:7000,segment:1});assert.equal(repeated.points.length,4);assert.equal(repeated.meters,merged.meters);assert.equal(repeated.elapsedMs,8000);assert.equal(repeated.segment,2);
});
test('native recovery rejects invalid fixes, does not bridge a long gap or regress segments',()=>{
 const merged=mergeNativeRunPoints([p(0,1000,2)],0,0,2,{points:[p(1,2000,1),p(20,3000,2,99),p(200,90000,2),p(210,94000,2)],elapsedMs:100000,segment:2});
 assert.equal(merged.points.length,3);assert.deepEqual(merged.points.map(x=>x.segment),[2,3,3]);assert.ok(merged.meters>9.8&&merged.meters<10.2);
});

test('Android background tracking stays a non-exported location service without background-location permission',async()=>{
 const fs=await import('node:fs/promises');const manifest=await fs.readFile('android/app/src/main/AndroidManifest.xml','utf8');
 assert.match(manifest,/android:name="\.RunGpsService"\s+android:exported="false"\s+android:foregroundServiceType="location"/);
 assert.match(manifest,/android\.permission\.FOREGROUND_SERVICE_LOCATION/);assert.match(manifest,/android\.permission\.POST_NOTIFICATIONS/);assert.doesNotMatch(manifest,/ACCESS_BACKGROUND_LOCATION/);
 const activity=await fs.readFile('android/app/src/main/java/ru/sportbuddy/mobile/MainActivity.java','utf8');assert.ok(activity.indexOf('registerPlugin(RunGpsPlugin.class)')>=0&&activity.indexOf('registerPlugin(RunGpsPlugin.class)')<activity.indexOf('super.onCreate(savedInstanceState)'));
});

test('native cycling replay applies the wider bike bound without changing ordinary runs',()=>{
 const points=[p(0,1000),p(60,5000),p(120,9000)];const snapshot={points,elapsedMs:8000,segment:1};
 const run=mergeNativeRunPoints([],0,0,0,snapshot);const bike=mergeNativeRunPoints([],0,0,0,snapshot,'bike');
 assert.equal(run.points.length,1);assert.equal(bike.points.length,3);assert.ok(bike.meters>119&&bike.meters<121);
});
