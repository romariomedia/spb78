import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const out=await build({entryPoints:['src/lib/eliteProfile.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {profileActivityProgress,cycleRewards,boxTierState,PROFILE_LEVEL_BANDS}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
const progress=(n)=>({totals:{bronze:n,silver:0,gold:0}});
test('existing medal formula powers six visual bands and all thirty levels without new XP or a cap',()=>{
 assert.deepEqual(PROFILE_LEVEL_BANDS.map(b=>[b.name,b.from,b.to]),[['Новичок',1,5],['Любитель',6,10],['Атлет',11,15],['Продвинутый',16,20],['Эксперт',21,25],['Профи',26,30]]);
 assert.equal(profileActivityProgress(progress(0)).level,1);
 const p=profileActivityProgress(progress(35));
 assert.equal(p.level,6);assert.equal(p.band.name,'Любитель');assert.equal(p.remaining,7);
 assert.equal(p.levels.flatMap(b=>b.items).length,30);
 assert.equal(p.levels[5].items[4].medals,203);
 assert.equal(profileActivityProgress(progress(210)).level,31);
 assert.equal(profileActivityProgress(progress(210)).band.name,'Профи');
 assert.equal(profileActivityProgress(progress(Infinity)).total,0);
});
test('Premium reward days stay attached to real medal-cycle criteria and not visual ranks',()=>{
 assert.deepEqual(cycleRewards.map(c=>[c.tier,c.daysRequired,c.workoutsRequired,c.rewardDays]),[['bronze',7,0,5],['silver',7,3,7],['gold',25,14,30]]);
});
test('BOX status never claims availability during beta, disabled feature, free access or already claimed state',()=>{
 assert.equal(boxTierState(7,12,[],true,true,true,false).canOpen,false);
 assert.equal(boxTierState(7,12,[],true,true,true,false).label,'С 1 января 2027');
 assert.equal(boxTierState(7,12,[],true,false,false,false).canOpen,false);
 assert.equal(boxTierState(7,12,[],false,false,true,false).canOpen,false);
 assert.equal(boxTierState(7,12,[7],true,false,true,false).obtained,true);
 assert.equal(boxTierState(14,12,[],true,false,true,false).remaining,2);
 assert.equal(boxTierState(7,12,[],true,false,true,true).canOpen,false);
 assert.equal(boxTierState(7,12,[],true,false,true,false).canOpen,true);
});
