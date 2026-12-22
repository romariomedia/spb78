import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultAppLimits,parseAppLimits} from '../shared/app-limits.js';
import {presentation,presentationEdit,readAppLimits,createRussianAppLimitsAdmin} from '../server/russian-presentation.js';
test('activity limits preserve the free default and enforce caps',()=>{
 assert.deepEqual(defaultAppLimits.limits,{trainings:20,feed:10,stories:5,friends:20});
 for(const v of [0,31,1.5,'5'])assert.throws(()=>parseAppLimits({revision:1,limits:{...defaultAppLimits.limits,trainings:v}}));
 assert.throws(()=>parseAppLimits({revision:0,limits:{...defaultAppLimits.limits,disableSecurity:1}}));
});
test('public and server quota read the same validated record',async()=>{
 const limits={...defaultAppLimits.limits,feed:3};
 const row={slot:'guide.appLimitsV1',revision:2,title:'SB78_APP_LIMITS_V1',body:JSON.stringify(limits),tag:null,photoId:null};
 const db={query:async()=>({rows:[row]})};
 assert.deepEqual(await readAppLimits(db),limits);
 assert.deepEqual((await presentation(db)).appLimits,{revision:2,limits});
 assert.deepEqual(await readAppLimits({query:async()=>({rows:[{...row,body:'invalid'}]})}),defaultAppLimits.limits);
 assert.throws(()=>presentationEdit({slot:row.slot,revision:0,confirmed:true,title:'Fake',body:'{}'}));
});
test('limits admin authenticates before reads or writes',async()=>{
 const s=createRussianAppLimitsAdmin({pool:{query:()=>assert.fail('read before auth'),connect:()=>assert.fail('write before auth')},requireAdmin:async()=>null});
 await assert.rejects(s.get('bad'),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(s.save('bad',{}),{code:'ADMIN_ACCESS_DENIED'});
});
