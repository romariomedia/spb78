import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {cleanSettings,isQuiet,matchesTraining,mergeInbox} from '../server/notification-policy.js';
import {deliverNotification} from '../server/notification-worker.js';

function fixture(records={}) {
  const rows=new Map(Object.entries(records)),sends=[];
  const snap=ref=>({id:ref.id,ref,exists:rows.has(ref.path),data:()=>structuredClone(rows.get(ref.path))});
  const ref=(name,id)=>({id,path:name+'/'+id,async get(){return snap(this);},async set(value){rows.set(this.path,structuredClone(value));},async delete(){rows.delete(this.path);}});
  const db={
    collection(name){return {
      doc:id=>ref(name,id),
      where:(field,_op,value)=>({limit:()=>({get:async()=>({docs:[...rows].filter(([k,v])=>k.startsWith(name+'/')&&v[field]===value).map(([k])=>snap(ref(name,k.slice(name.length+1))))})})})
    };},
    async runTransaction(fn){return fn({get:async r=>snap(r),set:(r,v,options)=>rows.set(r.path,{...(options?.merge?rows.get(r.path):{}),...structuredClone(v)}),update:(r,v)=>rows.set(r.path,{...rows.get(r.path),...structuredClone(v)}),delete:r=>rows.delete(r.path)});}
  };
  return {rows,db,sends,messaging:{send:async m=>{sends.push(m);}}};
}
const job=()=>({eventId:'event-1',category:'messages',kind:'message',actorId:'a',title:'Новое сообщение',message:'Вам написали в SportBuddy.',link:'#chat=test',createdAt:Date.now()});

test('notification preferences validate inputs and quiet hours cross Moscow midnight',()=>{
  assert.equal(cleanSettings({messages:'false',radiusKm:999}).messages,true);
  assert.equal(cleanSettings({radiusKm:999}).radiusKm,25);
  const p=cleanSettings({quiet:true});
  assert.equal(isQuiet(p,Date.parse('2026-10-01T20:00:00Z')),true);
  assert.equal(isQuiet(p,Date.parse('2026-10-02T04:59:59Z')),true);
  assert.equal(isQuiet(p,Date.parse('2026-10-02T05:00:00Z')),false);
});
test('new training recipients must match sport, gender, distance, date and capacity',t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-10-01T12:00:00Z')});
  const user={id:'b',gender:'female',genderSet:true,sports:['Бег'],lat:59.93,lng:30.31};
  const training={createdBy:'a',participantIds:['a'],participantsMax:2,participantGender:'female',sport:'Бег',lat:59.93,lng:30.31,dateKey:'2026-10-02',time:'10:00'};
  assert.equal(matchesTraining(user,training),true);
  for(const extra of [{gender:'male'},{genderSet:false},{sports:['Теннис']},{lat:55.75}])assert.equal(matchesTraining({...user,...extra},training),false);
  for(const extra of [{isCompleted:true},{participantIds:['a','c']},{dateKey:'2020-01-01'}])assert.equal(matchesTraining(user,{...training,...extra}),false);
});
test('inbox retention caps history and repeated delivery preserves read state',async()=>{
  const f=fixture({'users/b':{},'pushDevices/d':{uid:'b',token:'secret-token',updatedAt:Date.now()}}),j=job();
  await deliverNotification(f.db,f.messaging,j,'b');
  assert.equal(f.sends.length,1);assert.equal(f.sends[0].data.body,'Вам написали в SportBuddy.');
  const inbox=f.rows.get('notificationInboxes/b');inbox.entries[0].read=true;
  await deliverNotification(f.db,f.messaging,j,'b');
  assert.equal(f.sends.length,1);assert.equal(inbox.entries[0].read,true);
  const entries=Array.from({length:120},(_,i)=>({id:String(i),createdAt:Date.now()}));
  assert.equal(mergeInbox(entries,{id:'new',createdAt:Date.now()}).length,100);
  assert.equal(mergeInbox([{id:'expired',createdAt:0}],{id:'new',createdAt:Date.now()}).length,1);
});
test('quiet hours keep history without push; disabled category and blocked actor get neither',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-10-01T21:00:00Z')});
  const f=fixture({'users/b':{},'notificationSettings/b':{quiet:true},'pushDevices/d':{uid:'b',token:'token',updatedAt:Date.now()}});
  await deliverNotification(f.db,f.messaging,job(),'b');assert.equal(f.sends.length,0);assert.equal(f.rows.get('notificationInboxes/b').entries.length,1);
  for(const records of [{'users/b':{},'notificationSettings/b':{messages:false}},{'users/b':{blockedUserIds:['a']}}]){
    const x=fixture(records);await deliverNotification(x.db,x.messaging,job(),'b');assert.equal(x.rows.has('notificationInboxes/b'),false);
  }
});
test('provider failure leaves durable inbox retryable; invalid token is removed',async()=>{
  const f=fixture({'users/b':{},'pushDevices/d':{uid:'b',token:'token',updatedAt:Date.now()}}),j=job();
  await assert.rejects(deliverNotification(f.db,{send:async()=>{throw Object.assign(Error(),{code:'messaging/server-unavailable'});}},j,'b'));
  assert.equal(f.rows.get('notificationInboxes/b').entries[0].pushDone,false);
  await deliverNotification(f.db,{send:async()=>{throw Object.assign(Error(),{code:'messaging/registration-token-not-registered'});}},j,'b');
  assert.equal(f.rows.has('pushDevices/d'),false);assert.equal(f.rows.get('notificationInboxes/b').entries[0].pushDone,true);
});
test('service worker ignores pushes for a logged-out or different account',async()=>{
  const handlers={},shown=[];let identity='b';
  const self={addEventListener:(name,fn)=>handlers[name]=fn,clients:{matchAll:async()=>[]},registration:{showNotification:async(...args)=>shown.push(args)}};
  vm.runInNewContext(readFileSync('public/sw.js','utf8'),{self,URL,caches:{open:async()=>({match:async()=>({text:async()=>identity})})}});
  async function push(recipient){let work;handlers.push({data:{json:()=>({data:{recipient,eventId:'x',title:'Message',body:'New',link:'#chat=t'}})},waitUntil:p=>work=p});await work;}
  await push('a');assert.equal(shown.length,0);await push('b');assert.equal(shown.length,1);identity='';await push('b');assert.equal(shown.length,1);
});

// Exercise the public API boundary: identity comes only from the verified token.
const {build}=await import('esbuild');
const bundled=await build({entryPoints:['api/notifications.js'],bundle:true,platform:'node',format:'esm',write:false,plugins:[{name:'fake-admin',setup(b){
  b.onResolve({filter:/^firebase-admin\//},args=>({path:args.path,namespace:'fake'}));
  b.onLoad({filter:/.*/,namespace:'fake'},args=>({contents:{
    'firebase-admin/app':'export const getApps=()=>[{}],cert=x=>x,initializeApp=()=>{};',
    'firebase-admin/auth':'export const getAuth=()=>({verifyIdToken:async()=>({uid:globalThis.__notificationUid})});',
    'firebase-admin/firestore':'export const getFirestore=()=>globalThis.__notificationDb;'
  }[args.path],loader:'js'}));
}}]});
const {default:notificationHandler}=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'));
async function request(f,uid,body,authorized=true){
  globalThis.__notificationUid=uid;globalThis.__notificationDb=f.db;
  const res={statusCode:200,status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;}};
  await notificationHandler({method:'POST',headers:authorized?{authorization:'Bearer test'}:{},body},res);return res;
}
test('notification API rejects anonymous callers and ignores forged inbox owner',async()=>{
  const f=fixture({'users/a':{},'notificationInboxes/a':{entries:[{id:'a1',read:false}]},'notificationInboxes/b':{entries:[{id:'b1',read:false}]}});
  assert.equal((await request(f,'a',{action:'read',ids:['a1']},false)).statusCode,401);
  assert.equal((await request(f,'a',{action:'read',ownerId:'b',ids:['b1']})).statusCode,200);
  assert.equal(f.rows.get('notificationInboxes/b').entries[0].read,false);
  await request(f,'a',{action:'read',ids:['a1']});assert.equal(f.rows.get('notificationInboxes/a').entries[0].read,true);
});
test('notification API cannot unregister another account device and rate limits self tests',async()=>{
  const {notificationId}=await import('../server/notification-policy.js');const token='a-device-token-long-enough';
  const f=fixture({'users/a':{},['pushDevices/'+notificationId(token)]:{uid:'b',token}});
  await request(f,'a',{action:'unregister',token});assert.equal(f.rows.has('pushDevices/'+notificationId(token)),true);
  assert.equal((await request(f,'a',{action:'test',ownerId:'b'})).statusCode,200);
  const job=[...f.rows].find(([key])=>key.startsWith('notificationOutbox/'))[1];assert.deepEqual(job.recipients,['a']);
  assert.equal((await request(f,'a',{action:'test'})).statusCode,429);
});

test('friend request reaches inbox and FCM with the same destination exactly once',async()=>{
  const f=fixture({'users/b':{},'pushDevices/d':{uid:'b',token:'token',updatedAt:Date.now()},'friendRequests/a__b':{fromId:'a',toId:'b',status:'pending',requestVersion:'v1'}});
  const j={...job(),category:'friends',kind:'friend_request',entityId:'a__b',requestVersion:'v1',message:'Роман хочет добавить вас в друзья.',link:'#profile-friends'};
  await deliverNotification(f.db,f.messaging,j,'b');await deliverNotification(f.db,f.messaging,j,'b');
  assert.equal(f.rows.get('notificationInboxes/b').entries.length,1);
  assert.equal(f.sends.length,1);assert.equal(f.sends[0].data.link,'#profile-friends');assert.equal(f.sends[0].data.recipient,'b');
});
test('cancelled, accepted, deleted or superseded friend requests are not delivered',async()=>{
  for(const request of [undefined,{status:'declined',requestVersion:'v1'},{status:'accepted',requestVersion:'v1'},{status:'pending',requestVersion:'v2'}]){
    const f=fixture({'users/b':{},...(request?{'friendRequests/a__b':{fromId:'a',toId:'b',...request}}:{})});
    await deliverNotification(f.db,f.messaging,{...job(),category:'friends',kind:'friend_request',entityId:'a__b',requestVersion:'v1'},'b');
    assert.equal(f.rows.has('notificationInboxes/b'),false);assert.equal(f.sends.length,0);
  }
});
test('friend request remains available in inbox without a push token',async()=>{
  const f=fixture({'users/b':{},'friendRequests/a__b':{fromId:'a',toId:'b',status:'pending',requestVersion:'v1'}});
  await deliverNotification(f.db,f.messaging,{...job(),category:'friends',kind:'friend_request',entityId:'a__b',requestVersion:'v1'},'b');
  assert.equal(f.rows.get('notificationInboxes/b').entries[0].type,'friend_request');assert.equal(f.sends.length,0);
});

test('leisure invitations require interest, available places and an open future meeting',async()=>{
  const event={status:'open',startsAt:Date.now()+86400000,participantIds:['a'],capacity:6,participantGender:'any'};
  const notification={...job(),category:'events',kind:'leisure_new',entityId:'outing',link:'#leisure=outing'};
  for(const [profile,meeting,allowed] of [
    [{sports:['Активный отдых']},event,true],
    [{sports:['Бег']},event,false],
    [{sports:['Активный отдых']},{...event,status:'cancelled'},false],
    [{sports:['Активный отдых']},{...event,startsAt:Date.now()-1},false],
    [{sports:['Активный отдых']},{...event,capacity:1},false],
    [{sports:['Активный отдых'],gender:'male'},{...event,participantGender:'female'},false]
  ]){
    const f=fixture({'users/b':profile,'leisureEvents/outing':meeting});
    await deliverNotification(f.db,f.messaging,notification,'b');
    assert.equal(f.rows.has('notificationInboxes/b'),allowed);
  }
});

test('global push pause keeps inbox and does not send deferred surprise alerts',async()=>{
 const f=fixture({'users/b':{},'pushDevices/d':{uid:'b',token:'token',updatedAt:Date.now()}}),j=job();
 await deliverNotification(f.db,f.messaging,j,'b',false);
 assert.equal(f.rows.get('notificationInboxes/b').entries.length,1);assert.equal(f.sends.length,0);
 await deliverNotification(f.db,f.messaging,j,'b',true);assert.equal(f.sends.length,0);
});


test('Android background payload has visible notification and omits private content; web stays data-only',async()=>{
 const f=fixture({'users/b':{},'pushDevices/d':{uid:'b',token:'token',platform:'android',updatedAt:Date.now()}});
 const event={...job(),title:'Private name',message:'Private message'};
 await deliverNotification(f.db,f.messaging,event,'b');
 const message=f.sends[0];assert.equal(message.notification.title,'SportBuddy78');
 assert.equal(message.android.notification.channelId,'sportbuddy');
 assert.equal(message.data.recipient,'b');assert.equal(message.data.link,event.link);
 assert.equal(JSON.stringify(message).includes('Private'),false);
 const web=fixture({'users/b':{},'pushDevices/d':{uid:'b',token:'token',updatedAt:Date.now()}});
 await deliverNotification(web.db,web.messaging,event,'b');assert.equal(web.sends[0].notification,undefined);
});

test('device registration records Android platform under authenticated owner',async()=>{
 const f=fixture({'users/a':{}}),token='android-token-long-enough';
 const result=await request(f,'a',{action:'register',uid:'b',token,platform:'android'});
 assert.equal(result.statusCode,200);
 const device=[...f.rows].find(([key])=>key.startsWith('pushDevices/'))[1];
 assert.equal(device.uid,'a');assert.equal(device.platform,'android');
 assert.equal((await request(f,'a',{action:'register',token,platform:'other'})).statusCode,400);
});

test('trainer request push is suppressed after cancellation or replacement and delivered only to participants',async()=>{
 const request={version:'v1',status:'pending',trainerId:'b',clientId:'a'};
 const j={...job(),category:'trainings',kind:'trainer_booking',entityId:'r',requestVersion:'v1',bookingStatus:'pending',link:'#trainer-requests'};
 for(const patch of [{status:'cancelled'},{status:'accepted'},{version:'v2'},{trainerId:'other'}]){
  const f=fixture({'users/b':{},'trainerBookings/r':{...request,...patch}});
  await deliverNotification(f.db,f.messaging,j,'b');assert.equal(f.rows.has('notificationInboxes/b'),false);
 }
 const f=fixture({'users/b':{},'trainerBookings/r':request,'pushDevices/d':{uid:'b',token:'token',updatedAt:Date.now()}});
 await deliverNotification(f.db,f.messaging,j,'b');assert.equal(f.sends.length,1);assert.equal(f.rows.get('notificationInboxes/b').entries[0].link,'#trainer-requests');
});

 test('notification API denies missing and suspended profiles',async()=>{
  assert.equal((await request(fixture(),'a',{action:'test'})).statusCode,404);
  assert.equal((await request(fixture({'users/a':{isSuspended:true}}),'a',{action:'test'})).statusCode,403);
 });

test('invalid response from old device binding cannot delete a newly registered account',async()=>{
 const f=fixture({'users/b':{},'pushDevices/d':{uid:'b',token:'token',updatedAt:Date.now()}});
 const changed={uid:'c',token:'token',updatedAt:Date.now()+1};
 await deliverNotification(f.db,{send:async()=>{f.rows.set('pushDevices/d',changed);throw Object.assign(Error(),{code:'messaging/registration-token-not-registered'});}},job(),'b');
 assert.deepEqual(f.rows.get('pushDevices/d'),changed);
});
test('queued training message is not delivered after membership is removed',async()=>{
 const f=fixture({'users/b':{},'trainings/tr_1':{participantIds:['a']},'pushDevices/d':{uid:'b',token:'token',updatedAt:Date.now()}});
 const j={...job(),link:'#chat=training_tr_1'};
 await deliverNotification(f.db,f.messaging,j,'b');
 assert.equal(f.rows.has('notificationInboxes/b'),false);assert.equal(f.sends.length,0);
 f.rows.set('trainings/tr_1',{participantIds:['a','b']});
 await deliverNotification(f.db,f.messaging,j,'b');assert.equal(f.sends.length,1);
});
test('suspended account cannot register but may remove its own existing push binding',async()=>{
 const {notificationId}=await import('../server/notification-policy.js');const token='a-device-token-long-enough';
 const key='pushDevices/'+notificationId(token),f=fixture({'users/a':{isSuspended:true},[key]:{uid:'a',token}});
 assert.equal((await request(f,'a',{action:'register',token})).statusCode,403);
 assert.equal((await request(f,'a',{action:'unregister',token})).statusCode,200);assert.equal(f.rows.has(key),false);
});

test('match notifications honor preferences and reject removed, replaced or blocked relationships',async()=>{
 const base={'users/a':{matchIds:['b']},'users/b':{matchIds:['a']},'matchPairs/chat_a__b':{active:true,version:'v1'}};
 const match={...job(),category:'friends',kind:'match',entityId:'chat_a__b',requestVersion:'v1'};
 for(const patch of [{'matchPairs/chat_a__b':{active:false}},{'matchPairs/chat_a__b':{active:true,version:'v2'}},{'users/a':{matchIds:['b'],blockedUserIds:['b']}},{'users/b':{matchIds:[]}},{'notificationSettings/b':{friends:false}}]){
  const f=fixture({...base,...patch});await deliverNotification(f.db,f.messaging,match,'b');assert.equal(f.rows.has('notificationInboxes/b'),false);assert.equal(f.sends.length,0);
 }
 const f=fixture(base);await deliverNotification(f.db,f.messaging,match,'b');assert.ok(f.rows.has('notificationInboxes/b'));
});
