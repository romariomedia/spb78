import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianSportIdService} from '../../server/russian-sport-id.js';
import {createRussianAscentAdmin} from '../../server/russian-ascent.js';
import {createRussianTrainingService} from '../../server/russian-trainings.js';
import {createRussianRewards} from '../../server/russian-rewards.js';
import {BETA_END} from '../../shared/access-policy.js';
import {medalDay} from '../../server/russian-medal-progress.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),day=86400000;
const [eligible,medalsShort,workoutsShort,forged,demo,suspended,creditFinal,medalFinal]=Array.from({length:8},()=>randomUUID());
const users=[eligible,medalsShort,workoutsShort,forged,demo,suspended,creditFinal,medalFinal],trainingId=randomUUID();
const post=BETA_END+12*3600000,oldUntil=post+20*day;
let clock=BETA_END-1;
const sportId=createRussianSportIdService({pool,now:()=>clock});
const admin=createRussianAscentAdmin({pool,now:()=>clock,requireAdmin:async token=>token==='fixture'?{authorized:true,email:'ascent-admin@example.test'}:null});
const training=createRussianTrainingService({pool,now:()=>clock});
const rewards=createRussianRewards({pool,sportId,now:()=>clock});
async function seedClaims(uid,n,at=clock){
 await pool.query(`INSERT INTO sb78.daily_medal_claims(user_id,claim_day,tier,created_at)
 SELECT $1,((($2::timestamptz-i*interval '24 hours') AT TIME ZONE 'Europe/Moscow')::date),'bronze',$2::timestamptz-i*interval '24 hours' FROM generate_series(0,$3::int-1) i`,[uid,new Date(at),n]);
}
async function seedCredits(uid,n,at=clock){
 // Unique prior days and IDs, from the immutable ledger rather than user counters.
 await pool.query(`INSERT INTO sb78.training_credits(user_id,credit_day,credited_at,training_id,source)
 SELECT $1::varchar,((($2::timestamptz-i*interval '24 hours') AT TIME ZONE 'Europe/Moscow')::date),$2::timestamptz-i*interval '24 hours',$1::varchar||'-fixture-'||i,'participant-completion' FROM generate_series(1,$3::int) i`,[uid,new Date(at),n]);
}
const state=uid=>sportId.state(uid).then(x=>x.ascent);
async function ledger(uid){return (await pool.query("SELECT amount_rub::int AS amount,payment_id,payload FROM sb78.billing_ledger WHERE owner_user_id=$1 AND event_type='premium_ascent_grant'",[uid])).rows;}
try{
 for(const uid of users){const raw={totalDailyMedals:999,totalWorkouts:999,ascent:{level:30,eligible:true}};if(uid===demo)raw.isDemo=true;if(uid===suspended)raw.isSuspended=true;await pool.query("INSERT INTO sb78.users(id,display_name,status,raw_profile,premium_until) VALUES($1,'Synthetic summit athlete','active',$2::jsonb,$3)",[uid,JSON.stringify(raw),uid===eligible?new Date(oldUntil):null]);}
 for(const [uid,m,w] of [[eligible,203,100],[medalsShort,202,100],[workoutsShort,203,99],[demo,203,100],[suspended,203,100],[creditFinal,203,99],[medalFinal,202,100]]){await seedClaims(uid,m);await seedCredits(uid,w);}
 // Duplicate historical training ID and a future credit cannot promote the user.
 const prior=new Date(clock-110*day),future=new Date(post+2*day);
 await pool.query("INSERT INTO sb78.training_credits(user_id,credit_day,credited_at,training_id,source) VALUES($1,($2::timestamptz AT TIME ZONE 'Europe/Moscow')::date,$2,$3,'participant-completion')",[workoutsShort,prior,workoutsShort+'-fixture-1']);
 await pool.query("INSERT INTO sb78.training_credits(user_id,credit_day,credited_at,training_id,source) VALUES($1,($2::timestamptz AT TIME ZONE 'Europe/Moscow')::date,$2,$3,'participant-completion')",[workoutsShort,future,'future-fixture']);
 await pool.query("INSERT INTO sb78.daily_medal_claims(user_id,claim_day,tier,created_at) VALUES($1,($2::timestamptz AT TIME ZONE 'Europe/Moscow')::date,'bronze',$2)",[medalsShort,future]);
 assert.equal((await admin.state('fixture')).enabled,false);
 assert.deepEqual(await state(forged),{medals:0,workouts:0,level:1,eligible:false,rewardEnabled:false,reward:null});
 assert.equal((await state(medalsShort)).level,29);assert.equal((await state(workoutsShort)).level,29);assert.equal((await state(workoutsShort)).workouts,99);
 assert.equal((await state(demo)).level,30);assert.equal((await state(demo)).eligible,false);assert.equal((await state(demo)).reward,null);await assert.rejects(sportId.ascentClaim(demo),{code:'SOCIAL_ACCESS_DENIED'});await assert.rejects(sportId.state(suspended),{code:'SOCIAL_ACCESS_DENIED'});await assert.rejects(sportId.ascentClaim(suspended),{code:'SOCIAL_ACCESS_DENIED'});
 assert.equal((await state(eligible)).eligible,true);assert.equal((await sportId.ascentClaim(eligible)).ascent.reward,null);assert.equal((await ledger(eligible)).length,0);
 await assert.rejects(admin.state('bad'),{code:'ADMIN_ACCESS_DENIED'});await assert.rejects(admin.setEnabled('bad',{enabled:true}),{code:'ADMIN_ACCESS_DENIED'});
 await admin.setEnabled('fixture',{enabled:true});assert.equal((await state(eligible)).rewardEnabled,false);assert.equal((await sportId.ascentClaim(eligible)).ascent.reward,null,'No pre-beta awards even if enabled');
 clock=post;
 assert.equal((await state(eligible)).rewardEnabled,true);assert.equal((await state(eligible)).reward,null,'GET state is read-only');
 assert.equal((await sportId.ascentClaim(medalsShort)).ascent.reward,null);assert.equal((await sportId.ascentClaim(workoutsShort)).ascent.reward,null);
 await assert.rejects(sportId.ascentClaim(forged,{userId:eligible,medals:203}),{code:'SOCIAL_INVALID_INPUT'});
 const attempts=await Promise.all([sportId.ascentClaim(eligible),sportId.ascentClaim(eligible),sportId.claim(eligible),sportId.claim(eligible)]);
 const granted=(await state(eligible)).reward;assert.equal(granted.merchStatus,'pending');assert.equal(Date.parse(granted.premiumUntil),oldUntil+100*day);
 assert.equal(attempts.every(r=>r.ascent.reward?.premiumUntil===granted.premiumUntil),true);
 assert.equal((await ledger(eligible)).length,1);assert.equal((await ledger(eligible))[0].amount,0);assert.equal((await ledger(eligible))[0].payment_id,null);
 assert.equal((await sportId.claim(eligible)).ascent.reward.premiumUntil,granted.premiumUntil);assert.equal((await state(forged)).reward,null);
 const box=await rewards.state(eligible);assert.equal(box.boxEligibleUntil,null,'Ascent gift is not paid BOX time');assert.equal(box.boxPaidUntil,null);
 const finalMedal=await sportId.claim(medalFinal);assert.equal(finalMedal.ascent.level,30);assert.equal(finalMedal.ascent.reward.merchStatus,'pending');assert.equal((await ledger(medalFinal)).length,1);
 // A previously qualified user can receive the grant through a repeated daily claim.
 // Qualification came from the ledger while feature was disabled; not from profile caches.
 await admin.setEnabled('fixture',{enabled:false});
 clock=post+day;await seedClaims(medalsShort,1); // final login, recorded with disabled reward
 assert.equal((await sportId.claim(medalsShort)).rewardGiven,false);assert.equal((await state(medalsShort)).reward,null);
 await admin.setEnabled('fixture',{enabled:true});
 const repeated=await sportId.claim(medalsShort);assert.equal(repeated.rewardGiven,false);assert.equal(repeated.ascent.level,30);assert.equal(repeated.ascent.reward.merchStatus,'pending');
 // Real completed training grant is the trigger; mere membership/check-in is not.
 const starts=new Date(clock-3600000),completed=new Date(clock-60000);
 await pool.query("INSERT INTO sb78.trainings(id,owner_user_id,title,sport,status,starts_at,source_payload) VALUES($1,$2,'Synthetic final workout','football','completed',$3,$4::jsonb)",[trainingId,creditFinal,starts,JSON.stringify({dateKey:medalDay(clock),locationName:'Санкт-Петербург',cityId:'spb',completedAt:completed.toISOString()})]);
 await pool.query("INSERT INTO sb78.training_members(training_id,user_id,role,status,checked_in_at) VALUES($1,$2,'organizer','joined',$3)",[trainingId,creditFinal,starts]);
 assert.equal((await state(creditFinal)).workouts,99);assert.equal((await state(creditFinal)).reward,null);
 await training.credit(creditFinal,{trainingId,source:'organizer-completion'});assert.equal((await state(creditFinal)).level,30);assert.equal((await state(creditFinal)).reward.merchStatus,'pending');assert.equal((await ledger(creditFinal)).length,1);
 await assert.rejects(training.credit(creditFinal,{trainingId,source:'organizer-completion'}),{code:'TRAINING_ALREADY_CREDITED'});assert.equal((await ledger(creditFinal)).length,1);
 const list=await admin.state('fixture');assert.ok(list.items.some(r=>r.userId===eligible&&r.merchStatus==='pending'));assert.equal(list.items.some(r=>r.userId===demo||r.userId===suspended),false);
 await assert.rejects(admin.setMerch('bad',{userId:eligible,status:'ready'}),{code:'ADMIN_ACCESS_DENIED'});await assert.rejects(admin.setMerch('fixture',{userId:eligible,status:'fulfilled'}),{code:'ADMIN_ASCENT_INVALID_TRANSITION'});
 const ready=await admin.setMerch('fixture',{userId:eligible,status:'ready'});assert.equal(ready.merchStatus,'ready');assert.deepEqual(await admin.setMerch('fixture',{userId:eligible,status:'ready'}),ready);
 const fulfilled=await admin.setMerch('fixture',{userId:eligible,status:'fulfilled'});assert.equal(fulfilled.merchStatus,'fulfilled');assert.equal((await state(eligible)).reward.merchStatus,'fulfilled');await assert.rejects(admin.setMerch('fixture',{userId:eligible,status:'pending'}),{code:'ADMIN_ASCENT_INVALID_TRANSITION'});
 const audits=(await pool.query("SELECT action FROM sb78.admin_audit WHERE admin_email='ascent-admin@example.test' ORDER BY created_at,id")).rows.map(r=>r.action);assert.equal(audits.filter(a=>a==='ascent.merch.update').length,2);assert.equal(audits.filter(a=>a==='ascent.settings.update').length,3);
 await assert.rejects(pool.query("UPDATE sb78.ascent_rewards SET premium_until=now() WHERE user_id=$1",[eligible]),{code:'42501'});
 await assert.rejects(pool.query("DELETE FROM sb78.ascent_rewards WHERE user_id=$1",[eligible]),{code:'42501'});
 console.log('Ascent: real lifetime ledger, disabled/beta gates, claim and training triggers, concurrency, 100-day extension, no BOX, reviewed merch, audit/ACL passed');
}finally{
 // Never leave the launch switch enabled or exercise customer data.
 await admin.setEnabled('fixture',{enabled:false});
 await pool.query('DELETE FROM sb78.trainings WHERE id=$1',[trainingId]);
 await pool.query('DELETE FROM sb78.users WHERE id=ANY($1::varchar[])',[users]);await pool.end();
}
