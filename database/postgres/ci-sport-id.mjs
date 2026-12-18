import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianSportIdService} from '../../server/russian-sport-id.js';
import {confirmedMedalProgress,grantMedalReward} from '../../server/russian-medal-progress.js';
import {createRussianSportVerificationAdmin} from '../../server/russian-sport-verification-admin.js';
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
 // Verification requests are private, based on the saved passport, and duplicate-safe.
 assert.deepEqual(await service.verificationRequests(a),{requests:[]});
 assert.deepEqual(await service.verificationRequests(b),{requests:[]});
 await service.updatePassport(a,{level:'pro',rankTitle:'Updated rank',declaredAchievements:[{id:'result-one',title:'Synthetic result',verification:'verified'}]});
 for(const officialUrl of ['http://example.test/result','https://user:pass@example.test/result','javascript:alert(1)','not a URL']){
  await assert.rejects(service.requestVerification(a,{claimType:'rank',officialUrl}),{code:'SOCIAL_INVALID_INPUT'});
 }
 await assert.rejects(service.requestVerification(a,{claimType:'trainer',officialUrl:'https://example.test/result'}),{code:'SOCIAL_INVALID_INPUT'});
 await assert.rejects(service.requestVerification(a,{claimType:'achievement',claimId:'missing',officialUrl:'https://example.test/result'}),{code:'SOCIAL_INVALID_INPUT',status:404});
 const submission={claimType:'rank',officialUrl:'https://example.test/result',note:'Private evidence note',title:'Forged title',status:'verified',uid:b};
 const concurrent=await Promise.allSettled([service.requestVerification(a,submission),service.requestVerification(a,submission)]);
 assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(concurrent.find(x=>x.status==='rejected').reason.code,'SOCIAL_VERIFICATION_PENDING');
 const rankRequest=concurrent.find(x=>x.status==='fulfilled').value.request;
 assert.equal(rankRequest.title,'Updated rank');
 assert.equal(rankRequest.status,'pending');
 assert.match(rankRequest.fingerprint,/^[a-f0-9]{64}$/);
 clock+=1000;
 const achievementRequest=(await service.requestVerification(a,{claimType:'achievement',claimId:'result-one',officialUrl:'https://example.test/achievement'})).request;
 assert.equal(achievementRequest.title,'Synthetic result');
 assert.equal(achievementRequest.status,'pending');
 assert.deepEqual((await service.verificationRequests(a)).requests.map(x=>x.id),[achievementRequest.id,rankRequest.id]);
 assert.deepEqual(await service.verificationRequests(b),{requests:[]});
 const privacyPublication=await service.publication(a,{operation:'grant',confirmed:true,version});
 const privacyPassport=(await service.publicPassport(privacyPublication.publicSlug)).sportId;
 assert.equal(privacyPassport.profile.rankVerification,'declared');
 assert.equal(privacyPassport.profile.declaredAchievements[0].verification,'declared');
 for(const privateValue of [rankRequest.id,rankRequest.fingerprint,submission.officialUrl,submission.note,achievementRequest.id]){
  assert.equal(JSON.stringify(privacyPassport).includes(privateValue),false);
  assert.equal(JSON.stringify(await service.state(a)).includes(privateValue),false);
 }
 await service.publication(a,{operation:'revoke'});
 await pool.query("UPDATE sb78.users SET raw_profile=jsonb_set(raw_profile,'{isSuspended}','true'::jsonb) WHERE id=$1",[a]);
 await assert.rejects(service.verificationRequests(a),{code:'SOCIAL_ACCESS_DENIED'});
 await assert.rejects(service.requestVerification(a,submission),{code:'SOCIAL_ACCESS_DENIED'});
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile-'isSuspended' WHERE id=$1",[a]);
 // Admin review is not reachable through the user HTTP API. The fixture
 // authorizer simulates a separate, validated administrator session.
 assert.throws(()=>createRussianSportVerificationAdmin({pool}),{code:'ADMIN_CONFIG_REQUIRED'});
 const admin=createRussianSportVerificationAdmin({pool,now:()=>clock,requireAdmin:async token=>token==='fixture-admin'?{authorized:true,email:'admin@example.test'}:null});
 // Admin queue uses the same independent authorization as review.
 await assert.rejects(admin.list('ordinary-user',{authorized:true}),{code:'ADMIN_ACCESS_DENIED'});
 for(const invalid of [{limit:0},{limit:51},{limit:'2'},{status:'unknown'},{claimType:'unknown'}]){
  await assert.rejects(admin.list('fixture-admin',invalid),{code:'ADMIN_INVALID_INPUT'});
 }
 await assert.rejects(admin.list('fixture-admin',{cursor:'invalid'}),{code:'ADMIN_INVALID_CURSOR'});
 const queueFirst=await admin.list('fixture-admin',{status:'pending',limit:1});
 assert.equal(queueFirst.requests.length,1);
 assert.equal(queueFirst.requests[0].id,achievementRequest.id);
 assert.equal(queueFirst.requests[0].userId,a);
 assert.equal(queueFirst.requests[0].userName,'Synthetic athlete');
 assert.equal(queueFirst.requests[0].requestVersion,achievementRequest.requestVersion);
 assert.ok(queueFirst.nextCursor);
 assert.equal('fingerprint' in queueFirst.requests[0],false);
 assert.equal('raw_profile' in queueFirst.requests[0],false);
 const queueSecond=await admin.list('fixture-admin',{status:'pending',limit:1,cursor:queueFirst.nextCursor});
 assert.equal(queueSecond.requests[0].id,rankRequest.id);
 assert.equal(queueSecond.requests[0].officialUrl,submission.officialUrl);
 assert.equal(queueSecond.nextCursor,null);
 await assert.rejects(admin.list('fixture-admin',{status:'approved',cursor:queueFirst.nextCursor}),{code:'ADMIN_INVALID_CURSOR'});
 assert.deepEqual((await admin.list('fixture-admin',{claimType:'rank'})).requests.map(r=>r.id),[rankRequest.id]);
 const review=(request,operation='approve',note='')=>({userId:a,requestId:request.id,expectedVersion:request.requestVersion,operation,note});
 await assert.rejects(admin.review('ordinary-user',{...review(rankRequest),authorized:true,email:'forged@example.test'}),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(admin.review('fixture-admin',{...review(rankRequest),userId:b}),{code:'ADMIN_VERIFICATION_NOT_FOUND'});
 await assert.rejects(admin.review('fixture-admin',{...review(rankRequest),expectedVersion:'stale'}),{code:'ADMIN_VERIFICATION_STALE'});
 const approvals=await Promise.allSettled([admin.review('fixture-admin',review(rankRequest)),admin.review('fixture-admin',review(rankRequest))]);
 assert.equal(approvals.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(approvals.find(x=>x.status==='rejected').reason.code,'ADMIN_VERIFICATION_STALE');
 const approved=approvals.find(x=>x.status==='fulfilled').value.request;
 assert.equal(approved.status,'approved');
 assert.deepEqual((await admin.list('fixture-admin',{status:'approved'})).requests.map(r=>r.id),[rankRequest.id]);
 assert.deepEqual((await admin.list('fixture-admin',{status:'pending'})).requests.map(r=>r.id),[achievementRequest.id]);
 assert.equal((await service.state(a)).profile.rankVerification,'verified');
 await assert.rejects(service.requestVerification(a,submission),{code:'SOCIAL_VERIFICATION_ALREADY_APPROVED'});
 const approvedPublication=await service.publication(a,{operation:'grant',confirmed:true,version});
 const publicApproved=(await service.publicPassport(approvedPublication.publicSlug)).sportId;
 assert.equal(publicApproved.profile.rankVerification,'verified');
 for(const privateValue of [rankRequest.id,rankRequest.fingerprint,submission.note,submission.officialUrl,approved.requestVersion,'admin@example.test']){
  assert.equal(JSON.stringify(publicApproved).includes(privateValue),false);
 }
 await service.updatePassport(a,{level:'pro',rankTitle:'Updated rank',declaredAchievements:[{id:'result-one',title:'Changed result'}]});
 await assert.rejects(admin.review('fixture-admin',review(achievementRequest)),{code:'ADMIN_VERIFICATION_STALE'});
 await assert.rejects(admin.review('fixture-admin',review(achievementRequest,'reject','x')),{code:'ADMIN_INVALID_INPUT'});
 const rejected=(await admin.review('fixture-admin',review(achievementRequest,'reject','Result changed'))).request;
 assert.equal(rejected.status,'rejected');
 const resubmitted=(await service.requestVerification(a,{claimType:'achievement',claimId:'result-one',officialUrl:'https://example.test/updated'})).request;
 assert.notEqual(resubmitted.requestVersion,achievementRequest.requestVersion);
 await assert.rejects(admin.review('fixture-admin',review(achievementRequest)),{code:'ADMIN_VERIFICATION_STALE'});
 await admin.review('fixture-admin',review(resubmitted));
 assert.equal((await service.state(a)).profile.declaredAchievements[0].verification,'verified');
 await service.updatePassport(a,{level:'pro',rankTitle:'Updated rank',declaredAchievements:[{id:'result-one',title:'Different result'}]});
 assert.equal((await service.state(a)).profile.declaredAchievements[0].verification,'declared');
 await admin.review('fixture-admin',review(approved,'revoke','Verification withdrawn'));
 assert.equal((await service.state(a)).profile.rankVerification,'declared');
 assert.equal((await service.publicPassport(approvedPublication.publicSlug)).sportId.profile.rankVerification,'declared');
 await service.publication(a,{operation:'revoke'});
 const decisions=await pool.query('SELECT action,admin_email FROM sb78.admin_audit WHERE entity_id=ANY($1::varchar[])',[ [rankRequest.id,achievementRequest.id] ]);
 assert.equal(decisions.rows.length,4);
 assert.ok(decisions.rows.every(r=>r.admin_email==='admin@example.test'));
 await assert.rejects(pool.query("DELETE FROM sb78.admin_audit WHERE entity_id=$1",[rankRequest.id]),{code:'42501'});
 // A migrated or corrupted display aggregate must not create progress or value.
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile||$2::jsonb WHERE id=$1",[a,JSON.stringify({totalWorkouts:999,totalDailyMedals:999,medalProgress:{tier:'gold',cycleDays:99,cycleWorkouts:99,totals:{bronze:99,silver:99,gold:99},cyclesCompleted:{bronze:99,silver:99,gold:99},lastClaimDayKey:'2026-12-01',hasWorkoutEver:true}})]);
 const safeState=await service.state(a);assert.equal(safeState.progress.tier,'bronze');assert.equal(safeState.medals,0);assert.equal(safeState.progress.cycleWorkouts,0);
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
 // Synthetic immutable training-credit rows; actual check-in and credit are tested separately.
 clock=Date.parse('2027-02-01T12:00:00Z');
 for(const [tier,workouts,days,next] of [['bronze',1,5,'silver'],['silver',3,7,'gold']]){
  for(let i=0;i<7;i++){
   if(i<workouts){
    await pool.query("INSERT INTO sb78.training_credits(user_id,credit_day,credited_at,training_id,source) VALUES($1,($2::timestamptz AT TIME ZONE 'Europe/Moscow')::date,$2,$3,'participant-completion')",[a,new Date(clock),randomUUID()]);
   }
   result=await service.claim(a);
   clock+=86400000;
  }
  assert.equal(result.tierEarned,tier);
  assert.equal(result.promo.days,days);
  assert.equal(result.newTier,next);
 }
 // Gold accepts exactly 25 distinct login days in 30 calendar days, with five gaps.
 const credit=async(trainingId=randomUUID())=>pool.query("INSERT INTO sb78.training_credits(user_id,credit_day,credited_at,training_id,source) VALUES($1,($2::timestamptz AT TIME ZONE 'Europe/Moscow')::date,$2,$3,'participant-completion')",[a,new Date(clock),trainingId]);
 const gaps=new Set([1,4,8,12,16]);
 const beforeGold=(await service.rewards(a)).rewards.length;
 for(let i=0;i<30;i++){
  if(i<14)await credit();
  if(!gaps.has(i)){
   result=await service.claim(a);
   if(i<29)assert.equal(result.promo,null);
  }
  if(i===28){assert.equal(result.progress.cycleDays,24);assert.equal(result.progress.cycleWorkouts,14);}
  if(i<29)clock+=86400000;
 }
 assert.equal(result.tierEarned,'gold');assert.equal(result.promo.days,30);assert.equal(result.progress.cycleDays,0);assert.equal(result.progress.cycleWorkouts,0);
 assert.equal((await service.rewards(a)).rewards.length,beforeGold+1);
 assert.equal((await service.claim(a)).promo,null);
 clock+=86400000;
 // Duplicate credits and stale counters cannot count as fourteen distinct workouts.
 // 25 login days and thirteen workouts must not grant a reward.
 const duplicateTraining=randomUUID();
 for(let i=0;i<29;i++){
  if(i<13)await credit(i===12?duplicateTraining:randomUUID());
  if(i===13)await credit(duplicateTraining);
  if(!gaps.has(i)||i===16){
   result=await service.claim(a);assert.equal(result.promo,null);
  }
  if(i<28)clock+=86400000;
 }
 assert.equal(result.progress.cycleDays,25);assert.equal(result.progress.cycleWorkouts,13);
 // The final confirmed training can complete today's cycle after the login.
 // Exercise the same transactional award helper used by training credit.
 clock+=60*1000;
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  await db.query('SELECT id FROM sb78.users WHERE id=$1 FOR UPDATE',[a]);
  await db.query("INSERT INTO sb78.training_credits(user_id,credit_day,credited_at,training_id,source) VALUES($1,($2::timestamptz AT TIME ZONE 'Europe/Moscow')::date,$2,$3,'participant-completion')",[a,new Date(clock),randomUUID()]);
  const eligible=await confirmedMedalProgress(db,a,clock);assert.equal(eligible.cycleDays,25);assert.equal(eligible.cycleWorkouts,14);
  assert.equal((await grantMedalReward(db,a,clock,eligible)).days,30);
  assert.equal(await grantMedalReward(db,a,clock,eligible),null);
  const after=await confirmedMedalProgress(db,a,clock);assert.equal(after.cycleDays,0);assert.equal(after.cycleWorkouts,0);
  await db.query('COMMIT');
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 assert.equal((await service.rewards(a)).rewards.length,beforeGold+2);
 // The rolling window expires both a login and training on day 31.
 clock+=86400000;
 await credit();await service.claim(a);
 clock+=29*86400000;
 assert.equal((await service.state(a)).progress.cycleDays,1);assert.equal((await service.state(a)).progress.cycleWorkouts,1);
 clock+=86400000;
 assert.equal((await service.state(a)).progress.cycleDays,0);assert.equal((await service.state(a)).progress.cycleWorkouts,0);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile||'{\"isDemo\":true}'::jsonb WHERE id=$1",[b]);
 await assert.rejects(service.claim(b),{code:'SOCIAL_ACCESS_DENIED'});
 console.log('Sport ID integration passed: immutable streak and training credits, no aggregate or duplicate grant');
}finally{await pool.end();}
