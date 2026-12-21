import test from 'node:test';
import assert from 'node:assert/strict';
import {fcmAccount,validateFcm,pushProject} from '../server/russian-fcm-validation.js';

test('FCM check rejects other projects and discards unrelated credential fields',()=>{
 const fixture={type:'service_account',project_id:pushProject,client_email:'test@'+pushProject+'.iam.gserviceaccount.com',private_key:'-----BEGIN PRIVATE KEY-----fixture',token_uri:'https://invalid.example'};
 assert.deepEqual(Object.keys(fcmAccount(fixture)),['projectId','clientEmail','privateKey']);
 for(const patch of [{type:'authorized_user'},{project_id:'other'},{client_email:'test@other.iam.gserviceaccount.com'},{private_key:null}]){
  assert.throws(()=>fcmAccount({...fixture,...patch}),/FCM_ACCOUNT_MISMATCH/);
 }
});

test('FCM validation only uses random topics, no device tokens or live delivery',async()=>{
 const topics=new Set();
 const messaging={async send(message,dryRun){
  assert.equal(dryRun,true);
  assert.deepEqual(Object.keys(message),['topic','data']);
  assert.match(message.topic,/^sb78-check-[a-f0-9-]{36}$/);
  topics.add(message.topic);
  return 'projects/'+pushProject+'/messages/test';
 }};
 await validateFcm(messaging);
 await validateFcm(messaging);
 assert.equal(topics.size,2);
 await assert.rejects(validateFcm({send:async()=> 'projects/other/messages/test'}),/FCM_UNEXPECTED_RESULT/);
 await assert.rejects(validateFcm({send:async()=>{throw Error('denied');}}),/denied/);
});
