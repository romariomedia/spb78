import test from 'node:test';
import assert from 'node:assert/strict';
import {createRussianFcmDelivery} from '../server/russian-push-fcm.js';
const event={recipientUserId:'synthetic-user',eventId:'synthetic-event',messageId:'synthetic-message',text:'private'};
test('FCM sends generic notification and revokes invalid device',async()=>{
 const revoked=[];
 const devices={tokens:async()=>[{token:'device-a',platform:'android'},{token:'device-b',platform:'web'}],revoke:async(...args)=>revoked.push(args)};
 const messaging={sendEachForMulticast:async payload=>{
  assert.deepEqual(payload.tokens,['device-a','device-b']);
  assert.equal(payload.notification.body,'Новое сообщение');
  assert.ok(!JSON.stringify(payload).includes('private'));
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
