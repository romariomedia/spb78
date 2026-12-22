import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianAppLimitsAdmin,presentation,readAppLimits} from '../../server/russian-presentation.js';
import {createRussianTrainingService} from '../../server/russian-trainings.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),admin=createRussianAppLimitsAdmin({pool,requireAdmin:async t=>t==='fixture'?{authorized:true,email:'app-limits@example.test'}:null}),uid=randomUUID(),ids=[];
const now=()=>Date.parse('2027-01-05T08:00:00Z'),service=createRussianTrainingService({pool,now,requireCheckinChallenge:false});
const training={title:'Synthetic quota training',sport:'Бег',description:'Synthetic',participantsMax:10,lat:59.9386,lng:30.3141,dateKey:'2027-01-05',time:'13:00',address:'Synthetic test address',participantGender:'any',level:'amateur'};
const ok={confirmed:true,reason:'Synthetic limits'};
try{
 await pool.query("INSERT INTO sb78.users(id,display_name,status,subscription_plan,raw_profile) VALUES($1,'Synthetic quota account','active','free',$2::jsonb)",[uid,JSON.stringify({cityId:'spb'})]);
 const before=await admin.get('fixture'),limits={...before.limits,trainings:1};
 await assert.rejects(admin.save('bad',{revision:before.revision,limits,...ok}),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(admin.save('fixture',{revision:before.revision,limits:{...limits,trainings:0},...ok}),{code:'ADMIN_INVALID_INPUT'});
 const a=await admin.save('fixture',{revision:before.revision,limits,...ok});
 assert.equal(a.revision,before.revision+1);assert.deepEqual((await presentation(pool)).appLimits,a);assert.deepEqual(await readAppLimits(pool),limits);
 const request={requestId:randomUUID(),training};const first=await service.create(uid,request);ids.push(first.training.id);
 assert.equal((await service.create(uid,request)).training.id,first.training.id);
 await assert.rejects(service.create(uid,{...request,requestId:randomUUID()}),{code:'TRAINING_CREATE_LIMIT'});
 await pool.query("UPDATE sb78.users SET subscription_plan='premium',premium_until=$2 WHERE id=$1",[uid,new Date(now()+86400000)]);
 await assert.rejects(service.create(uid,{...request,requestId:randomUUID()}),{code:'TRAINING_CREATE_LIMIT'});
 await assert.rejects(admin.save('fixture',{revision:before.revision,limits,...ok}),{code:'ADMIN_PRESENTATION_CONFLICT'});
 await admin.save('fixture',{revision:a.revision,limits:before.limits,...ok});
 console.log('APP_LIMITS_CI_OK');
}finally{for(const id of ids){await pool.query('DELETE FROM sb78.chats WHERE training_id=$1',[id]);await pool.query('DELETE FROM sb78.trainings WHERE id=$1',[id]);}await pool.query('DELETE FROM sb78.users WHERE id=$1',[uid]);await pool.end();}
