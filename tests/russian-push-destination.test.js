import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/services/russianPushDestination.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {russianPushDestination}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('push destinations require matching account and known opaque route',()=>{
 const base={eventId:'push_fixture',recipient:'user-a'},chatId='direct_'+'b'.repeat(64);
 assert.deepEqual(russianPushDestination({...base,kind:'direct_message',chatId},'user-a'),{eventId:base.eventId,kind:'direct_message',id:chatId});
 for(const [kind,key] of [['training_message','trainingId'],['training_new','trainingId'],['training_changed','trainingId'],['training_cancelled','trainingId'],['city_message','meetingId'],['event_new','catalogId'],['event_changed','catalogId'],['event_cancelled','catalogId'],['match','notificationId'],['friend_request','notificationId'],['friend_accepted','notificationId'],['trainer_booking','bookingEventId']])assert.deepEqual(russianPushDestination({...base,kind,[key]:'fixture'},'user-a'),{eventId:base.eventId,kind,id:'fixture'});
 for(const payload of [{...base,kind:'direct_message',chatId:'https://example.test'},{...base,kind:'city_message',meetingId:'../admin'},{...base,recipient:'user-b',kind:'direct_message',chatId},{...base,kind:'friend_request',notificationId:'../admin'},{...base,recipient:'user-b',kind:'friend_accepted',notificationId:'fixture'},{...base,kind:'event_new',catalogId:'../admin'},{...base,recipient:'user-b',kind:'event_new',catalogId:'fixture'},{...base,kind:'external',link:'https://example.test'},{...base,kind:'training_message',trainingId:'x'.repeat(181)}])assert.equal(russianPushDestination(payload,'user-a'),null);
 assert.equal(russianPushDestination({...base,kind:'direct_message',chatId},''),null);
});

test('BOX push target is exact, private and linked to its own notice',()=>{
 const uuid='00000000-0000-4000-8000-000000000001',id='boxn_'+uuid,payload={eventId:id,recipient:'a',kind:'box_reward',rewardId:uuid,notificationId:id};
 assert.deepEqual(russianPushDestination(payload,'a'),{eventId:id,kind:'box_reward',id:uuid,notificationId:id});
 assert.equal(russianPushDestination(payload,'b'),null);assert.equal(russianPushDestination({...payload,rewardId:'https://example.test'},'a'),null);assert.equal(russianPushDestination({...payload,eventId:'other'},'a'),null);
});
