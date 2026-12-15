import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/lib/runHistory.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {mergeRunHistory}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const point={lat:59.94,lng:30.3,at:1000,accuracy:5,segment:0};
const local={id:'a',endedAt:1000,meters:999,durationMs:999,early:false,points:[point],syncState:'pending'};
const remote={id:'a',startedAt:1000,endedAt:2000,meters:40,durationMs:900,elapsedMs:1000,early:false,breaks:0,pointCount:4,validation:'gps_plausibility',rankingEligible:false};
test('authoritative run summary wins without losing a locally saved route; remote-only history has no GPS until opened',()=>{
 const merged=mergeRunHistory([local],[remote,{...remote,id:'b',endedAt:3000}],[],[]);
 assert.equal(merged.length,2);assert.equal(merged[0].id,'b');assert.deepEqual(merged[0].points,[]);
 assert.equal(merged[1].meters,40);assert.equal(merged[1].durationMs,900);assert.equal(merged[1].syncState,'synced');assert.deepEqual(merged[1].points,[point]);
});
test('server tombstones and pending device deletions suppress stale list responses; absent records are retained',()=>{
 const old={...local,id:'old',syncState:'local-only'};
 assert.deepEqual(mergeRunHistory([local,old],[remote,{...remote,id:'b'}],['a'],['b']),[old]);
 assert.deepEqual(mergeRunHistory([local],[],[],[]),[local]);
});

test('bike sync retains its activity and local estimation weight without transmitting weight as server metadata',()=>{
 const localBike={...local,activity:'bike',energyWeightKg:70};const merged=mergeRunHistory([localBike],[{...remote,activity:'bike'}],[],[]);assert.equal(merged[0].activity,'bike');assert.equal(merged[0].energyWeightKg,70);
 const remoteOnly=mergeRunHistory([],[{...remote,id:'b',activity:'bike'}],[],[]);assert.equal(remoteOnly[0].activity,'bike');assert.equal(remoteOnly[0].energyWeightKg,undefined);
});

test('bike peak is server-derived, absent or invalid old summaries remain unknown',()=>{const r={...remote,activity:'bike',maxSpeedKmh:36};assert.equal(mergeRunHistory([], [r],[],[])[0].maxSpeedKmh,36);assert.equal(mergeRunHistory([{...local,activity:'bike',maxSpeedKmh:79}],[{...r,maxSpeedKmh:100}],[],[])[0].maxSpeedKmh,null);});
