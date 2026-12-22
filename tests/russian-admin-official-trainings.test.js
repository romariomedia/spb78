import test from 'node:test';
import assert from 'node:assert/strict';
import {createRussianOfficialTrainingAdmin} from '../server/russian-admin-official-trainings.js';
import {createRussianAdminStageApp} from '../server/russian-admin-stage-app.js';
const key='a'.repeat(64),token='b'.repeat(64);
const pool={query(){throw Error('Database must not be accessed');},connect(){throw Error('Database must not be connected');}};
const service=createRussianOfficialTrainingAdmin({pool,requireAdmin:async t=>t===token?{authorized:true,email:'fixture@example.test'}:null});
const draft={city:'spb',title:'Fixture training',sport:'Бег',description:'',organizer:'Fixture host',dateKey:'2027-01-05',time:'12:00',address:'Fixture address',venueId:'',venueName:'',venueRentalConfirmed:false,lat:0,lng:0,capacity:10,participantGender:'any',level:'amateur'};
test('official training admin authenticates before reads or writes and rejects out-of-city location',async()=>{
 for(const name of ['list','create','update','action'])await assert.rejects(service[name]('ordinary',{}),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(service.create(token,{requestId:'12345678-1234-1234-1234-123456789012',training:draft,repeatWeeks:2}),{code:'ADMIN_OFFICIAL_COORDINATES'});
 await assert.rejects(service.create(token,{requestId:'12345678-1234-1234-1234-123456789012',training:draft,repeatWeeks:9}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(service.action(token,{id:'tr_fixture',revision:1,operation:'publish',reason:'Fixture reason'}),{code:'ADMIN_INVALID_INPUT'});
});
test('official admin HTTP endpoint requires the private gateway key and bearer session',async()=>{
 const app=createRussianAdminStageApp({auth:{},verification:{},officialTrainings:service,stageKey:key});const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{const u=`http://127.0.0.1:${server.address().port}/official-trainings/list`,request=headers=>fetch(u,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:'{}'});assert.equal((await request({Authorization:'Bearer '+token})).status,404);assert.equal((await request({'X-SB78-Admin-Stage-Key':key})).status,401);assert.equal((await request({'X-SB78-Admin-Stage-Key':key,Authorization:'Bearer '+'c'.repeat(64)})).status,403);}finally{await new Promise(r=>server.close(r));}
});
