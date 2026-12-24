import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {createRussianFcmDelivery} from '../server/russian-push-fcm.js';
const event={recipientUserId:'synthetic-user',eventId:'synthetic-event',messageId:'synthetic-message',text:'PRIVATE_FIXTURE_SECRET_123'};
test('FCM sends generic notification and revokes invalid device',async()=>{
 const revoked=[];
 const devices={tokens:async()=>[{token:'device-a',platform:'android'},{token:'device-b',platform:'web'}],revoke:async(...args)=>revoked.push(args)};
 const messaging={sendEachForMulticast:async payload=>{
  assert.deepEqual(payload.tokens,['device-a','device-b']);
  assert.equal(payload.notification.body,'Новое сообщение');
  assert.equal(payload.android.notification.icon,'ic_stat_sportbuddy');
  assert.equal(payload.webpush.notification.icon,'https://sportbuddy78.pro/notification-brand-v1.png');
  assert.equal(payload.webpush.notification.badge,'https://sportbuddy78.pro/notification-badge-v1.png');
  assert.ok(!JSON.stringify(payload).includes('PRIVATE_FIXTURE_SECRET_123'));
  return {successCount:1,responses:[{success:true},{success:false,error:{code:'messaging/registration-token-not-registered'}}]};
 }};
 assert.deepEqual(await createRussianFcmDelivery({devices,messaging})(event),{delivered:1});
 assert.deepEqual(revoked,[['synthetic-user',{token:'device-b'}]]);
});
test('FCM transient failure remains retryable',async()=>{
 const devices={tokens:async()=>[{token:'device-a',platform:'android'}],revoke:async()=>assert.fail('Unexpected revocation')};
 const messaging={sendEachForMulticast:async()=>({successCount:0,responses:[{success:false,error:{code:'messaging/server-unavailable'}}]})};
 await assert.rejects(createRussianFcmDelivery({devices,messaging})(event),/FCM delivery incomplete/);
});
test('FCM does not send without eligible devices',async()=>{
 const devices={tokens:async()=>[]};
 const messaging={sendEachForMulticast:async()=>assert.fail('Unexpected delivery')};
 assert.deepEqual(await createRussianFcmDelivery({devices,messaging})(event),{delivered:0});
});

test('booking FCM uses status-specific generic copy and no personal data',async()=>{
 const devices={tokens:async()=>[{token:'device-a',platform:'android'}]};
 const bodies=[];
 const messaging={sendEachForMulticast:async payload=>{
  bodies.push(payload.notification.body);
  assert.equal(payload.data.kind,'trainer_booking');
  assert.equal(payload.data.bookingEventId,'synthetic-booking-event');
  assert.ok(!JSON.stringify(payload).includes('PRIVATE_FIXTURE_SECRET_123'));
  assert.equal('messageId' in payload.data,false);
  return {successCount:1,responses:[{success:true}]};
 }};
 const deliver=createRussianFcmDelivery({devices,messaging});
 for(const bookingStatus of ['pending','accepted','rejected','cancelled'])await deliver({...event,kind:'trainer_booking',bookingStatus,bookingEventId:'synthetic-booking-event',note:'PRIVATE_FIXTURE_SECRET_123'});
 assert.equal(new Set(bodies).size,4);
 await assert.rejects(deliver({...event,kind:'trainer_booking',bookingStatus:'invalid',bookingEventId:'synthetic-booking-event'}),/Invalid booking push event/);
});

test('approved notification artwork and transparent badge are valid local PNGs',async()=>{
 const brand=await readFile(new URL('../public/notification-brand-v1.png',import.meta.url));
 assert.equal(createHash('sha256').update(brand).digest('hex'),'8d2f5750c6eea71bb151fbd75ad99ec5413ca5a84509587c7d23e75f6265184e');
 const a=await sharp(brand).metadata();
 assert.equal(a.format,'png');assert.equal(a.width,80);assert.equal(a.height,80);
 const b=await sharp(await readFile(new URL('../public/notification-badge-v1.png',import.meta.url))).metadata();
 assert.equal(b.format,'png');assert.equal(b.width,96);assert.equal(b.height,96);assert.equal(b.hasAlpha,true);
});

test('training message push contains only generic copy and opaque routing ids',async()=>{const devices={tokens:async()=>[{token:'device',platform:'android'}]},messaging={sendEachForMulticast:async payload=>{assert.equal(payload.notification.body,'Новое сообщение в группе');assert.deepEqual(payload.data,{eventId:event.eventId,recipient:event.recipientUserId,kind:'training_message',trainingId:'tr_fixture',messageId:event.messageId});assert.ok(!JSON.stringify(payload).includes('PRIVATE_FIXTURE_SECRET_123'));return {successCount:1,responses:[{success:true}]};}};const deliver=createRussianFcmDelivery({devices,messaging});assert.deepEqual(await deliver({...event,kind:'training_message',trainingId:'tr_fixture'}),{delivered:1});await assert.rejects(deliver({...event,kind:'training_message'}),/Invalid training push event/);});

test('partial FCM retry targets only unconfirmed devices within the same worker',async()=>{
 const calls=[],devices={tokens:async()=>[{token:'first',platform:'android'},{token:'second',platform:'android'}]},messaging={sendEachForMulticast:async payload=>{calls.push(payload.tokens);assert.equal(payload.android.notification.channelId,'sportbuddy');return calls.length===1?{successCount:1,responses:[{success:true},{success:false,error:{code:'messaging/server-unavailable'}}]}:{successCount:1,responses:[{success:true}]};}};
 const deliver=createRussianFcmDelivery({devices,messaging});await assert.rejects(deliver(event),/FCM delivery incomplete/);assert.deepEqual(await deliver(event),{delivered:2});assert.deepEqual(calls,[['first','second'],['second']]);
});

test('direct notification carries account-bound opaque chat ID and no message text',async()=>{const chatId='direct_'+'a'.repeat(64),devices={tokens:async()=>[{token:'device',platform:'android'}]},messaging={sendEachForMulticast:async payload=>{assert.equal(payload.data.recipient,event.recipientUserId);assert.equal(payload.data.chatId,chatId);assert.equal(payload.android.notification.visibility,'private');assert.ok(!JSON.stringify(payload).includes('PRIVATE_FIXTURE_SECRET_123'));return {successCount:1,responses:[{success:true}]};}};await createRussianFcmDelivery({devices,messaging})({...event,chatId});});

 test('friend pushes use generic copy and account-bound opaque ids',async()=>{
 const bodies=[],devices={tokens:async()=>[{token:'device',platform:'android'}]},messaging={sendEachForMulticast:async payload=>{
 bodies.push(payload.notification.body);assert.deepEqual(payload.data,{eventId:event.eventId,recipient:event.recipientUserId,kind:payload.data.kind,notificationId:'friend-notice'});assert.ok(!JSON.stringify(payload).includes('PRIVATE_FIXTURE_SECRET_123'));return {successCount:1,responses:[{success:true}]};}};
 const deliver=createRussianFcmDelivery({devices,messaging});for(const kind of ['friend_request','friend_accepted'])await deliver({...event,kind,notificationId:'friend-notice',actorName:'PRIVATE_FIXTURE_SECRET_123'});
 assert.deepEqual(bodies,['Новая заявка в друзья','Заявка в друзья принята']);await assert.rejects(deliver({...event,kind:'friend_request'}),/Invalid friend push event/);
 });

test('training discovery push uses bounded TTL and opaque id',async()=>{const devices={tokens:async()=>[{token:'device',platform:'android'}]},messaging={sendEachForMulticast:async payload=>{assert.equal(payload.notification.body,'Новая тренировка рядом');assert.deepEqual(payload.data,{eventId:event.eventId,recipient:event.recipientUserId,kind:'training_new',trainingId:'tr_fixture'});assert.equal(payload.android.ttl,12345);assert.equal(payload.webpush.headers.TTL,'12');assert.ok(!JSON.stringify(payload).includes('PRIVATE_FIXTURE_SECRET_123'));return {successCount:1,responses:[{success:true}]};}};const deliver=createRussianFcmDelivery({devices,messaging});await deliver({...event,kind:'training_new',trainingId:'tr_fixture',ttlMs:12345});await assert.rejects(deliver({...event,kind:'training_new',trainingId:'tr_fixture',ttlMs:0}),/Invalid training discovery/);});

test('training changes and cancellation carry no private details',async()=>{const bodies=[],devices={tokens:async()=>[{token:'device',platform:'android'}]},messaging={sendEachForMulticast:async payload=>{bodies.push(payload.notification.body);assert.deepEqual(payload.data,{eventId:event.eventId,recipient:event.recipientUserId,kind:payload.data.kind,trainingId:'tr_fixture'});assert.equal(payload.android.ttl,60000);assert.ok(!JSON.stringify(payload).includes('PRIVATE_FIXTURE_SECRET_123'));return {successCount:1,responses:[{success:true}]};}};const deliver=createRussianFcmDelivery({devices,messaging});for(const kind of ['training_changed','training_cancelled'])await deliver({...event,kind,trainingId:'tr_fixture',ttlMs:60000});assert.deepEqual(bodies,['Изменилась тренировка','Тренировка отменена']);await assert.rejects(deliver({...event,kind:'training_changed',trainingId:'tr_fixture',ttlMs:0}),/Invalid training change/);});

test('city event push carries only an opaque catalogue id and account-bound routing',async()=>{const devices={tokens:async()=>[{token:'device',platform:'android'}]},messaging={sendEachForMulticast:async payload=>{assert.equal(payload.notification.body,'Новое спортивное событие');assert.deepEqual(payload.data,{eventId:event.eventId,recipient:event.recipientUserId,kind:'event_new',catalogId:'fixture-event'});assert.equal(payload.android.ttl,60000);assert.equal(payload.webpush.headers.TTL,'60');assert.ok(!JSON.stringify(payload).includes('PRIVATE_FIXTURE_SECRET_123'));return {successCount:1,responses:[{success:true}]};}};const deliver=createRussianFcmDelivery({devices,messaging});await deliver({...event,kind:'event_new',catalogId:'fixture-event',ttlMs:60000});await assert.rejects(deliver({...event,kind:'event_new',catalogId:'../admin',ttlMs:60000}),/Invalid city event/);});

test('city event changes carry only opaque catalogue id',async()=>{const bodies=[],devices={tokens:async()=>[{token:'device',platform:'android'}]},messaging={sendEachForMulticast:async payload=>{bodies.push(payload.notification.body);assert.deepEqual(payload.data,{eventId:event.eventId,recipient:event.recipientUserId,kind:payload.data.kind,catalogId:'fixture-event'});assert.ok(!JSON.stringify(payload).includes('PRIVATE_FIXTURE_SECRET_123'));return {successCount:1,responses:[{success:true}]};}};const deliver=createRussianFcmDelivery({devices,messaging});for(const kind of ['event_changed','event_cancelled'])await deliver({...event,kind,catalogId:'fixture-event',ttlMs:60000});assert.deepEqual(bodies,['Изменилось спортивное событие','Спортивное событие отменено']);});

test('persisted delivery receipts survive a new adapter instance',async()=>{
 const tokens=[{token:'device-first',platform:'android'},{token:'device-second',platform:'web'}],calls=[],stored=[];
 const devices={tokens:async()=>tokens};
 const first=createRussianFcmDelivery({devices,messaging:{sendEachForMulticast:async payload=>{calls.push(payload.tokens);return {responses:[{success:true},{success:false,error:{code:'messaging/server-unavailable'}}]};}}});
 const recordAccepted=async hashes=>stored.push(...hashes);
 await assert.rejects(first({...event,acceptedHashes:[],recordAccepted}),/FCM delivery incomplete/);
 assert.equal(stored.length,1);assert.equal(stored[0],createHash('sha256').update('device-first').digest('hex'));
 const next=createRussianFcmDelivery({devices,messaging:{sendEachForMulticast:async payload=>{calls.push(payload.tokens);return {responses:[{success:true}]};}}});
 assert.deepEqual(await next({...event,acceptedHashes:stored.slice(),recordAccepted}),{delivered:2});
 assert.deepEqual(calls,[['device-first','device-second'],['device-second']]);assert.equal(stored.length,2);
});
test('invalid FCM device revocation is bound to the registration generation',async()=>{
 const calls=[],devices={tokens:async()=>[{token:'device-a',platform:'android',generation:'fixture-encrypted-generation'}],revoke:async()=>assert.fail('Unconditional revocation'),revokeIfCurrent:async(...a)=>calls.push(a)};
 const deliver=createRussianFcmDelivery({devices,messaging:{sendEachForMulticast:async()=>({responses:[{success:false,error:{code:'messaging/registration-token-not-registered'}}]})}});
 assert.deepEqual(await deliver(event),{delivered:0});assert.deepEqual(calls,[['synthetic-user',{token:'device-a',generation:'fixture-encrypted-generation'}]]);
});

test('BOX FCM uses generic copy, opaque ids and no gift or support secrets',async()=>{
 const uuid='00000000-0000-4000-8000-000000000001',id='boxn_'+uuid;
 const devices={tokens:async()=>[{token:'device-a',platform:'android'}]},messaging={sendEachForMulticast:async payload=>{
  assert.deepEqual(payload.data,{eventId:id,recipient:'synthetic-user',kind:'box_reward',rewardId:uuid,notificationId:id});assert.ok(!JSON.stringify(payload).includes('PRIVATE_FIXTURE_SECRET_123'));assert.ok(!JSON.stringify(payload).includes('CLAIM-'));assert.equal(payload.android.notification.visibility,'private');return {successCount:1,responses:[{success:true}]};}};
 const deliver=createRussianFcmDelivery({devices,messaging});await deliver({...event,eventId:id,kind:'box_reward',rewardId:uuid,notificationId:id,rewardKind:'support_answered',code:'CLAIM-SECRET',message:'PRIVATE_FIXTURE_SECRET_123'});
 await assert.rejects(deliver({...event,eventId:id,kind:'box_reward',rewardId:'bad',notificationId:id,rewardKind:'received'}),/Invalid BOX push event/);
});

test('mutual-sympathy push communicates first-meeting safety without names or private message text',async()=>{
 const devices={tokens:async()=>[{token:'device',platform:'android'}]},notificationId='12345678-1234-1234-1234-123456789012';
 const messaging={sendEachForMulticast:async payload=>{
  assert.match(payload.notification.body,/тренировке или активном отдыхе/);assert.match(payload.notification.body,/не в кафе и ресторане/);
  assert.deepEqual(payload.data,{eventId:event.eventId,recipient:event.recipientUserId,kind:'match',notificationId});
  assert.ok(!JSON.stringify(payload).includes('PRIVATE_FIXTURE_SECRET_123'));
  return {successCount:1,responses:[{success:true}]};
 }};
 const deliver=createRussianFcmDelivery({devices,messaging});
 assert.deepEqual(await deliver({...event,kind:'match',notificationId}),{delivered:1});
});
