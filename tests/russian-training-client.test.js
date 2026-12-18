import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/services/russianTrainings.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {createRussianTrainingClient}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const at='2027-01-02T00:00:00.000Z',json=v=>new Response(JSON.stringify(v),{headers:{'content-type':'application/json'}});
const draft={title:'Synthetic training',sport:'football',description:'Fixture',participantsMax:2,lat:59.9386,lng:30.3141,dateKey:'2027-01-03',time:'15:00'};
const training={...draft,id:'tr_fixture',createdBy:'a',cityId:'spb',status:'active',participantGender:'any',level:'amateur',participantIds:['a'],isCompleted:false,isOfficial:false,locationName:'Санкт-Петербург'};
function fixture(handlers){let current={uid:'a',sessionId:'one',accessToken:'token'};const calls=[];const client=createRussianTrainingClient({uid:'a',sessionId:'one',session:async()=>current,request:async(path,init)=>{calls.push({path,init});assert.equal(init.headers.Authorization,'Bearer token');return handlers[path](init);}});return {client,calls,change:v=>{current=v;}};}
test('create uses caller key and strips no unauthorized fields silently',async()=>{
 const f=fixture({'/trainings/create':i=>{assert.equal(JSON.parse(i.body).requestId,'stable-draft');return json({training});}});
 assert.equal((await f.client.create(draft,'stable-draft')).id,training.id);
 await assert.rejects(f.client.create({...draft,isOfficial:true},'stable-draft'));
 await assert.rejects(f.client.create({...draft,venueId:'venue-1'},'stable-draft'));
 assert.equal(f.calls.length,1);
});
test('membership and credit must be server-confirmed for this account',async()=>{
 const f=fixture({'/trainings/membership':()=>json({joined:true,participantIds:['a','b']}),'/trainings/credit':()=>json({total:1,credit:{id:'a_2027-01-02',userId:'b',trainingId:training.id,source:'organizer-completion',dayKey:'2027-01-02',timestamp:100,trainingTitle:'Fixture',sport:'football'}})});
 assert.equal((await f.client.membership(training.id,true)).joined,true);
 await assert.rejects(f.client.credit(training.id,'organizer-completion'));
 await assert.rejects(f.client.membership(training.id,false));
});
test('group history cursor follows oldest returned message and invalidates on relogin',async()=>{
 const m={id:'msg_fixture',senderId:'b',text:'Hi',createdAt:at};
 const f=fixture({'/trainings/messages':()=>json({chatId:'training_'+training.id,archived:true,messages:[m],readThroughId:m.id,nextCursor:{before:at,beforeId:m.id}})});
 assert.equal((await f.client.messages(training.id)).archived,true);
 let finish;const pending=new Promise(r=>{finish=r;});const g=fixture({'/trainings/messages':()=>pending});const run=g.client.messages(training.id);await new Promise(r=>setImmediate(r));g.change({uid:'a',sessionId:'two',accessToken:'new'});finish(json({chatId:'training_'+training.id,archived:false,messages:[m],readThroughId:m.id,nextCursor:null}));await assert.rejects(run,/Аккаунт изменился/);
});

test('home requests the nearest bounded city-specific trainings, rejects mixed city and out-of-order results',async()=>{const f=fixture({'/trainings/home':i=>{assert.equal(JSON.parse(i.body).cityId,'spb');return json({trainings:[training]});}});assert.equal((await f.client.home('spb'))[0].id,training.id);for(const rows of [[{...training,cityId:'khb'}],[training,{...training,id:'earlier',time:'14:00'}],Array.from({length:5},(_,i)=>({...training,id:'tr_'+i}))]){const g=fixture({'/trainings/home':()=>json({trainings:rows})});await assert.rejects(g.client.home('spb'));}});

test('weekly credits use an authenticated GET and never invent incomplete history',async()=>{const since='2026-12-26T00:00:00.000Z',asOf='2027-01-02T00:00:00.000Z';const f=fixture({'/trainings/weekly-credits':i=>{assert.equal(i.method,'GET');return json({completed:2,knownCompleted:2,complete:true,since,asOf});}});assert.equal((await f.client.weeklyCredits()).completed,2);const g=fixture({'/trainings/weekly-credits':()=>json({completed:null,knownCompleted:1,complete:false,since,asOf})});assert.equal((await g.client.weeklyCredits()).completed,null);for(const invalid of [{completed:3,knownCompleted:2,complete:true,since,asOf},{completed:1,knownCompleted:1,complete:false,since,asOf},{completed:9,knownCompleted:9,complete:true,since,asOf},{completed:0,knownCompleted:0,complete:true,since:asOf,asOf}])await assert.rejects(fixture({'/trainings/weekly-credits':()=>json(invalid)}).client.weeklyCredits());});

test('training read verifies exact chat and message, validates server unread count',async()=>{const f=fixture({'/trainings/read':i=>{assert.deepEqual(JSON.parse(i.body),{trainingId:training.id,messageId:'msg_a'});return json({trainingId:training.id,readThrough:'msg_a',unreadCount:3});}});assert.equal(await f.client.read(training.id,'msg_a'),3);await assert.rejects(fixture({'/trainings/read':()=>json({trainingId:'other',readThrough:'msg_a',unreadCount:0})}).client.read(training.id,'msg_a'));});

test('training detail uses exact id and rejects mismatched results',async()=>{const f=fixture({'/trainings/list':i=>{assert.deepEqual(JSON.parse(i.body),{cityId:'spb',history:false,trainingId:'tr_fixture'});return json({trainings:[training]});}});assert.equal((await f.client.detail('spb','tr_fixture')).id,'tr_fixture');assert.equal(await fixture({'/trainings/list':()=>json({trainings:[]})}).client.detail('spb','tr_fixture'),null);await assert.rejects(fixture({'/trainings/list':()=>json({trainings:[{...training,id:'other'}]})}).client.detail('spb','tr_fixture'));});

test('cancelled training detail is accepted only for a participant',async()=>{const result={...training,status:'cancelled'};assert.equal((await fixture({'/trainings/list':()=>json({trainings:[result]})}).client.detail('spb','tr_fixture')).status,'cancelled');await assert.rejects(fixture({'/trainings/list':()=>json({trainings:[{...result,participantIds:['b']}]})}).client.detail('spb','tr_fixture'));});

 test('native check-in evidence is strictly bounded and optional for browser compatibility',async()=>{
 const evidence={source:'android_native',mocked:true,accuracyMeters:12,ageMs:400},challenge='a'.repeat(64);
 const f=fixture({'/trainings/checkin':i=>{const b=JSON.parse(i.body);assert.equal(b.challenge,challenge);if(b.locationEvidence)assert.deepEqual(b.locationEvidence,evidence);return json({checkIn:{trainingId:training.id,userId:'a',timestamp:100,verified:true,distanceMeters:7},distanceMeters:7});}});
 assert.equal((await f.client.checkin(training.id,challenge,draft.lat,draft.lng,undefined,evidence)).distanceMeters,7);
 assert.equal((await f.client.checkin(training.id,challenge,draft.lat,draft.lng)).distanceMeters,7);
 for(const bad of [{...evidence,mocked:'false'},{...evidence,ageMs:10001},{...evidence,accuracyMeters:101},{...evidence,source:'fake'}])await assert.rejects(f.client.checkin(training.id,challenge,draft.lat,draft.lng,undefined,bad));
 assert.equal(f.calls.length,2);
 });

test('check-in challenge is training-bound and malformed responses cannot reach GPS submission',async()=>{
 const challenge='a'.repeat(64);
 const f=fixture({'/trainings/checkin-challenge':i=>{assert.deepEqual(JSON.parse(i.body),{trainingId:training.id});return json({trainingId:training.id,challenge,expiresInMs:90000});}});
 assert.deepEqual(await f.client.checkinChallenge(training.id),{challenge,appProofRequired:false});
 assert.deepEqual(await fixture({'/trainings/checkin-challenge':()=>json({trainingId:training.id,challenge,expiresInMs:90000,appProofRequired:true})}).client.checkinChallenge(training.id),{challenge,appProofRequired:true});
 for(const bad of [{trainingId:'other',challenge,expiresInMs:90000},{trainingId:training.id,challenge:'bad',expiresInMs:90000},{trainingId:training.id,challenge,expiresInMs:999999}])
  await assert.rejects(fixture({'/trainings/checkin-challenge':()=>json(bad)}).client.checkinChallenge(training.id));
 await assert.rejects(f.client.checkin(training.id,'bad',draft.lat,draft.lng));
 assert.equal(f.calls.length,1);
});

test('native attestation envelope must be bounded and match native evidence',async()=>{
 const challenge='a'.repeat(64),evidence={source:'android_native',mocked:false,accuracyMeters:12,ageMs:200},proof={version:1,chain:['YWJjZA==','YWJjZA=='],signature:'YWJjZA=='};
 const f=fixture({'/trainings/checkin':i=>{assert.deepEqual(JSON.parse(i.body).attestation,proof);return json({checkIn:{trainingId:training.id,userId:'a',timestamp:100,verified:true,distanceMeters:7},distanceMeters:7});}});
 await f.client.checkin(training.id,challenge,draft.lat,draft.lng,undefined,evidence,proof);
 await assert.rejects(f.client.checkin(training.id,challenge,draft.lat,draft.lng,undefined,undefined,proof));
 for(const bad of [{...proof,version:2},{...proof,chain:['a']},{...proof,chain:['Y'.repeat(8000),'Y'.repeat(8000)]},{...proof,root:'forged'}])await assert.rejects(f.client.checkin(training.id,challenge,draft.lat,draft.lng,undefined,evidence,bad));
 assert.equal(f.calls.length,1);
});
