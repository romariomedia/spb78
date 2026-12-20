import {createFreshRegistrationService} from '../../server/russian-fresh-account.js';
import {USER_LEGAL_VERSION} from '../../shared/legal-version.js';
import {boxPushRecipient} from '../../server/russian-box-notifications.js';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianRewards,createRussianRewardsAdmin} from '../../server/russian-rewards.js';
import {BETA_END} from '../../shared/access-policy.js';
import {createRussianTrainingService} from '../../server/russian-trainings.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),a=randomUUID(),b=randomUUID(),c=randomUUID();
const day=86400000,checkpoint=BETA_END+30*day;
let clock=checkpoint-1;
async function paid(uid,start,processed=start,giftDays=0){
 const id=randomUUID().replaceAll('-','').repeat(2);
 await pool.query(`INSERT INTO sb78.premium_payment_intents
  (id,owner_user_id,plan,days,amount_rub,currency,pricing_revision,provider_payment_id,state,created_at,processed_at,premium_until)
  VALUES($1,$2,'monthly',30,790,'RUB',1,$3,'fulfilled',$4,$4,$5)`,
  [id,uid,randomUUID(),new Date(processed),new Date(start+(30+giftDays)*day)]);
}
async function credit(uid,when,start=when-3600000){
 const id=randomUUID();
 await pool.query(`INSERT INTO sb78.trainings(id,owner_user_id,title,sport,description,starts_at,latitude,longitude,gender_filter,source_payload)
  SELECT $1,$2,title,sport,description,$3,latitude,longitude,gender_filter,source_payload
  FROM sb78.trainings WHERE owner_user_id=$4 LIMIT 1`,[id,uid,new Date(start),a]);
 await pool.query("INSERT INTO sb78.training_credits(user_id,credit_day,credited_at,training_id,source) VALUES($1,($2::timestamptz AT TIME ZONE 'Europe/Moscow')::date,$2,$3,'participant-completion')",[uid,new Date(when),id]);
}
const sportId={rewards:async()=>({rewards:[]}),redeem:async()=>{throw Error('Unexpected medal code');}};
const rewards=createRussianRewards({pool,sportId,testPayments:true,now:()=>clock});
const admin=createRussianRewardsAdmin({pool,now:()=>clock,requireAdmin:async token=>token==='fixture'?{authorized:true,email:'admin@example.test'}:null});
async function price(id,cost=0){
 await pool.query("INSERT INTO sb78.box_cost_events(stock_id,revision,funding,cost_kopecks,reason,recorded_at) VALUES($1,1,$2,$3,'Fixture confirmed cost',$4)",[id,cost?'platform':'partner',cost,new Date(clock)]);
}
const stock={id:randomUUID(),tier:7,category:'premium',title:'Synthetic 5 days',description:'Synthetic inventory only',location:'Online',premiumDays:5,confirmedAvailable:true,confirmedExistingCustomers:true,confirmedTerms:true};
const promo={requestId:randomUUID(),userId:a,days:7,title:'Synthetic partner promo'};
try{
 for(const [id,n] of [[a,0],[b,0],[c,99]])await pool.query("INSERT INTO sb78.users(id,display_name,status,premium_until,raw_profile) VALUES($1,'Synthetic rewards user','active',$2,$3::jsonb)",[id,new Date(checkpoint+30*86400000),JSON.stringify({totalWorkouts:n})]);
 // Drive the real training lifecycle, not synthetic profile counters.
 // Two adjacent paid periods. The second payment is made early.
 for(const uid of [a,b]){await paid(uid,BETA_END);await paid(uid,checkpoint,checkpoint-day);}
 let trainClock;
 const trainingService=createRussianTrainingService({pool,now:()=>trainClock});
 for(let i=0;i<28;i++){
  trainClock=checkpoint-(28-i)*86400000+12*3600000;
  const training={title:'Synthetic BOX journey',sport:'football',participantsMax:2,lat:59.9386,lng:30.3141,dateKey:new Date(trainClock+3*3600000).toISOString().slice(0,10),time:'13:00'};
  const {training:{id:trainingId}}=await trainingService.create(a,{training,requestId:randomUUID()});
  if(i<7)await trainingService.membership(b,{trainingId,joined:true});
  trainClock+=61*60000;
  const challengeA=(await trainingService.checkinChallenge(a,{trainingId},'a'.repeat(64))).challenge;
  await trainingService.checkin(a,{trainingId,lat:training.lat,lng:training.lng,challenge:challengeA},'a'.repeat(64));
  if(i<7){const challengeB=(await trainingService.checkinChallenge(b,{trainingId},'b'.repeat(64))).challenge;await trainingService.checkin(b,{trainingId,lat:training.lat,lng:training.lng,challenge:challengeB},'b'.repeat(64));}
  await assert.rejects(trainingService.complete(a,{trainingId}),{code:'TRAINING_TOO_SHORT'});
  trainClock+=15*60000;
  await trainingService.complete(a,{trainingId});
  if(i===0)await pool.query("UPDATE sb78.users SET raw_profile=raw_profile||$2::jsonb WHERE id=$1",[a,JSON.stringify({lastTrainingCredit:{dayKey:new Date(trainClock+3*3600000).toISOString().slice(0,10)}})]);
  await trainingService.credit(a,{trainingId,source:'organizer-completion'});
  if(i<7)await trainingService.credit(b,{trainingId,source:'participant-completion'});
 }
 // Repeated training patterns are signals only: they neither revoke grants
 // nor change the user's Premium/BOX state. No direct user API exposes them.
 await assert.rejects(admin.listTrainingIntegrity('user'),{code:'ADMIN_ACCESS_DENIED'});
 const signals=(await admin.listTrainingIntegrity('fixture')).items;
 assert.ok(signals.some(x=>x.userId===a&&x.kind==='repeated_solo'));
 assert.ok(signals.some(x=>x.userId===b&&x.kind==='repeated_pair'));
 const pairSignal=signals.find(x=>x.userId===a&&x.kind==='repeated_pair');
 assert.ok(pairSignal);
 assert.equal(pairSignal.evidenceCount,5);
 assert.equal(pairSignal.outcome,null);
 assert.ok(!JSON.stringify(signals).includes('latitude')&&!JSON.stringify(signals).includes('claim_code'));
 await assert.rejects(admin.reviewTrainingIntegrity('user',{id:pairSignal.id,outcome:'cleared',confirmed:true}),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(admin.reviewTrainingIntegrity('fixture',{id:pairSignal.id,outcome:'cleared',confirmed:false}),{code:'ADMIN_INVALID_INPUT'});
 const review={id:pairSignal.id,outcome:'cleared',confirmed:true};
 const reviewed=await Promise.all([admin.reviewTrainingIntegrity('fixture',review),admin.reviewTrainingIntegrity('fixture',review)]);
 assert.equal(reviewed.filter(x=>x.changed).length,1);
 assert.equal((await admin.listTrainingIntegrity('fixture',{filter:'reviewed'})).items.find(x=>x.id===pairSignal.id).outcome,'cleared');
 assert.ok(!(await admin.listTrainingIntegrity('fixture',{filter:'pending'})).items.some(x=>x.id===pairSignal.id));
 await assert.rejects(admin.reviewTrainingIntegrity('fixture',{...review,outcome:'follow_up'}),{code:'ADMIN_INTEGRITY_CONFLICT'});
 const retired=randomUUID(),fresh=randomUUID();
 for(const [id,days] of [[retired,31],[fresh,1]])await pool.query("INSERT INTO sb78.training_integrity_signals(id,user_id,training_id,kind,signal_day,occurred_at,evidence_count) SELECT $1,$2,'synthetic-retention','location_conflict',((statement_timestamp()-$3::integer*interval '1 day') AT TIME ZONE 'UTC')::date,statement_timestamp()-$3::integer*interval '1 day',1",[id,c,days]);
 await pool.query('SELECT sb78.purge_expired_training_integrity(500)');
 assert.deepEqual((await pool.query('SELECT id FROM sb78.training_integrity_signals WHERE id=ANY($1::uuid[])',[[retired,fresh]])).rows,[{id:fresh}]);
 assert.equal((await rewards.state(a)).totalWorkouts,28);
 assert.equal((await rewards.state(b)).totalWorkouts,7);
 const realOnly=createRussianRewards({pool,sportId,now:()=>clock});
 assert.equal((await realOnly.state(a)).totalWorkouts,0);
 assert.equal((await rewards.state(c)).totalWorkouts,0);
 assert.equal((await rewards.state(a)).boxEnabled,false);
 await assert.rejects(admin.state('user'),{code:'ADMIN_ACCESS_DENIED'});
 assert.equal((await admin.state('fixture')).stock.length,3);
 await assert.rejects(admin.addStock('user',stock),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(admin.addStock('fixture',{...stock,confirmedAvailable:false}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(admin.addStock('fixture',{...stock,confirmedExistingCustomers:false}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(admin.addStock('fixture',{...stock,confirmedTerms:false}),{code:'ADMIN_INVALID_INPUT'});
 const ticketReview={benefitSummary:'One reserved event ticket, no extra charge',evidenceReference:'Fixture agreement 01',discountKind:null,discountValue:null};
 let ticket={review:ticketReview,id:randomUUID(),tier:28,category:'ticket',title:'Synthetic sports ticket',description:'Reserved for one winner, no first-order requirement',location:'Fixture venue',provider:'Synthetic partner',redemptionInstructions:'Present internal claim code to fixture office',validUntil:new Date(checkpoint+2*86400000).toISOString(),confirmedAvailable:true,confirmedExistingCustomers:true,confirmedTerms:true};
 await assert.rejects(admin.addStock('fixture',{...ticket,review:undefined}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(admin.addStock('fixture',{...ticket,review:{...ticketReview,evidenceReference:''}}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(admin.addStock('fixture',{...ticket,provider:''}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(admin.addStock('fixture',{...ticket,validUntil:new Date(BETA_END).toISOString()}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(admin.addStock('fixture',{...ticket,redemptionInstructions:''}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(admin.addStock('fixture',{...ticket,partnerOwnerId:c}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(admin.addStock('fixture',{...ticket,partnerOwnerId:randomUUID(),confirmedPartnerOwner:true}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(admin.addStock('fixture',{...stock,partnerOwnerId:c,confirmedPartnerOwner:true}),{code:'ADMIN_INVALID_INPUT'});
 const short={...ticket,id:randomUUID(),tier:14,validUntil:new Date(checkpoint+60000).toISOString()};
 assert.equal((await admin.addStock('fixture',short)).created,true);
 assert.equal((await admin.addStock('fixture',ticket)).created,true);
 await assert.rejects(admin.addStock('fixture',{...ticket,provider:'Different partner'}),{code:'ADMIN_REWARD_CONFLICT'});
 const oldTicket=ticket;
 ticket={...ticket,id:randomUUID(),replaceId:oldTicket.id,title:'Replacement sports ticket',partnerOwnerId:c,confirmedPartnerOwner:true};
 assert.equal((await admin.addStock('fixture',ticket)).created,true);
 assert.equal((await admin.addStock('fixture',ticket)).created,false);
 await assert.rejects(admin.addStock('fixture',{...ticket,partnerOwnerId:b}),{code:'ADMIN_REWARD_CONFLICT'});
 await assert.rejects(admin.analytics('user'),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(rewards.partnerAnalytics(c,{days:1}),{code:'SOCIAL_INVALID_INPUT'});
 const group=(snapshot)=>snapshot.groups.find(x=>x.category==='ticket');
 assert.equal(group(await rewards.partnerAnalytics(c)).available,1);
 assert.equal(group(await rewards.partnerAnalytics(b,{partnerOwnerId:c})).available,0);
 assert.equal(group(await admin.analytics('fixture',{partnerOwnerId:c})).available,1);
 await assert.rejects(admin.addStock('fixture',{...ticket,id:randomUUID()}),{code:'ADMIN_REWARD_CONFLICT'});
 await assert.rejects(admin.listStock('user',{}),{code:'ADMIN_ACCESS_DENIED'});
 const list=await admin.listStock('fixture',{tier:28,status:'available'});
 assert.ok(list.items.some(x=>x.id===ticket.id&&x.partnerOwnerId===c&&x.replacesStockId===oldTicket.id&&!('claim_code' in x)&&!('code' in x)));
 assert.ok((await admin.listStock('fixture',{tier:28,status:'withdrawn'})).items.some(x=>x.id===oldTicket.id));
 const extra={...oldTicket,id:randomUUID()};
 await admin.addStock('fixture',extra);
 await assert.rejects(admin.withdrawStock('user',{id:extra.id,reason:'Synthetic'}),{code:'ADMIN_ACCESS_DENIED'});
 assert.equal((await admin.withdrawStock('fixture',{id:extra.id,reason:'Synthetic'})).changed,true);
 assert.equal((await admin.withdrawStock('fixture',{id:extra.id,reason:'Synthetic'})).changed,false);
 assert.ok(!(await admin.listStock('fixture',{tier:28,status:'available'})).items.some(x=>x.id===extra.id));
 // Simulate pre-policy inventory. It must remain excluded from a new claim.
 await pool.query("INSERT INTO sb78.box_stock(id,tier,category,title,description,location,claim_code,created_at) VALUES($1,14,'coupon','Legacy fixture','Unverified','Fixture',$2,$3)",[randomUUID(),'LEGACY-'+randomUUID(),new Date(clock)]);
 assert.equal((await admin.addStock('fixture',stock)).created,true);
 assert.equal((await admin.addStock('fixture',stock)).created,false);
 const p=await admin.issuePromo('fixture',promo);
 assert.equal((await admin.issuePromo('fixture',promo)).code,p.code);
 await assert.rejects(admin.issuePromo('fixture',{...promo,days:8}),{code:'ADMIN_REWARD_CONFLICT'});
 assert.equal((await rewards.promos(a)).promos.length,1);
 assert.equal((await rewards.promos(b)).promos.length,0);
 await admin.setEnabled('fixture',{enabled:true});
 clock=BETA_END-1;
 assert.equal((await rewards.state(a)).totalWorkouts,0);
 await assert.rejects(rewards.open(a,{tierIndex:0}),{code:'SOCIAL_BOX_NOT_AVAILABLE'});
 await assert.rejects(rewards.redeem(a,{code:p.code}),{code:'SOCIAL_REWARD_NOT_AVAILABLE'});
 clock=checkpoint;
 // Premium expires at its exact timestamp, rather than at the next midnight.
 await pool.query('UPDATE sb78.users SET premium_until=$2 WHERE id=$1',[b,new Date(clock)]);
 assert.equal((await rewards.state(b)).premium,false);
 await assert.rejects(rewards.open(b,{tierIndex:0}),{code:'SOCIAL_PREMIUM_REQUIRED'});
 await pool.query('UPDATE sb78.users SET premium_until=$2 WHERE id=$1',[b,new Date(checkpoint+30*86400000)]);
 // A stale/imported profile count cannot cancel genuine verified credit.
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile || '{\"totalWorkouts\":0}'::jsonb WHERE id=$1",[a]);
 assert.equal((await rewards.state(a)).totalWorkouts,28);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile||'{\"isDemo\":true}'::jsonb WHERE id=$1",[a]);
 await assert.rejects(rewards.open(a,{tierIndex:0}),{code:'SOCIAL_ACCESS_DENIED'});
 await assert.rejects(rewards.redeem(a,{code:p.code}),{code:'SOCIAL_ACCESS_DENIED'});
 await assert.rejects(admin.issuePromo('fixture',{...promo,requestId:randomUUID()}),{code:'ADMIN_INVALID_INPUT'});
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile-'isDemo' WHERE id=$1",[a]);
 await assert.rejects(rewards.redeem(b,{code:p.code}),{code:'SOCIAL_REWARD_NOT_FOUND'});
 const redeem=await Promise.allSettled([rewards.redeem(a,{code:p.code}),rewards.redeem(a,{code:p.code})]);
 assert.equal(redeem.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(redeem.find(x=>x.status==='fulfilled').value.premiumUntil,new Date(checkpoint+37*86400000).toISOString());
 // A gift unlocks general Premium but cannot authorize a BOX.
 assert.equal((await rewards.state(c)).premium,true);
 assert.equal((await rewards.state(c)).boxPaidUntil,null);
 await assert.rejects(rewards.open(c,{tierIndex:0}),{code:'SOCIAL_PREMIUM_REQUIRED'});
 await paid(c,checkpoint);
 await assert.rejects(rewards.open(c,{tierIndex:0}),{code:'SOCIAL_BOX_PROGRESS_REQUIRED'});
 assert.deepEqual((await rewards.state(a)).availableBoxTiers,[7]);
 await price(short.id);await price(ticket.id);
 assert.deepEqual((await rewards.state(a)).availableBoxTiers,[7,14,28]);
 const pair=await Promise.allSettled([rewards.open(a,{tierIndex:0}),rewards.open(b,{tierIndex:0})]);
 assert.equal(pair.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(pair.find(x=>x.status==='rejected').reason.code,'SOCIAL_BOX_OUT_OF_STOCK');
 const winner=pair[0].status==='fulfilled'?a:b,loser=winner===a?b:a;
 const won=pair.find(x=>x.status==='fulfilled').value;
 assert.equal(won.reward.category,'premium');assert.equal(won.promo.days,5);
 assert.equal((await rewards.state(loser)).rewardItems.length,0);
 assert.equal((await rewards.state(winner)).claimedBoxTiers[0],7);
 await assert.rejects(rewards.open(winner,{tierIndex:0}),{code:'SOCIAL_BOX_ALREADY_CLAIMED'});
 await assert.rejects(rewards.redeem(loser,{code:won.promo.code}),{code:'SOCIAL_REWARD_NOT_FOUND'});
 assert.equal(won.reward.fulfillment.status,'awaiting');
 await assert.rejects(rewards.fulfillment(winner,{id:won.reward.id,revision:0,action:'received'}),{code:'SOCIAL_REWARD_NOT_FOUND'});
 assert.equal((await rewards.redeem(winner,{code:won.promo.code})).days,5);
 assert.equal((await rewards.state(winner)).rewardItems.find(x=>x.id===won.reward.id).fulfillment.actor,'system');
 // Simulate account deletion without erasing the consumed stock marker.
 // The runtime cannot delete users/claims directly; remove the owning profile
 // through the existing privacy lifecycle only when supported. Assert the marker
 // independently and that already-consumed stock cannot be issued again.
 const used=await pool.query('SELECT consumed_at FROM sb78.box_stock WHERE id=$1',[stock.id]);
 assert.ok(used.rows[0].consumed_at);
 assert.deepEqual((await admin.state('fixture')).stock.find(x=>x.tier===7),{tier:7,total:1,available:0});
 await assert.rejects(rewards.open(loser,{tierIndex:0}),{code:'SOCIAL_BOX_OUT_OF_STOCK'});
 clock=checkpoint+60000;
 assert.deepEqual((await rewards.state(a)).availableBoxTiers,[28]);
 assert.deepEqual((await admin.state('fixture')).stock.find(x=>x.tier===14),{tier:14,total:2,available:0});
 await assert.rejects(rewards.open(a,{tierIndex:1}),{code:'SOCIAL_BOX_OUT_OF_STOCK'});
 assert.ok(!(await rewards.state(a)).claimedBoxTiers.includes(14));
 // A retry is still idempotent after expiry, and no new stock is available.
 assert.equal((await admin.addStock('fixture',short)).created,false);
 const controls=async(filter='all')=>(await admin.listPartnerQuality('fixture',{filter})).items.find(x=>x.partnerOwnerId===c);
 assert.equal((await controls()).revision,0);assert.equal((await controls()).available,1);
 assert.equal(await controls('attention'),undefined);
 await assert.rejects(admin.listPartnerQuality('user'),{code:'ADMIN_ACCESS_DENIED'});
 const pause={partnerOwnerId:c,paused:true,revision:0,reason:'Synthetic quality review',confirmed:true};
 await assert.rejects(admin.setPartnerControl('user',pause),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(admin.setPartnerControl('fixture',{...pause,confirmed:false}),{code:'ADMIN_INVALID_INPUT'});
 assert.equal((await admin.setPartnerControl('fixture',pause)).changed,true);
 assert.equal((await admin.setPartnerControl('fixture',pause)).changed,false);
 assert.equal((await controls('paused')).held,1);
 assert.equal((await controls('paused')).available,0);
 assert.equal(group(await rewards.partnerAnalytics(c)).available,0);
 assert.ok((await admin.listStock('fixture',{status:'partner_hold'})).items.some(x=>x.id===ticket.id&&x.partnerAttributed));
 assert.deepEqual((await rewards.state(a)).availableBoxTiers,[]);
 await assert.rejects(rewards.open(a,{tierIndex:2}),{code:'SOCIAL_BOX_OUT_OF_STOCK'});
 assert.ok(!(await rewards.state(a)).claimedBoxTiers.includes(28));
 await assert.rejects(admin.setPartnerControl('fixture',{...pause,paused:false}),{code:'ADMIN_REWARD_CONFLICT'});
 // Missing owner never turns previously attributed inventory into ordinary stock.
 await pool.query("INSERT INTO sb78.box_stock(id,tier,category,title,description,location,claim_code,created_at,quality_verified_at,provider,redemption_instructions,redeem_until,partner_attributed) VALUES($1,14,'coupon','Orphaned fixture','Fixture','Fixture',$2,$3,$3,'Fixture','Fixture',$4,true)",[randomUUID(),'ORPHAN-'+randomUUID(),new Date(clock),new Date(checkpoint+2*86400000)]);
 assert.deepEqual((await rewards.state(a)).availableBoxTiers,[]);
 const resume={...pause,paused:false,revision:1,reason:'Synthetic conditions rechecked'};
 assert.equal((await admin.setPartnerControl('fixture',resume)).changed,true);
 assert.deepEqual((await rewards.state(a)).availableBoxTiers,[28]);
 // Existing verified stock may become ineligible when the partner's account is suspended.
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile||'{\"isSuspended\":true}'::jsonb WHERE id=$1",[c]);
 assert.deepEqual((await rewards.state(a)).availableBoxTiers,[]);
 assert.equal((await controls('attention')).held,1);
 assert.ok((await admin.listStock('fixture',{status:'partner_hold'})).items.some(x=>x.id===ticket.id));
 await assert.rejects(rewards.open(a,{tierIndex:2}),{code:'SOCIAL_BOX_OUT_OF_STOCK'});
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile-'isSuspended' WHERE id=$1",[c]);
 assert.deepEqual((await rewards.state(a)).availableBoxTiers,[28]);
 const gift=await rewards.open(a,{tierIndex:2});
 assert.equal(gift.reward.provider,ticket.provider);
 assert.equal(gift.reward.benefit.summary,ticketReview.benefitSummary);
 assert.ok(!JSON.stringify(gift.reward).includes(ticketReview.evidenceReference));
 assert.equal(gift.reward.redemptionInstructions,ticket.redemptionInstructions);
 assert.equal(gift.reward.validUntil,ticket.validUntil);
 assert.equal((await rewards.state(a)).rewardItems.find(x=>x.id===ticket.id).provider,ticket.provider);
 await assert.rejects(admin.withdrawStock('fixture',{id:ticket.id,reason:'Already claimed'}),{code:'ADMIN_REWARD_CONFLICT'});
 await assert.rejects(admin.addStock('fixture',{...ticket,id:randomUUID(),replaceId:ticket.id}),{code:'ADMIN_REWARD_CONFLICT'});
 assert.ok((await admin.listStock('fixture',{tier:28,status:'claimed'})).items.some(x=>x.id===ticket.id));
 // A reserved award is not the same as a physically received gift.
 assert.equal(gift.reward.fulfillment.status,'awaiting');
 const waiting=group(await rewards.partnerAnalytics(c));
 await assert.rejects(rewards.usage(a,{id:gift.reward.id,fulfillmentRevision:1,revision:0,confirmed:true}),{code:'SOCIAL_BOX_FULFILLMENT_CONFLICT'});
 await assert.rejects(rewards.usage(b,{id:gift.reward.id,fulfillmentRevision:1,revision:0,confirmed:true}),{code:'SOCIAL_REWARD_NOT_FOUND'});
 assert.equal(waiting.issued,1);assert.equal(waiting.awaiting,1);assert.equal(waiting.received,0);assert.equal(waiting.available,0);
 assert.equal(group(await rewards.partnerAnalytics(b,{partnerOwnerId:c})).issued,0);
 assert.equal(group(await admin.analytics('fixture')).issued,1);
 const assigned=(await rewards.notifications(a)).find(n=>n.rewardId===gift.reward.id&&n.rewardKind==='assigned');
 assert.ok(assigned);assert.ok(!(await rewards.notifications(a)).some(n=>n.rewardId===gift.reward.id&&n.rewardKind==='expiring'));
 assert.ok(!(await rewards.notifications(b)).some(n=>n.rewardId===gift.reward.id));
 assert.ok(!JSON.stringify(assigned).includes(gift.reward.code));
 await assert.rejects(rewards.readNotification(b,{notificationId:assigned.id}),{code:'SOCIAL_NOTIFICATION_NOT_FOUND'});
 const read=await rewards.readNotification(a,{notificationId:assigned.id});assert.deepEqual(await rewards.readNotification(a,{notificationId:assigned.id}),read);
 const {rows:[reminder]}=await pool.query("SELECT q.* FROM sb78.push_outbox q JOIN sb78.box_notifications n ON n.id=q.box_notification_id WHERE n.stock_id=$1 AND n.kind='expiring'",[gift.reward.id]);
 assert.ok(reminder);assert.equal(await boxPushRecipient(pool,reminder,clock),null);
 clock=checkpoint+86400000;
 assert.ok((await rewards.notifications(a)).some(n=>n.rewardId===gift.reward.id&&n.rewardKind==='expiring'));
 assert.equal((await boxPushRecipient(pool,reminder,clock)).stock_id,gift.reward.id);
 assert.equal(await boxPushRecipient(pool,{...reminder,recipient_user_id:b},clock),null);
 const claimedId=gift.reward.id,report={id:claimedId,revision:0,action:'reported',reason:'terms_mismatch'};
 await assert.rejects(rewards.fulfillment(c,report),{code:'SOCIAL_REWARD_NOT_FOUND'});
 await assert.rejects(rewards.fulfillment(a,{...report,reason:'arbitrary text'}),{code:'SOCIAL_INVALID_INPUT'});
 const attempts=await Promise.all([rewards.fulfillment(a,report),rewards.fulfillment(a,report)]);
 assert.equal(attempts.filter(x=>x.changed).length,1);assert.equal(attempts[0].fulfillment.status,'needs_help');
 await assert.rejects(admin.listFulfillment('user',{}),{code:'ADMIN_ACCESS_DENIED'});
 const queue=await admin.listFulfillment('fixture',{status:'needs_help',searchCode:gift.reward.code});
 assert.equal(queue.items.length,1);assert.equal(queue.items[0].userId,a);assert.equal(queue.items[0].fulfillment.reason,'terms_mismatch');
 assert.ok(!JSON.stringify(queue).includes(gift.reward.code));
 const help=group(await rewards.partnerAnalytics(c));assert.equal(help.needsHelp,1);assert.equal(help.reasons.terms_mismatch,1);
 assert.equal(help.received,0);assert.equal(help.awaiting,0);
 assert.equal(await boxPushRecipient(pool,reminder,clock),null);
 assert.ok(!(await rewards.notifications(a)).some(n=>n.rewardId===claimedId&&n.rewardKind==='expiring'));
 assert.equal((await rewards.notifications(a)).filter(n=>n.rewardId===claimedId&&n.rewardKind==='reported').length,1);
 const flagged=await controls('attention');assert.equal(flagged.openReports,1);assert.equal(flagged.mismatch,1);assert.equal(flagged.paused,false);
 assert.equal((await admin.listFulfillment('fixture',{status:'needs_help',partnerOwnerId:c})).items.length,1);
 assert.equal((await admin.listFulfillment('fixture',{status:'needs_help',partnerOwnerId:b})).items.length,0);
 // Pausing after a complaint does not change or revoke previously issued rewards.
 assert.equal((await admin.setPartnerControl('fixture',{...pause,revision:2})).changed,true);
 const otherStock={...short,id:randomUUID(),validUntil:new Date(checkpoint+2*86400000).toISOString(),partnerOwnerId:b,confirmedPartnerOwner:true};
 await admin.addStock('fixture',otherStock);await price(otherStock.id);
 assert.deepEqual((await rewards.state(a)).availableBoxTiers,[14]);
 const heldStock={...otherStock,id:randomUUID(),partnerOwnerId:c};await admin.addStock('fixture',heldStock);
 assert.equal((await controls('paused')).held,1);
 assert.equal(group(await rewards.partnerAnalytics(b)).available,1);
 await admin.withdrawStock('fixture',{id:otherStock.id,reason:'Synthetic test completed'});
 await assert.rejects(admin.updateFulfillment('user',{id:claimedId,revision:1,action:'resolved',message:'Fixture investigation'}),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(admin.updateFulfillment('fixture',{id:claimedId,revision:1,action:'received',message:'Fixture receipt'}),{code:'ADMIN_INVALID_INPUT'});
 const resolution={id:claimedId,revision:1,action:'resolved',message:'Fixture conditions restored'};
 assert.equal((await admin.updateFulfillment('fixture',resolution)).fulfillment.status,'awaiting');
 assert.equal((await admin.updateFulfillment('fixture',resolution)).changed,false);
 const answer=(await rewards.notifications(a)).find(n=>n.rewardId===claimedId&&n.rewardKind==='support_answered');assert.ok(answer);
 const {rows:[answerJob]}=await pool.query('SELECT * FROM sb78.push_outbox WHERE box_notification_id=$1',[answer.id.slice(5)]);assert.ok(answerJob);
 assert.equal((await boxPushRecipient(pool,answerJob,clock)).reward_kind,'support_answered');
 assert.equal((await rewards.notifications(a)).filter(n=>n.rewardId===claimedId&&n.rewardKind==='support_answered').length,1);
 assert.equal((await rewards.state(a)).rewardItems.find(x=>x.id===claimedId).fulfillment.message,resolution.message);
 await assert.rejects(rewards.fulfillment(a,{id:claimedId,revision:1,action:'received'}),{code:'SOCIAL_BOX_FULFILLMENT_CONFLICT'});
 assert.equal((await rewards.fulfillment(a,{id:claimedId,revision:2,action:'received'})).fulfillment.actor,'owner');
 const feedback={id:claimedId,fulfillmentRevision:3,revision:0,confirmed:true};
 const concurrentFeedback=await Promise.all([rewards.usage(a,feedback),rewards.usage(a,feedback)]);
 assert.equal(concurrentFeedback.filter(x=>x.changed).length,1);
 assert.equal((await rewards.state(a)).rewardItems.find(x=>x.id===claimedId).usage.confirmed,true);
 assert.equal(group(await admin.analytics('fixture',{partnerOwnerId:c})).usageConfirmed,1);
 assert.equal((await rewards.partnerAnalytics(c)).usageConfirmed,null);
 assert.equal((await rewards.partnerAnalytics(c)).audience,null);
 assert.equal(group(await rewards.partnerAnalytics(c)).usageConfirmed,null);
 await assert.rejects(rewards.usage(a,{...feedback,revision:0,confirmed:false}),{code:'SOCIAL_BOX_FULFILLMENT_CONFLICT'});
 const undo=await rewards.usage(a,{...feedback,revision:1,confirmed:false});assert.equal(undo.usage.confirmed,false);
 assert.equal(group(await admin.analytics('fixture',{partnerOwnerId:c})).usageConfirmed,0);
 assert.equal((await rewards.usage(a,{...feedback,revision:2})).usage.confirmed,true);
 assert.equal(await boxPushRecipient(pool,answerJob,clock),null);assert.equal(await boxPushRecipient(pool,reminder,clock),null);
 assert.equal((await rewards.fulfillment(a,{id:claimedId,revision:3,action:'reported',reason:'partner_refused'})).fulfillment.status,'needs_help');
 const verified=await admin.updateFulfillment('fixture',{id:claimedId,revision:4,action:'received',message:'Fixture receipt verified',confirmed:true});
 assert.equal(verified.fulfillment.actor,'admin');
 assert.equal((await rewards.state(a)).rewardItems.find(x=>x.id===claimedId).usage.confirmed,false);
 await assert.rejects(rewards.usage(a,{...feedback,revision:3}),{code:'SOCIAL_BOX_FULFILLMENT_CONFLICT'});
 assert.equal(group(await admin.analytics('fixture',{partnerOwnerId:c})).usageConfirmed,0);
 assert.equal((await rewards.usage(a,{...feedback,fulfillmentRevision:5})).usage.confirmed,true);
 assert.equal(group(await admin.analytics('fixture',{partnerOwnerId:c})).usageConfirmed,1);
 const beforeActivity=await admin.analytics('fixture',{partnerOwnerId:c});
 assert.deepEqual(beforeActivity.audience,{recipients:1,trainedAfterClaim:0});
 await pool.query("INSERT INTO sb78.training_credits(user_id,credit_day,credited_at,training_id,source) VALUES($1,($2::timestamptz AT TIME ZONE 'Europe/Moscow')::date,$2,$3,'participant-completion')",[a,new Date(clock),randomUUID()]);
 assert.deepEqual((await admin.analytics('fixture',{partnerOwnerId:c})).audience,{recipients:1,trainedAfterClaim:1});
 assert.equal((await admin.analytics('fixture',{partnerOwnerId:b})).audience.recipients,0);
 assert.equal((await controls('paused')).openReports,0);assert.equal((await controls('paused')).received30,1);
 assert.equal((await admin.setPartnerControl('fixture',{...resume,revision:3})).changed,true);
 assert.equal((await controls()).available,1);
 await admin.withdrawStock('fixture',{id:heldStock.id,reason:'Synthetic test completed'});
 const receivedReport=await rewards.partnerAnalytics(c,{days:7});
 const received=group(receivedReport);assert.equal(received.received,1);assert.equal(received.needsHelp,0);assert.equal(received.issued,1);
 assert.equal(received.unlinkedIssued,0);assert.equal(received.reasons.partner_refused,0);
 for(const secret of [a,b,c,claimedId,gift.reward.code,resolution.message,verified.fulfillment.message])assert.ok(!JSON.stringify(receivedReport).includes(secret));
 assert.equal(group(await admin.analytics('fixture',{partnerOwnerId:c})).received,1);
 assert.equal(group(await admin.analytics('fixture',{partnerOwnerId:b})).received,0);
 assert.equal((await admin.listFulfillment('fixture',{status:'received',searchCode:gift.reward.code})).items.length,1);
 const preserved=(await rewards.state(a)).rewardItems.find(x=>x.id===claimedId);
 assert.equal(preserved.code,gift.reward.code);assert.equal(preserved.title,gift.reward.title);assert.equal(preserved.validUntil,ticket.validUntil);
 assert.equal(preserved.fulfillment.revision,5);
 assert.equal(preserved.usage.confirmed,true);
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM sb78.box_usage_events WHERE stock_id=$1',[claimedId])).rows[0].n,4);
 await assert.rejects(pool.query('UPDATE sb78.box_usage_events SET confirmed=false WHERE stock_id=$1',[claimedId]),{code:'42501'});
 await assert.rejects(pool.query('DELETE FROM sb78.box_usage_events WHERE stock_id=$1',[claimedId]),{code:'42501'});
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM sb78.box_fulfillment_events WHERE stock_id=$1',[claimedId])).rows[0].n,5);
 clock+=8*86400000;
 assert.equal(group(await rewards.partnerAnalytics(c,{days:7})).issued,0);
 assert.equal(group(await rewards.partnerAnalytics(c,{days:30})).issued,1);
 const expiryStock={...short,id:randomUUID(),validUntil:new Date(clock+2*86400000).toISOString()};await admin.addStock('fixture',expiryStock);await price(expiryStock.id);
 const expiryGift=await rewards.open(a,{tierIndex:1});assert.equal(expiryGift.reward.id,expiryStock.id);
 clock+=2*86400000;
 const overdue=(await rewards.notifications(a)).find(n=>n.rewardId===expiryStock.id&&n.rewardKind==='expired');assert.ok(overdue);
 assert.ok(!(await rewards.notifications(a)).some(n=>n.rewardId===expiryStock.id&&n.rewardKind==='expiring'));
 assert.equal((await rewards.fulfillment(a,{id:expiryStock.id,revision:0,action:'reported',reason:'other'})).fulfillment.status,'needs_help');
 await admin.setEnabled('fixture',{enabled:false});
 await assert.rejects(rewards.open(a,{tierIndex:2}),{code:'SOCIAL_BOX_NOT_AVAILABLE'});
 // Synthetic cohort threshold: nine distinct later recipients plus the original recipient.
 for(let i=0;i<9;i++){
  const uid=randomUUID(),id=randomUUID(),at=new Date(clock);
  await pool.query("INSERT INTO sb78.users(id,display_name,status,premium_until,raw_profile) VALUES($1,'Synthetic usage cohort','active',$2,'{}')",[uid,new Date(clock+86400000)]);
  await admin.addStock('fixture',{...ticket,id,replaceId:null,validUntil:new Date(clock+3*86400000).toISOString()});
  await pool.query('UPDATE sb78.box_stock SET consumed_at=$2 WHERE id=$1',[id,at]);
  await pool.query('INSERT INTO sb78.box_claims(user_id,tier,stock_id,claimed_at) VALUES($1,28,$2,$3)',[uid,id,at]);
  await rewards.fulfillment(uid,{id,revision:0,action:'received'});
  if(i===0)await rewards.usage(uid,{id,fulfillmentRevision:1,revision:0,confirmed:true});
 }
 const smallCohort=await rewards.partnerAnalytics(c,{days:7}),largeCohort=await rewards.partnerAnalytics(c,{days:30});
 assert.equal(smallCohort.usageConfirmed,null);
 assert.equal(largeCohort.usageConfirmed,2);
 assert.equal(largeCohort.audience,null);
 assert.ok(largeCohort.groups.every(g=>g.usageConfirmed===null));
 assert.equal((await admin.analytics('fixture',{days:30,partnerOwnerId:c})).audience.recipients,10);
 // New external gifts go through structured proof, automatic review expiry and owner-safe renewal.
 const reviewUser=randomUUID(),reviewId=randomUUID(),legacyId=randomUUID(),createdAt=new Date(clock);
 const discount={benefitSummary:'50 percent off a reserved sports lesson; existing customers eligible',evidenceReference:'Synthetic CRM agreement 47',discountKind:'percent',discountValue:50};
 const coupon={...ticket,id:reviewId,replaceId:null,tier:7,category:'coupon',title:'Synthetic 50 percent offer',review:discount,validUntil:new Date(clock+40*86400000).toISOString()};
 await pool.query("INSERT INTO sb78.users(id,display_name,status,premium_until,raw_profile) VALUES($1,'Synthetic review user','active',$2,'{}')",[reviewUser,new Date(clock+50*86400000)]);
 await paid(reviewUser,clock-8*day);
 for(let i=1;i<=7;i++)await credit(reviewUser,clock-i*day);
 await assert.rejects(admin.addStock('fixture',{...coupon,review:{...discount,discountValue:101}}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(admin.addStock('fixture',{...coupon,review:{...discount,discountValue:null}}),{code:'ADMIN_INVALID_INPUT'});
 assert.equal((await admin.addStock('fixture',coupon)).created,true);await price(coupon.id);
 assert.equal((await admin.addStock('fixture',coupon)).created,false);
 await assert.rejects(admin.addStock('fixture',{...coupon,review:{...discount,discountValue:49}}),{code:'ADMIN_REWARD_CONFLICT'});
 await pool.query("INSERT INTO sb78.box_stock(id,tier,category,title,description,location,claim_code,created_at,quality_verified_at,provider,redemption_instructions,redeem_until) VALUES($1,14,'ticket','Synthetic legacy verified','Old agreed gift','Venue',$2,$3,$3,'Fixture','Contact office',$4)",[legacyId,'CLAIM-'+legacyId,new Date(clock),new Date(clock+40*86400000)]);
 assert.ok((await admin.listStock('fixture',{status:'recheck_due',tier:14})).items.some(x=>x.id===legacyId&&x.review===null));
 const renew=(id,revision,review)=>({id,revision,review,confirmedAvailable:true,confirmedExistingCustomers:true,confirmedTerms:true});
 assert.equal((await admin.reviewStock('fixture',renew(legacyId,0,ticketReview))).review.revision,1);
 await admin.withdrawStock('fixture',{id:legacyId,reason:'Synthetic legacy review complete'});
 const current=(await admin.listStock('fixture',{tier:7,status:'available'})).items.find(x=>x.id===reviewId);
 assert.equal(current.review.reviewUntil,new Date(createdAt.getTime()+14*86400000).toISOString());
 await admin.setEnabled('fixture',{enabled:true});
 assert.ok((await rewards.state(reviewUser)).availableBoxTiers.includes(7));
 clock+=14*86400000;
 assert.ok(!(await rewards.state(reviewUser)).availableBoxTiers.includes(7));
 assert.ok((await admin.listStock('fixture',{tier:7,status:'recheck_due'})).items.some(x=>x.id===reviewId));
 assert.ok((await controls('attention')).recheckDue>=1);
 await assert.rejects(rewards.open(reviewUser,{tierIndex:0}),{code:'SOCIAL_BOX_OUT_OF_STOCK'});
 const nextInput=renew(reviewId,1,{...discount,evidenceReference:'Synthetic CRM recheck 48'});
 await assert.rejects(admin.reviewStock('user',nextInput),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(admin.reviewStock('fixture',{...nextInput,confirmedTerms:false}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(admin.reviewStock('fixture',{...nextInput,review:{...nextInput.review,discountValue:45}}),{code:'ADMIN_REWARD_CONFLICT'});
 const retries=await Promise.all([admin.reviewStock('fixture',nextInput),admin.reviewStock('fixture',nextInput)]);
 assert.equal(retries.filter(x=>x.changed).length,1);assert.equal(retries[0].review.revision,2);
 assert.ok((await rewards.state(reviewUser)).availableBoxTiers.includes(7));
 const awarded=await rewards.open(reviewUser,{tierIndex:0});
 assert.deepEqual(awarded.reward.benefit,{summary:discount.benefitSummary,discountKind:'percent',discountValue:50});
 assert.ok(!JSON.stringify(awarded).includes(nextInput.review.evidenceReference));
 await assert.rejects(admin.reviewStock('fixture',renew(reviewId,2,nextInput.review)),{code:'ADMIN_REWARD_CONFLICT'});
 assert.equal((await admin.reviewStock('fixture',nextInput)).changed,false);
 await assert.rejects(pool.query('UPDATE sb78.box_stock_reviews SET discount_value=1 WHERE stock_id=$1',[reviewId]),{code:'42501'});
 await assert.rejects(pool.query('DELETE FROM sb78.box_stock_reviews WHERE stock_id=$1',[reviewId]),{code:'42501'});
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM sb78.box_stock_reviews WHERE stock_id=$1',[reviewId])).rows[0].n,2);
 await admin.setEnabled('fixture',{enabled:false});
 // Exercise expiration with a gift still active, then a late renewal.
 const gap=randomUUID();
 await pool.query("INSERT INTO sb78.users(id,display_name,status,premium_until,raw_profile) VALUES($1,'Gap fixture','active',$2,'{}')",[gap,new Date(clock+40*day)]);
 await paid(gap,clock-30*day);
 for(let n=7;n>=1;n--)await credit(gap,clock-n*day);
 clock--;
 assert.equal((await rewards.state(gap)).totalWorkouts,7);
 clock++;
 assert.equal((await rewards.state(gap)).premium,true);
 assert.equal((await rewards.state(gap)).totalWorkouts,0);
 clock++;
 await paid(gap,clock,clock,5); // Existing gift days must not delay a new purchase.
 assert.equal((await rewards.state(gap)).totalWorkouts,0);
 await credit(gap,clock,clock-3600000);
 assert.equal((await rewards.state(gap)).totalWorkouts,0);
 clock+=day;
 await credit(gap,clock);
 assert.equal((await rewards.state(gap)).totalWorkouts,1);
 {
 // Registration -> confirmed training -> all three prizes, with no paid order.
 const start=clock,mail='welcome-'+randomUUID();
 async function register(email){
  const uid=randomUUID(),auth={signUpEmail:async()=>({confirmationRequired:true}),verifyUserToken:async()=>({provider:'supabase',providerUserId:uid,email})};
  const svc=createFreshRegistrationService({pool,auth,secret:'welcome-ci-012345678901234567890123456789',now:()=>clock});
  const intent=await svc.begin({email,password:'DemoPassword2026',name:'Иван Спортсмен',gender:'male',city:'khb',adultConfirmed:true,termsAccepted:true,personalDataAccepted:true,legalVersion:USER_LEGAL_VERSION});
  const input={intentId:intent.intentId,accessToken:'confirmed'};
  assert.equal((await svc.complete(input)).created,true);
  assert.equal((await svc.complete(input)).created,false);
  return uid;
 }
 const fresh=await register(mail+'@example.test'),alias=await register(mail+'+again@example.test');
 assert.equal((await rewards.state(fresh)).boxWelcomeUntil,new Date(start+30*day).toISOString());
 assert.equal((await rewards.state(alias)).boxEligibleUntil,null);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile||$2::jsonb WHERE id=$1",[alias,JSON.stringify({totalWorkouts:99,welcomeTrialGrantedAt:new Date(start).toISOString()})]);
 await admin.setEnabled('fixture',{enabled:true});
 await assert.rejects(rewards.open(alias,{tierIndex:0}),{code:'SOCIAL_PREMIUM_REQUIRED'});
 // These identities are synthetic. The stub never contacts a mail provider.
 const handles=randomUUID().replaceAll('-','').slice(0,20);
 for(const addresses of [[handles+'@gmail.com',handles.slice(0,6)+'.'+handles.slice(6)+'+team@gmail.com'],
  [handles+'-race@yandex.ru',handles+'.race@ya.ru']]){
  const owners=await Promise.all(addresses.map(register));
  const states=await Promise.all(owners.map(uid=>rewards.state(uid)));
  assert.equal(states.filter(s=>s.boxWelcomeUntil).length,1);
  assert.equal(states.filter(s=>s.premium).length,2);
 }
 console.log('Concurrent welcome mailbox alias grants passed');
 const renewal=await register('renew-'+mail+'@example.test');
 await paid(renewal,start+30*day,start+day);
 for(let n=1;n<=28;n++){
  clock=start+n*day;
  await credit(fresh,clock);
  if(n===1)await credit(renewal,clock);
  if(n===6)await assert.rejects(rewards.open(fresh,{tierIndex:0}),{code:'SOCIAL_BOX_PROGRESS_REQUIRED'});
  const tierIndex=[7,14,28].indexOf(n);
  if(tierIndex<0)continue;
  await admin.addStock('fixture',{...stock,id:randomUUID(),tier:n,title:'Welcome Premium '+n});
  await rewards.open(fresh,{tierIndex});
  await assert.rejects(rewards.open(fresh,{tierIndex}),{code:'SOCIAL_BOX_ALREADY_CLAIMED'});
 }
 await pool.query("UPDATE sb78.users SET premium_until=$2 WHERE id=$1",[fresh,new Date(start+37*day)]);
 await pool.query("UPDATE sb78.users SET premium_until=$2 WHERE id=$1",[renewal,new Date(start+60*day)]);
 clock=start+30*day;
 const expired=await rewards.state(fresh);
 assert.equal(expired.premium,true);
 assert.equal(expired.totalWorkouts,0);
 assert.equal(expired.boxEligibleUntil,null);
 assert.equal(expired.rewardItems.length,3);
 assert.equal((await rewards.state(renewal)).totalWorkouts,1);
 await admin.setEnabled('fixture',{enabled:false});
 // New registrations receive the new policy. The uninterrupted renewal keeps the old one.
 clock=Date.parse('2030-01-02T10:00:00Z');
 const existing=await register('old-'+mail+'@example.test');
 clock+=1000;
 const policy={revision:1,goals:[3,6,9],trialDays:12,monthlyKopecks:50000,confirmed:true};
 await assert.rejects(admin.savePolicy('user',policy),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(admin.savePolicy('fixture',{...policy,goals:[3,3,9]}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(admin.savePolicy('fixture',{...policy,trialDays:8}),{code:'ADMIN_INVALID_INPUT'});
 const changes=await Promise.allSettled([admin.savePolicy('fixture',policy),admin.savePolicy('fixture',policy)]);
 assert.equal(changes.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(changes.find(x=>x.status==='rejected').reason.code,'ADMIN_REWARD_CONFLICT');
 clock+=1000;
 const owners=await Promise.all(['left','right'].map(key=>register(key+'-'+mail+'@example.test')));
 const before=await rewards.state(existing);assert.deepEqual(before.boxGoals,[7,14,28]);assert.equal(before.boxTrialDays,30);
 assert.equal(Date.parse(before.boxWelcomeUntil),clock-2000+30*day);
 assert.equal(Date.parse((await rewards.state(owners[0])).boxWelcomeUntil),clock+12*day);
 await admin.setEnabled('fixture',{enabled:true});
 for(let n=1;n<=3;n++){clock+=day;for(const uid of [...owners,existing])await credit(uid,clock);}
 await assert.rejects(rewards.open(existing,{tierIndex:0}),{code:'SOCIAL_BOX_PROGRESS_REQUIRED'});
 for(const uid of owners){
  assert.deepEqual((await rewards.state(uid)).boxGoals,[3,6,9]);
  const id=randomUUID();
  await admin.addStock('fixture',{...short,id,tier:7,validUntil:new Date(clock+5*day).toISOString()});
  await price(id,30000);
 }
 const race=await Promise.allSettled(owners.map(uid=>rewards.open(uid,{tierIndex:0})));
 assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(race.find(x=>x.status==='rejected').reason.code,'SOCIAL_BOX_OUT_OF_STOCK');
 const left=owners[race.findIndex(x=>x.status==='rejected')];
 assert.ok(!(await rewards.state(left)).availableBoxTiers.includes(7));
 const spent=(await admin.state('fixture')).policy;
 assert.equal(spent.spentKopecks,30000);assert.equal(spent.remainingKopecks,20000);
 await admin.savePolicy('fixture',{...policy,revision:2,goals:[7,14,28],trialDays:30,monthlyKopecks:0});
 assert.deepEqual((await rewards.state(left)).boxGoals,[3,6,9]);
 assert.equal((await admin.state('fixture')).policy.remainingKopecks,0);
 clock=Date.parse('2030-01-31T21:00:00Z');
 assert.equal((await admin.state('fixture')).policy.spentKopecks,0);
 await admin.setEnabled('fixture',{enabled:false});
 console.log('BOX budget race, policy conflicts, grandfathering and Moscow month boundary passed');
 console.log('Welcome BOX: all three tiers, aliases, replay, expiry, gifts and uninterrupted renewal passed');
 }
 console.log('Rewards launch, expiry, private review history, stale stock exclusion, renewal, ownership, cohort privacy and confirmed benefit integration passed');
}finally{await pool.end();}
