import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/lib/bikeSpeed.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {emptyBikeSpeed,updateBikeSpeed,bikeSpeedReading,suspendBikeSpeed}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const t=1700000000000;
const fix=(m,dt,extra={})=>({lat:59.94+m/111195,lng:30.3,at:t+dt,accuracy:3,segment:1,...extra});
const add=(s,p,now=p.at)=>updateBikeSpeed(s,p,now);
test('device speed is converted and smoothed; peak retained on pause, stale reading hidden',()=>{
 let s=add(emptyBikeSpeed(),fix(0,0,{speed:5}));assert.equal(s.kmh,18);
 s=add(s,fix(10,2000,{speed:10}));assert.ok(s.kmh>18&&s.kmh<36);assert.equal(s.peak,s.kmh);
 assert.equal(bikeSpeedReading(s,t+8001),null);const paused=suspendBikeSpeed(s);assert.equal(paused.kmh,null);assert.equal(paused.peak,s.peak);
});
test('position fallback uses time and distance, stationary fixes report zero, segment change does not invent speed',()=>{
 let s=add(emptyBikeSpeed(),fix(0,0));assert.equal(s.kmh,null);
 s=add(s,fix(20,2000));assert.ok(Math.abs(s.kmh-36)<.1);
 s=add(s,fix(20.5,4000));assert.equal(s.kmh,0);
 s=add(s,fix(80,6000,{segment:2}));assert.equal(s.kmh,null);
});
test('rejects weak, stale, future and implausible fixes without raising peak',()=>{
 let s=add(emptyBikeSpeed(),fix(0,0,{speed:4}));const max=s.peak;
 for(const p of [fix(300,1000,{speed:20}),fix(0,1000,{accuracy:26}),fix(0,1000,{speed:99})]){
  const n=add(s,p);assert.ok(n.kmh===null||n.kmh===0);assert.equal(n.peak,max);
 }
 assert.equal(add(s,fix(0,1000),t+10000).kmh,null);
 assert.equal(add(s,fix(0,2000),t+1000).kmh,null);
 assert.equal(add(s,fix(0,0,{speed:20})),s);
});
