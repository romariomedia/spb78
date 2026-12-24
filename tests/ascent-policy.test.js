import test from 'node:test';
import assert from 'node:assert/strict';
import {ASCENT_WORKOUTS,ASCENT_MEDALS_PER_LEVEL,ASCENT_MAX_LEVEL,ASCENT_TARGET,ASCENT_PREMIUM_DAYS,ascentLevel,ascentRequirement} from '../shared/ascent-policy.js';
import {allowedMethod,anonymousUserRoute,publicApiRoute} from '../server/russian-user-http-contract.js';
test('lifetime levels need both cumulative requirements, never one alone',()=>{
 assert.deepEqual(ASCENT_WORKOUTS,[0,1,2,3,5,7,9,11,14,17,20,23,26,29,32,36,40,44,48,52,56,60,65,70,75,80,85,90,95,100]);
 assert.equal(ASCENT_MEDALS_PER_LEVEL,7);assert.equal(ASCENT_MAX_LEVEL,30);assert.equal(ASCENT_PREMIUM_DAYS,100);assert.deepEqual(ASCENT_TARGET,{level:30,medals:203,workouts:100});
 for(let level=1;level<=30;level++){
  const {medals,workouts}=ascentRequirement(level);assert.equal(medals,(level-1)*7);assert.equal(workouts,ASCENT_WORKOUTS[level-1]);assert.equal(ascentLevel(medals,workouts),level);
  if(level>1){assert.equal(ascentLevel(medals-1,workouts),level-1);assert.equal(ascentLevel(medals,workouts-1),level-1);}
 }
 assert.equal(ascentLevel(10000,0),1);assert.equal(ascentLevel(0,10000),1);assert.equal(ascentLevel(10000,10000),30);
 for(const invalid of [-1,NaN,Infinity,'203',1.2])assert.throws(()=>ascentLevel(invalid,100));
 assert.throws(()=>ascentRequirement(0));assert.throws(()=>ascentRequirement(31));
});
test('ascent recovery claim is authenticated POST only; admin routes not on user gateway',()=>{
 assert.equal(publicApiRoute('/sport-id/ascent/claim','POST'),true);assert.equal(anonymousUserRoute('/sport-id/ascent/claim'),false);assert.equal(allowedMethod('/sport-id/ascent/claim','GET'),false);
 for(const path of ['/ascent/state','/ascent/list','/ascent/settings','/ascent/merch'])for(const method of ['GET','POST'])assert.equal(publicApiRoute(path,method),false);
});
