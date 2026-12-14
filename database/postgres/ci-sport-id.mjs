import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianSportIdService} from '../../server/russian-sport-id.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool();
const a=randomUUID(),b=randomUUID();
let clock=Date.parse('2026-12-20T12:00:00Z');
const service=createRussianSportIdService({pool,now:()=>clock});
try{
 for(const id of [a,b])await pool.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic athlete','active')",[id]);
 const initialState=await service.state(a);
 assert.equal(initialState.medals,0);
 assert.equal(initialState.profile.level,'beginner');
 const edited=await service.updatePassport(a,{level:'pro',rankTitle:'Synthetic rank',yearsExperience:12,publicEnabled:true,publicSlug:'forged-public-slug',totalDailyMedals:999,premiumUntil:'2099-01-01',declaredAchievements:[{title:'Synthetic result',verification:'verified'}]});
 assert.equal(edited.profile.level,'pro');
 assert.equal(edited.profile.publicEnabled,false);
 assert.equal(edited.profile.publicSlug,'');
 assert.equal(edited.profile.declaredAchievements[0].verification,'declared');
 const saved=await service.state(a);
 assert.equal(saved.medals,0);
 assert.equal(saved.premiumUntil,null);
 assert.equal(saved.profile.rankTitle,'Synthetic rank');
 assert.equal((await service.state(b)).profile.level,'beginner');
 await assert.rejects(service.updatePassport(a,{mainSport:'unlisted-sport'}),{code:'SOCIAL_INVALID_INPUT'});
 const version='SB78-SPORT-ID-PUBLIC-2026-10-26';
 await assert.rejects(service.publication(a,{operation:'grant',confirmed:false,version}),{code:'SOCIAL_CONSENT_REQUIRED'});
 const publication=await service.publication(a,{operation:'grant',confirmed:true,version});
 const slug=publication.publicSlug;
 const published=(await service.publicPassport(slug)).sportId;
 assert.equal(published.profile.rankTitle,'Synthetic rank');
 assert.equal(published.profile.rankVerification,'declared');
 assert.equal(published.profile.declaredAchievements[0].verification,'declared');
 assert.deepEqual(Object.keys(published).sort(),['achievements','identity','officialResults','profile','public','stats']);
 assert.deepEqual(Object.keys(published.identity),['name']);
 assert.deepEqual(Object.keys(published.stats),['totalWorkouts']);
 await service.updatePassport(a,{level:'pro',rankTitle:'Updated rank',publicSlug:'forged',publicEnabled:false});
 assert.equal((await service.publicPassport(slug)).sportId.profile.rankTitle,'Updated rank');
 await service.publication(a,{operation:'revoke'});
 await assert.rejects(service.publicPassport(slug),{code:'SOCIAL_PASSPORT_NOT_FOUND'});
 const renewed=await service.publication(a,{operation:'grant',confirmed:true,version});
 assert.notEqual(renewed.publicSlug,slug);
 await assert.rejects(service.publicPassport(slug),{code:'SOCIAL_PASSPORT_NOT_FOUND'});
 await service.publication(a,{operation:'revoke'});
 const audit=await pool.query('SELECT action FROM sb78.sport_passport_consent_events WHERE user_id=$1',[a]);
 assert.equal(audit.rows.filter(r=>r.action==='grant').length,2);
 assert.equal(audit.rows.filter(r=>r.action==='revoke').length,2);
 const first=await Promise.all([service.claim(a),service.claim(a)]);
 assert.equal(first.filter(r=>r.rewardGiven).length,1);
 let result;
 for(let i=1;i<=6;i++){clock+=86400000;result=await service.claim(a);}
 assert.equal(result.medals,7);
 assert.equal(result.promo.days,5);
 const code=result.promo.code;
 assert.equal((await service.rewards(a)).rewards.length,1);
 assert.deepEqual((await service.rewards(b)).rewards,[]);
 await assert.rejects(service.redeem(a,{code}),{code:'SOCIAL_REWARD_NOT_AVAILABLE'});
 clock=Date.parse('2027-01-01T00:00:00+03:00');
 await assert.rejects(service.redeem(b,{code}),{code:'SOCIAL_REWARD_NOT_FOUND'});
 await pool.query('UPDATE sb78.users SET premium_until=$2 WHERE id=$1',[a,new Date(clock+12*86400000)]);
 const redeemed=await Promise.allSettled([service.redeem(a,{code}),service.redeem(a,{code})]);
 assert.equal(redeemed.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(redeemed.find(r=>r.status==='rejected').reason.code,'SOCIAL_REWARD_ALREADY_REDEEMED');
 assert.equal(redeemed.find(r=>r.status==='fulfilled').value.premiumUntil,new Date(clock+17*86400000).toISOString());
 assert.ok((await service.rewards(a)).rewards[0].redeemedAt);
 const reset=await service.claim(a);
 assert.equal(reset.streak,1);
 assert.equal(reset.medals,8);
 // Synthetic verified workout state; training credit is tested separately.
 clock=Date.parse('2027-02-01T12:00:00Z');
 for(const [tier,workouts,days,next] of [['bronze',1,5,'silver'],['silver',3,7,'gold'],['gold',5,30,'gold']]){
  for(let i=0;i<7;i++){
   if(i<workouts){
    await pool.query("UPDATE sb78.users SET raw_profile=jsonb_set(jsonb_set(jsonb_set(raw_profile,'{medalProgress,cycleWorkouts}',to_jsonb(COALESCE((raw_profile#>>'{medalProgress,cycleWorkouts}')::int,0)+1)),'{medalProgress,hasWorkoutEver}','true'::jsonb),'{medalProgress,lastWorkoutDayKey}',to_jsonb($2::text)) WHERE id=$1",[a,new Date(clock).toISOString().slice(0,10)]);
   }
   result=await service.claim(a);
   clock+=86400000;
  }
  assert.equal(result.tierEarned,tier);
  assert.equal(result.promo.days,days);
  assert.equal(result.newTier,next);
 }
 console.log('Sport ID integration passed');
}finally{await pool.end();}
