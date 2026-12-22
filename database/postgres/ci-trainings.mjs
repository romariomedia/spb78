import {createRussianComplaintsAdmin} from '../../server/russian-complaints.js';
import {createRussianPushOutbox} from '../../server/russian-push-outbox.js';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {createRussianPushDevices} from '../../server/russian-push-devices.js';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianTrainingService} from '../../server/russian-trainings.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool();
const [owner,member,outsider]=Array.from({length:3},()=>randomUUID());
let clock=Date.parse('2026-12-14T08:00:00Z');
// Existing lifecycle tests exercise the explicit legacy-compatibility switch;
// strict service must require a challenge regardless of client evidence.
const service=createRussianTrainingService({pool,now:()=>clock,requireCheckinChallenge:false});
const strict=createRussianTrainingService({pool,now:()=>clock});
const session=randomBytes(32).toString('hex'),otherSession=randomBytes(32).toString('hex');
const ids=[];
const training={title:'Synthetic training',sport:'football',participantsMax:2,lat:59.9386,lng:30.3141,dateKey:'2026-12-14',time:'15:00'};
const deny=(promise,code)=>assert.rejects(promise,{code});
try{
 for(const id of [owner,member,outsider])await pool.query("INSERT INTO sb78.users(id,display_name,status,raw_profile) VALUES($1,'Synthetic training test','active',$2::jsonb)",[id,JSON.stringify({medalProgress:{cycleWorkouts:0}})]);
 assert.equal((await service.weeklyCredits(owner)).completed,0);
 const devices=createRussianPushDevices({pool,key:randomBytes(32).toString('hex')});
 const near={cityId:'spb',sports:['football'],hasUsedGeolocation:true,notificationSettings:{radiusKm:5}};
 for(const id of [member,outsider]){await pool.query('UPDATE sb78.users SET raw_profile=raw_profile||$2::jsonb,latitude=$3,longitude=$4 WHERE id=$1',[id,JSON.stringify(near),training.lat+(id===outsider?1:0),training.lng]);await devices.register(id,{token:'synthetic-'+randomUUID(),platform:'android'});}
 const body={training,requestId:randomUUID()};
 const {training:t}=await service.create(owner,body);const trainingId=t.id;ids.push(trainingId);
 assert.deepEqual((await service.list(owner,{cityId:'spb'})).trainings.find(x=>x.id===trainingId).participantIds,[owner]);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile || '{\"isSuspended\":true}'::jsonb WHERE id=$1",[outsider]);
 await deny(service.list(outsider,{cityId:'spb'}),'TRAINING_ACCOUNT_UNAVAILABLE');
 await deny(service.home(outsider,{cityId:'spb'}),'TRAINING_ACCOUNT_UNAVAILABLE');
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile - 'isSuspended' WHERE id=$1",[outsider]);
 assert.equal((await service.create(owner,body)).training.id,trainingId);
 const discoveryJobs=await pool.query("SELECT recipient_user_id,kind FROM sb78.push_outbox WHERE training_id=$1",[trainingId]);
 assert.deepEqual(discoveryJobs.rows,[{recipient_user_id:member,kind:'training_new'}]);
 assert.equal((await service.list(member,{cityId:'spb',trainingId})).trainings[0].id,trainingId);
 assert.deepEqual((await service.list(outsider,{cityId:'khb',trainingId})).trainings,[]);
 const discovery=[];const discoveryWorker=createRussianPushOutbox({pool,now:()=>clock,deliver:async e=>{discovery.push(e);return {delivered:1};}});
 for(let i=0;i<200&&!discovery.some(e=>e.trainingId===trainingId);i++){if(!await discoveryWorker.runOnce())break;}
 assert.deepEqual(discovery.filter(e=>e.trainingId===trainingId).map(e=>[e.kind,e.recipientUserId,e.trainingId]),[['training_new',member,trainingId]]);
 const upcoming=[];for(const time of ['16:00','14:00','17:00','13:00','18:00']){const r=(await service.create(owner,{training:{...training,time},requestId:randomUUID()})).training;ids.push(r.id);upcoming.push(r);}
 const home=(await service.home(owner,{cityId:'spb'})).trainings;
 assert.equal(home.length,4);assert.deepEqual(home.map(r=>r.time),['13:00','14:00','15:00','16:00']);
 for(const r of upcoming)await service.cancel(owner,{trainingId:r.id});
 await deny(service.create(owner,{...body,training:{...training,title:'Changed'}}),'TRAINING_REQUEST_CONFLICT');
 await deny(service.update(member,{trainingId,training}),'TRAINING_ACCESS_DENIED');
 await service.update(owner,{trainingId,training:{...training,title:'Updated training'}});
 const joins=await Promise.allSettled([service.membership(member,{trainingId,joined:true}),service.membership(outsider,{trainingId,joined:true})]);
 assert.equal(joins.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(joins.find(x=>x.status==='rejected').reason.code,'TRAINING_FULL');
 const joined=joins[0].status==='fulfilled'?member:outsider,other=joined===member?outsider:member;
 assert.equal((await service.list(owner,{cityId:'spb'})).trainings.find(x=>x.id===trainingId).participantIds.length,2);
 await service.membership(joined,{trainingId,joined:false});
 await deny(service.messages(joined,{trainingId}),'TRAINING_ACCESS_DENIED');
 await service.membership(joined,{trainingId,joined:true});
 await deny(service.messages(other,{trainingId}),'TRAINING_ACCESS_DENIED');
 assert.ok((await service.inbox(joined)).groups.some(g=>g.id===trainingId));
 assert.ok(!(await service.inbox(other)).groups.some(g=>g.id===trainingId));
 const msg={trainingId,requestId:randomUUID(),text:'Synthetic message'};
 const sent=await service.sendMessage(joined,msg);
 assert.equal((await service.sendMessage(joined,msg)).message.id,sent.message.id);
 await deny(service.sendMessage(joined,{...msg,text:'Different'}),'TRAINING_REQUEST_CONFLICT');
 const ownGroup=()=>service.inbox(owner).then(r=>r.groups.find(g=>g.id===trainingId));
 assert.equal((await ownGroup()).unreadCount,1);
 assert.equal((await service.inbox(joined)).groups.find(g=>g.id===trainingId).unreadCount,0);
 const initialHistory=await service.messages(owner,{trainingId});assert.equal(initialHistory.messages.length,1);assert.equal(initialHistory.readThroughId,sent.message.id);
 await deny(service.read(other,{trainingId,messageId:sent.message.id}),'TRAINING_ACCESS_DENIED');
 await deny(service.read(owner,{trainingId,messageId:'missing'}),'TRAINING_INVALID_REQUEST');
 const jobs=await pool.query("SELECT recipient_user_id,kind FROM sb78.push_outbox WHERE message_id=$1",[sent.message.id]);assert.deepEqual(jobs.rows,[{recipient_user_id:owner,kind:'training_message'}]);
 assert.equal((await service.read(owner,{trainingId,messageId:sent.message.id})).unreadCount,0);
 const delivered=[],worker=createRussianPushOutbox({pool,now:()=>clock,deliver:async e=>{delivered.push(e);return {delivered:1};}});
 for(let i=0;i<200;i++){if(!await worker.runOnce())break;}
 assert.equal((await pool.query("SELECT status FROM sb78.push_outbox WHERE message_id=$1",[sent.message.id])).rows[0].status,'skipped');
 assert.equal(delivered.some(e=>e.messageId===sent.message.id),false);
 // Repeated timestamp batches exercise pagination ties within the spam limit.
 for(let i=0;i<54;i++){if(i>0&&i%9===0)clock+=61000;await service.sendMessage(joined,{trainingId,requestId:randomUUID(),text:'Pagination '+i});if(i===8)await deny(service.sendMessage(joined,{trainingId,requestId:randomUUID(),text:'Rate limit'}),'TRAINING_CHAT_RATE_LIMIT');}
 // PostgreSQL retains microseconds while JSON timestamps have millisecond precision.
 await pool.query("UPDATE sb78.chat_messages SET created_at=created_at+interval '123 microseconds' WHERE chat_id=$1",['training_'+trainingId]);
 const first=await service.messages(owner,{trainingId});
 for(let i=0;i<200;i++){if(!await worker.runOnce())break;}
 const push=delivered.find(e=>e.trainingId===trainingId&&e.kind==='training_message');
 assert.equal(push?.kind,'training_message');assert.equal(push?.recipientUserId,owner);assert.equal(push?.message,'Новое сообщение в группе');assert.ok(!('text' in push));
 assert.equal(first.messages.length,50);
 assert.equal((await ownGroup()).unreadCount,54);
 assert.ok(first.messages.some(m=>m.id===first.readThroughId));
 assert.ok(first.nextCursor);
 const second=await service.messages(owner,{trainingId,...first.nextCursor,before:new Date(first.nextCursor.before).toISOString()});
 assert.equal(second.messages.length,5);
 assert.equal(second.nextCursor,null);
 assert.equal(new Set([...first.messages,...second.messages].map(m=>m.id)).size,55);
 await deny(service.messages(owner,{trainingId,before:new Date(first.nextCursor.before).toISOString(),beforeId:'missing'}),'TRAINING_INVALID_REQUEST');
 const mark=await service.read(owner,{trainingId,messageId:first.readThroughId});
 assert.equal((await service.read(owner,{trainingId,messageId:sent.message.id})).unreadCount,mark.unreadCount);
 assert.equal((await ownGroup()).unreadCount,mark.unreadCount);
 await deny(service.messages(other,{trainingId,...first.nextCursor,before:new Date(first.nextCursor.before).toISOString()}),'TRAINING_ACCESS_DENIED');
 await deny(service.messages(owner,{trainingId,beforeId:'orphan'}),'TRAINING_INVALID_REQUEST');
 const reportBody={trainingId,messageId:sent.message.id,reason:'spam',details:'Synthetic report'};
 await deny(service.report(other,reportBody),'TRAINING_ACCESS_DENIED');
 await deny(service.report(joined,reportBody),'TRAINING_REPORT_DENIED');
 await deny(service.report(owner,{...reportBody,excerpt:[] }),'TRAINING_INVALID_REQUEST');
 const reports=await Promise.all([service.report(owner,reportBody),service.report(owner,reportBody)]);
 const reportId=reports[0].reportId;assert.equal(reports[1].reportId,reportId);
 const admin=createRussianComplaintsAdmin({pool,now:()=>clock,requireAdmin:async token=>({authorized:token==='fixture',email:'training-ci@example.invalid'})});
 await admin.review('fixture',{reportId,revision:1,status:'reviewing',note:'Synthetic review'});
 await deny(admin.moderateMessage('ordinary',{reportId,revision:2,messageRevision:1,hidden:true,note:'Synthetic hide'}),'ADMIN_ACCESS_DENIED');
 const hide=await admin.moderateMessage('fixture',{reportId,revision:2,messageRevision:1,hidden:true,note:'Synthetic hide'});assert.equal(hide.revision,2);
 await deny(service.read(owner,{trainingId,messageId:sent.message.id}),'TRAINING_INVALID_REQUEST');
 await deny(service.sendMessage(joined,msg),'TRAINING_REQUEST_CONFLICT');
 const detail=await admin.detail('fixture',{reportId,revision:2});assert.equal(detail.source,'training');assert.equal(detail.excerpt[0].text,msg.text);assert.equal(detail.cityModeration.hidden,true);
 await deny(admin.moderateMessage('fixture',{reportId,revision:2,messageRevision:1,hidden:false,note:'Synthetic stale'}),'ADMIN_REPORT_STALE');
 await admin.moderateMessage('fixture',{reportId,revision:2,messageRevision:2,hidden:false,note:'Synthetic restore'});
 await admin.review('fixture',{reportId,revision:2,status:'resolved',note:'Synthetic resolved'});
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile || $2::jsonb WHERE id=$1",[owner,JSON.stringify({blockedUserIds:[joined]})]);
 assert.equal((await service.messages(owner,{trainingId})).messages.length,0);assert.equal((await ownGroup()).unreadCount,0);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile - 'blockedUserIds' WHERE id=$1",[owner]);

 clock=Date.parse('2026-12-14T10:59:00Z');
 await deny(service.checkin(owner,{trainingId,lat:training.lat,lng:training.lng}),'TRAINING_CHECKIN_WINDOW');
 await deny(strict.checkinChallenge(owner,{trainingId},session),'TRAINING_CHECKIN_WINDOW');
 clock=Date.parse('2026-12-14T12:01:00Z');
 assert.ok((await service.list(owner,{cityId:'spb'})).trainings.some(x=>x.id===trainingId));
 assert.ok((await service.list(joined,{cityId:'spb'})).trainings.some(x=>x.id===trainingId));
 assert.ok(!(await service.list(other,{cityId:'spb'})).trainings.some(x=>x.id===trainingId));
 await deny(service.complete(owner,{trainingId}),'TRAINING_CHECKIN_REQUIRED');
 await deny(service.checkin(other,{trainingId,lat:training.lat,lng:training.lng}),'TRAINING_ACCESS_DENIED');
 await deny(service.checkin(owner,{trainingId,lat:training.lat+0.01,lng:training.lng}),'TRAINING_TOO_FAR');
 const nativeEvidence={source:'android_native',mocked:true,accuracyMeters:12,ageMs:200};
 const marked={trainingId,lat:training.lat,lng:training.lng,locationEvidence:nativeEvidence};
 await deny(service.checkin(other,marked),'TRAINING_ACCESS_DENIED');
 for(const evidence of [{...nativeEvidence,mocked:'false'},{...nativeEvidence,ageMs:10001},{...nativeEvidence,accuracyMeters:101},{...nativeEvidence,unknown:true}]){
  await deny(service.checkin(owner,{...marked,locationEvidence:evidence}),'TRAINING_LOCATION_EVIDENCE_INVALID');
 }
 await deny(service.checkin(owner,marked),'TRAINING_LOCATION_MOCKED');
 await deny(service.checkin(owner,marked),'TRAINING_LOCATION_MOCKED');
 const {rows:mockSignals}=await pool.query("SELECT training_id,evidence_count FROM sb78.training_integrity_signals WHERE user_id=$1 AND kind='mock_location'",[owner]);
 assert.deepEqual(mockSignals,[{training_id:trainingId,evidence_count:1}]);
 assert.equal((await pool.query('SELECT checked_in_at FROM sb78.training_members WHERE training_id=$1 AND user_id=$2',[trainingId,owner])).rows[0].checked_in_at,null);
 // Challenge is strictly mandatory; identity, credential, training, expiry and
 // exact one-time use checked in PostgreSQL, including simultaneous submissions.
 const base={trainingId,lat:training.lat,lng:training.lng};
 await deny(strict.checkin(owner,base,session),'TRAINING_CHALLENGE_REQUIRED');
 await deny(strict.checkinChallenge(other,{trainingId},session),'TRAINING_ACCESS_DENIED');
 const issue=async(uid=owner)=>{const a=await strict.checkinChallenge(uid,{trainingId},session);assert.equal(a.expiresInMs,90000);assert.match(a.challenge,/^[a-f0-9]{64}$/);return a.challenge;};
 const firstChallenge=await issue();
 const challenge=await issue();
 await deny(strict.checkin(owner,{...base,challenge:firstChallenge},session),'TRAINING_CHALLENGE_INVALID');
 await deny(strict.checkin(owner,{...base,challenge},otherSession),'TRAINING_CHALLENGE_INVALID');
 await deny(strict.checkin(joined,{...base,challenge},session),'TRAINING_CHALLENGE_INVALID');
 await deny(strict.checkin(owner,{...base,trainingId:upcoming[0].id,challenge},session),'TRAINING_CHALLENGE_INVALID');
 const stored=(await pool.query("SELECT token_digest,session_digest FROM sb78.training_checkin_challenges WHERE user_id=$1",[owner])).rows[0];
 assert.notEqual(stored.token_digest,challenge);assert.equal(stored.session_digest,session);
 await deny(strict.checkin(owner,{...base,lat:training.lat+0.01,challenge},session),'TRAINING_TOO_FAR');
 await deny(strict.checkin(owner,{...base,challenge},session),'TRAINING_CHALLENGE_INVALID');
 const mockChallenge=await issue();
 await deny(strict.checkin(owner,{...marked,challenge:mockChallenge},session),'TRAINING_LOCATION_MOCKED');
 await deny(strict.checkin(owner,{...base,challenge:mockChallenge},session),'TRAINING_CHALLENGE_INVALID');
 const expired=await issue();clock+=90000;
 await deny(strict.checkin(owner,{...base,challenge:expired},session),'TRAINING_CHALLENGE_INVALID');
 // A fresh challenge for the other participant does not affect the owner's.
 const fresh=await issue(joined);
 assert.ok((await pool.query("SELECT 1 FROM sb78.training_checkin_challenges WHERE user_id=$1 AND consumed_at IS NULL",[joined])).rowCount);
 // Required application proof is selected by the operator, not by the client.
 const strictProof=createRussianTrainingService({pool,now:()=>clock,verifyAppAttestation:async()=>false});
 assert.throws(()=>createRussianTrainingService({pool,requireCheckinChallenge:false,verifyAppAttestation:async()=>true}),/TRAINING_ATTESTATION_CONFIG_INVALID/);
 const protectedChallenge=await strictProof.checkinChallenge(owner,{trainingId},session);
 assert.equal(protectedChallenge.appProofRequired,true);
 await deny(strictProof.checkin(owner,base,session),'TRAINING_CHALLENGE_REQUIRED');
 await deny(strictProof.checkin(owner,{...base,challenge:protectedChallenge.challenge},session),'TRAINING_ATTESTATION_REQUIRED');
 await deny(strictProof.checkin(owner,{...base,challenge:protectedChallenge.challenge},session),'TRAINING_CHALLENGE_INVALID');
 const rejectedProof=await strictProof.checkinChallenge(owner,{trainingId},session);
 await deny(strictProof.checkin(owner,{...marked,challenge:rejectedProof.challenge,attestation:{version:1}},session),'TRAINING_ATTESTATION_INVALID');
 assert.equal((await pool.query('SELECT checked_in_at FROM sb78.training_members WHERE training_id=$1 AND user_id=$2',[trainingId,owner])).rows[0].checked_in_at,null);
 const valid=await issue();
 const repeated=await Promise.allSettled([1,2].map(()=>strict.checkin(owner,{...base,challenge:valid,locationEvidence:{...nativeEvidence,mocked:false}},session)));
 assert.equal(repeated.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(repeated.find(x=>x.status==='rejected').reason.code,'TRAINING_CHALLENGE_INVALID');
 assert.equal(repeated.find(x=>x.status==='fulfilled').value.distanceMeters,0);
 assert.equal((await strict.checkin(joined,{...base,challenge:fresh},session)).distanceMeters,0);
 await deny(strict.checkinChallenge(owner,{trainingId},session),'TRAINING_ALREADY_CHECKED_IN');
 // Test DB's real-time retention boundary independently of the synthetic service clock.
 await pool.query("UPDATE sb78.training_checkin_challenges SET issued_at=statement_timestamp()-interval '100 seconds',expires_at=statement_timestamp()-interval '10 seconds',consumed_at=NULL WHERE user_id=$1",[owner]);
 await pool.query("UPDATE sb78.training_checkin_challenges SET issued_at=statement_timestamp(),expires_at=statement_timestamp()+interval '90 seconds',consumed_at=NULL WHERE user_id=$1",[joined]);
 await assert.rejects(pool.query('SELECT sb78.purge_expired_training_checkin_challenges(0)'),{code:'22023'});
 await pool.query('SELECT sb78.purge_expired_training_checkin_challenges(500)');
 assert.equal((await pool.query('SELECT 1 FROM sb78.training_checkin_challenges WHERE user_id=$1',[owner])).rowCount,0);
 assert.equal((await pool.query('SELECT 1 FROM sb78.training_checkin_challenges WHERE user_id=$1',[joined])).rowCount,1);
 // Legacy endpoint is tested separately by the remaining lifecycle scenarios.
 await deny(service.checkin(owner,{trainingId,lat:training.lat,lng:training.lng}),'TRAINING_ALREADY_CHECKED_IN');
 await deny(service.credit(joined,{trainingId,source:'participant-completion'}),'TRAINING_CLOSED');
 await deny(service.complete(joined,{trainingId}),'TRAINING_ACCESS_DENIED');
 await deny(service.complete(owner,{trainingId}),'TRAINING_TOO_SHORT');
 clock=Date.parse('2026-12-14T12:18:00Z');
 assert.equal((await service.complete(owner,{trainingId})).training.isCompleted,true);
 assert.equal((await service.messages(joined,{trainingId})).archived,true);
 assert.ok(!(await service.inbox(joined)).groups.some(g=>g.id===trainingId));
 assert.ok((await service.inbox(joined,{archived:true})).groups.some(g=>g.id===trainingId&&g.archived));
 await deny(service.sendMessage(joined,{...msg,requestId:randomUUID()}),'TRAINING_CLOSED');
 const credits=await Promise.allSettled([1,2].map(()=>service.credit(joined,{trainingId,source:'participant-completion'})));
 assert.equal(credits.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(credits.find(x=>x.status==='rejected').reason.code,'TRAINING_ALREADY_CREDITED');
 await service.credit(owner,{trainingId,source:'organizer-completion'});
 assert.equal((await service.weeklyCredits(owner)).completed,1);
 assert.equal((await service.weeklyCredits(joined)).completed,1);
 assert.equal((await service.weeklyCredits(other)).completed,0);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile - 'lastTrainingCredit' WHERE id=$1",[owner]);
 await deny(service.credit(owner,{trainingId,source:'organizer-completion'}),'TRAINING_ALREADY_CREDITED');
 assert.equal((await service.weeklyCredits(owner)).completed,1);
 await service.rate(owner,{trainingId,targetUserId:joined,stars:5});
 await service.rate(joined,{trainingId,targetUserId:owner,stars:4});
 await deny(service.rate(joined,{trainingId,targetUserId:owner,stars:4}),'TRAINING_ALREADY_RATED');
 await deny(service.rate(other,{trainingId,targetUserId:owner,stars:5}),'TRAINING_ACCESS_DENIED');
 const p=(await pool.query('SELECT raw_profile FROM sb78.users WHERE id=$1',[joined])).rows[0].raw_profile;
 assert.equal(p.totalWorkouts,1);assert.equal(p.medalProgress.cycleWorkouts,1);assert.equal(p.rating,5);
 // At 15:00 UTC, Khabarovsk is already on the next calendar day.
 clock=Date.parse('2026-12-14T15:00:00Z');
 const eastern={...training,lat:48.4802,lng:135.0719,dateKey:'2026-12-15',time:'09:00'};
 const east=(await service.create(owner,{training:eastern,requestId:randomUUID()})).training;ids.push(east.id);
 const west=(await service.create(owner,{training:{...training,time:'20:00'},requestId:randomUUID()})).training;ids.push(west.id);
 const starts=(await pool.query('SELECT id,starts_at FROM sb78.trainings WHERE id=ANY($1::varchar[])',[[east.id,west.id]])).rows;
 assert.equal(new Date(starts.find(x=>x.id===east.id).starts_at).toISOString(),'2026-12-14T23:00:00.000Z');
 assert.equal(new Date(starts.find(x=>x.id===west.id).starts_at).toISOString(),'2026-12-14T17:00:00.000Z');
 await deny(service.checkin(owner,{trainingId:east.id,lat:eastern.lat,lng:eastern.lng}),'TRAINING_CHECKIN_WINDOW');
 await deny(service.complete(owner,{trainingId:east.id}),'TRAINING_NOT_STARTED');
 // Two simultaneous, geographically incompatible attendance claims.
 const conflict=(await service.create(owner,{training:{...eastern,time:'02:30'},requestId:randomUUID()})).training;ids.push(conflict.id);
 clock=Date.parse('2026-12-14T16:30:00Z');
 const checkins=await Promise.allSettled([service.checkin(owner,{trainingId:west.id,lat:training.lat,lng:training.lng}),service.checkin(owner,{trainingId:conflict.id,lat:eastern.lat,lng:eastern.lng})]);
 assert.equal(checkins.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(checkins.find(x=>x.status==='rejected').reason.code,'TRAINING_LOCATION_CONFLICT');
 const rejected=checkins[0].status==='rejected'?{id:west.id,lat:training.lat,lng:training.lng}:{id:conflict.id,lat:eastern.lat,lng:eastern.lng};
 await deny(service.checkin(owner,{trainingId:rejected.id,lat:rejected.lat,lng:rejected.lng}),'TRAINING_LOCATION_CONFLICT');
 const {rows:conflictSignals}=await pool.query("SELECT training_id,evidence_count FROM sb78.training_integrity_signals WHERE user_id=$1 AND kind='location_conflict'",[owner]);
 assert.deepEqual(conflictSignals,[{training_id:rejected.id,evidence_count:1}]);
 assert.equal((await pool.query('SELECT checked_in_at FROM sb78.training_members WHERE training_id=$1 AND user_id=$2',[rejected.id,owner])).rows[0].checked_in_at,null);
 clock=Date.parse('2026-12-14T21:00:00Z');
 await deny(service.complete(owner,{trainingId:west.id}),'TRAINING_CLOSED');
 await deny(service.complete(owner,{trainingId:east.id}),'TRAINING_NOT_STARTED');
 clock=Date.parse('2026-12-14T22:30:00Z');
 await service.checkin(owner,{trainingId:east.id,lat:eastern.lat,lng:eastern.lng});
 await deny(service.update(owner,{trainingId:east.id,training:{...eastern,time:'10:00'}}),'TRAINING_CHECKIN_LOCKED');
 await service.update(owner,{trainingId:east.id,training:{...eastern,title:'Updated title only'}});
 clock=Date.parse('2026-12-14T23:15:00Z');
 await service.complete(owner,{trainingId:east.id});
 await service.credit(owner,{trainingId:east.id,source:'organizer-completion'});
 assert.equal((await service.weeklyCredits(owner)).completed,2);
 clock+=8*86400000;
 assert.equal((await service.weeklyCredits(owner)).completed,0);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile || '{\"totalWorkouts\":5}'::jsonb WHERE id=$1",[other]);
 const incomplete=await service.weeklyCredits(other);assert.equal(incomplete.completed,null);assert.equal(incomplete.knownCompleted,0);assert.equal(incomplete.complete,false);
 // The same early-morning Khabarovsk session must not grant a credit again
 // after Moscow midnight, even though its local date has not changed.
 clock=Date.parse('2026-12-16T15:00:00Z');
 const crossDay=(await service.create(owner,{training:{...eastern,dateKey:'2026-12-17',time:'05:00'},requestId:randomUUID()})).training;ids.push(crossDay.id);
 clock=Date.parse('2026-12-16T19:01:00Z');
 await service.checkin(owner,{trainingId:crossDay.id,lat:eastern.lat,lng:eastern.lng});
 clock=Date.parse('2026-12-16T19:16:00Z');
 await service.complete(owner,{trainingId:crossDay.id});
 await service.credit(owner,{trainingId:crossDay.id,source:'organizer-completion'});
 clock=Date.parse('2026-12-16T21:01:00Z');
 await deny(service.credit(owner,{trainingId:crossDay.id,source:'organizer-completion'}),'TRAINING_ALREADY_CREDITED');
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM sb78.training_credits WHERE user_id=$1 AND training_id=$2',[owner,crossDay.id])).rows[0].n,1);
 // A participant checking in a minute before completion cannot earn
 // a credit by waiting until later in the day. A late check-in also fails.
 clock=Date.parse('2026-12-18T10:00:00Z');
 const lateDraft={...training,dateKey:'2026-12-18'};
 const shortSession=(await service.create(owner,{training:lateDraft,requestId:randomUUID()})).training;ids.push(shortSession.id);
 const lateSession=(await service.create(owner,{training:lateDraft,requestId:randomUUID()})).training;ids.push(lateSession.id);
 await service.membership(other,{trainingId:shortSession.id,joined:true});
 clock=Date.parse('2026-12-18T12:00:00Z');
 await service.checkin(owner,{trainingId:shortSession.id,lat:training.lat,lng:training.lng});
 clock=Date.parse('2026-12-18T12:14:00Z');
 await service.checkin(other,{trainingId:shortSession.id,lat:training.lat,lng:training.lng});
 clock=Date.parse('2026-12-18T12:15:00Z');
 await service.complete(owner,{trainingId:shortSession.id});
 clock=Date.parse('2026-12-18T13:31:00Z');
 await deny(service.credit(other,{trainingId:shortSession.id,source:'participant-completion'}),'TRAINING_TOO_SHORT');
 await deny(service.checkin(owner,{trainingId:lateSession.id,lat:training.lat,lng:training.lng}),'TRAINING_CHECKIN_WINDOW');
 clock=Date.parse('2026-12-14T08:00:00Z');
 const cancelled=(await service.create(owner,{training,requestId:randomUUID()})).training;ids.push(cancelled.id);
 await service.membership(member,{trainingId:cancelled.id,joined:true});
 await service.update(owner,{trainingId:cancelled.id,training:{...training,time:'16:00'}});
 await service.update(owner,{trainingId:cancelled.id,training:{...training,time:'16:00'}});
 await service.update(owner,{trainingId:cancelled.id,training:{...training,time:'17:00'}});
 const changes=await pool.query("SELECT recipient_user_id,kind FROM sb78.push_outbox WHERE training_id=$1 AND kind='training_changed'",[cancelled.id]);
 assert.deepEqual(changes.rows,[{recipient_user_id:member,kind:'training_changed'},{recipient_user_id:member,kind:'training_changed'}]);
 const changesSent=[],changeWorker=createRussianPushOutbox({pool,now:()=>clock,deliver:async e=>{changesSent.push(e);return {delivered:1};}});
 for(let i=0;i<200;i++){if(!await changeWorker.runOnce())break;}
 assert.equal(changesSent.filter(e=>e.trainingId===cancelled.id&&e.kind==='training_changed').length,1);
 clock=Date.parse('2026-12-14T13:15:00Z');
 await service.checkin(member,{trainingId:cancelled.id,lat:training.lat,lng:training.lng});
 await service.membership(member,{trainingId:cancelled.id,joined:false});
 await service.membership(member,{trainingId:cancelled.id,joined:true});
 assert.equal((await pool.query('SELECT checked_in_at FROM sb78.training_members WHERE training_id=$1 AND user_id=$2',[cancelled.id,member])).rows[0].checked_in_at,null);
 await service.cancel(owner,{trainingId:cancelled.id});await service.cancel(owner,{trainingId:cancelled.id});
 assert.equal((await service.messages(owner,{trainingId:cancelled.id})).archived,true);
 assert.equal((await service.list(member,{cityId:'spb',trainingId:cancelled.id})).trainings[0].status,'cancelled');
 assert.deepEqual((await service.list(outsider,{cityId:'spb',trainingId:cancelled.id})).trainings,[]);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM sb78.push_outbox WHERE training_id=$1 AND kind='training_cancelled'",[cancelled.id])).rows[0].n,1);
 for(let i=0;i<200;i++){if(!await changeWorker.runOnce())break;}
 assert.equal(changesSent.filter(e=>e.trainingId===cancelled.id&&e.kind==='training_cancelled'&&e.recipientUserId===member).length,1);
 // The launch date has passed and neither user has Premium: ordinary
 // training creation, membership and group chat remain free of charge.
 clock=Date.parse('2027-01-03T08:00:00Z');
 await pool.query("UPDATE sb78.users SET premium_until=NULL,subscription_plan='free' WHERE id=ANY($1::varchar[])",[[owner,member]]);
 const freeRequest={training:{...training,dateKey:'2027-01-03'},requestId:randomUUID()};
 const free=(await service.create(owner,freeRequest)).training;ids.push(free.id);
 const freeJoin=await service.membership(member,{trainingId:free.id,joined:true});assert.equal(freeJoin.joined,true);assert.ok(freeJoin.participantIds.includes(member));
 assert.ok((await service.sendMessage(member,{trainingId:free.id,requestId:randomUUID(),text:'Free group chat fixture'})).message.id);
 const {rows:[created]}=await pool.query("SELECT count(*)::int AS n FROM sb78.trainings WHERE owner_user_id=$1 AND organizer_type='user' AND created_at>$2 AND created_at<=$3",[owner,new Date(clock-86400000),new Date(clock)]);
 for(let i=created.n;i<20;i++){const id='quota_'+randomUUID();ids.push(id);await pool.query("INSERT INTO sb78.trainings(id,owner_user_id,title,organizer_type,created_at,updated_at) VALUES($1,$2,'Synthetic quota fixture','user',$3,$3)",[id,owner,new Date(clock)]);}
 assert.equal((await service.create(owner,freeRequest)).training.id,free.id,'Idempotent retries remain possible at quota');
 await deny(service.create(owner,{...freeRequest,requestId:randomUUID()}),'TRAINING_CREATE_LIMIT');
 console.log('Free post-beta training creation, membership, chat, retry and anti-spam quota verified');
 console.log('Training lifecycle, concurrent capacity and credit, geolocation, ratings, chat isolation and archives verified');
}finally{
 for(const id of ids){await pool.query('DELETE FROM sb78.chats WHERE training_id=$1',[id]);await pool.query('DELETE FROM sb78.trainings WHERE id=$1',[id]);}
 for(const id of [owner,member,outsider])await pool.query('DELETE FROM sb78.users WHERE id=$1',[id]);
 await pool.end();
}
