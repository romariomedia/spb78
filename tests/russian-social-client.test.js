import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
async function load(path){const b=await build({entryPoints:[path],bundle:true,format:'esm',platform:'node',write:false});return import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));}
const {createRussianSocialClient}=await load('src/services/russianSocial.ts');
const {createRussianMessagingClient}=await load('src/services/russianMessaging.ts');
const at='2027-01-02T00:00:00.000Z',json=v=>new Response(JSON.stringify(v),{headers:{'content-type':'application/json'}});
function fixture(handlers){let current={uid:'a',sessionId:'one',accessToken:'token'};const calls=[];const options={uid:'a',sessionId:'one',session:async()=>current,request:async(path,init)=>{calls.push({path,init});assert.equal(init.headers.Authorization,'Bearer token');return handlers[path](init);}};return {social:createRussianSocialClient(options),chat:createRussianMessagingClient(options),calls,change:v=>{current=v;}};}
test('profile only allows editable fields and verifies owner',async()=>{
 const p={id:'a',name:'Synthetic',cityId:'spb',email:'fixture@example.test',bio:'',sports:[],unknownPrivate:'secret'};
 const f=fixture({'/profile/me':()=>json({profile:p}),'/profile/update':i=>{assert.deepEqual(JSON.parse(i.body),{updates:{bio:'new'}});return json({profile:{...p,bio:'new'}});}});
 assert.equal('unknownPrivate' in await f.social.profile(),false);await assert.rejects(f.social.updateProfile({isVerified:true}));
 assert.equal((await f.social.updateProfile({bio:'new'})).bio,'new');
 await assert.rejects(fixture({'/profile/me':()=>json({profile:{...p,id:'b'}})}).social.profile());
});
test('discovery strips private and unknown fields and requires current consent',async()=>{
 const p={id:'b',name:'Synthetic',publicConsentVersion:'SB78-PUBLIC-2026-10-26',email:'private',phone:'private',birthDate:'private',lat:12,lng:34,unknown:'private'};
 const f=fixture({'/profiles/discover':()=>json({profiles:[p]})});
 assert.deepEqual(await f.social.discover('spb'),[{id:'b',name:'Synthetic',publicConsentVersion:p.publicConsentVersion}]);
 await assert.rejects(fixture({'/profiles/discover':()=>json({profiles:[{...p,publicConsentVersion:'old'}]})}).social.discover('spb'));
 await assert.rejects(f.social.grantConsent(['identity'],false));assert.equal(f.calls.length,1);
});
test('send preserves request ID and rejects wrong participant or old session',async()=>{
 const id='dm_'+'a'.repeat(64),chatId='direct_'+'b'.repeat(64),m={id,senderId:'a',text:'Hi',createdAt:at,deletedAt:null,readAt:null,replyToId:null};
 const f=fixture({'/chats/direct/send':i=>{assert.equal(JSON.parse(i.body).requestId,'stable-draft');return json({chatId,message:m});}});
 assert.equal((await f.chat.send('b',{requestId:'stable-draft',text:'Hi'})).message.id,id);
 await assert.rejects(fixture({'/chats/direct/send':()=>json({chatId,message:{...m,senderId:'c'}})}).chat.send('b',{requestId:'stable-draft',text:'Hi'}));
 let finish;const pending=new Promise(r=>{finish=r;});const g=fixture({'/chats/direct/history':()=>pending});const run=g.chat.history('b');await new Promise(r=>setImmediate(r));g.change({uid:'a',sessionId:'two',accessToken:'other'});finish(json({chatId,messages:[m],nextCursor:null}));await assert.rejects(run,/Аккаунт изменился/);
});
test('posting requires explicit consent and never retries a toggle',async()=>{
 const f=fixture({});await assert.rejects(f.social.createPost('hi','',false));assert.equal(f.calls.length,0);
 const g=fixture({'/feed/mutate':()=>new Response(JSON.stringify({error:'SOCIAL_UNAVAILABLE'}),{status:503,headers:{'content-type':'application/json'}})});
 await assert.rejects(g.social.toggleLike('post_12345678-1234-1234-1234-123456789012'));assert.equal(g.calls.length,1);
});

test('related profiles must belong to requested ids and respect current public consent',async()=>{
 const p={id:'b',name:'Synthetic',publicConsentVersion:'SB78-PUBLIC-2026-10-26',email:'private',phone:'private'};
 const f=fixture({'/profiles/related':i=>{assert.deepEqual(JSON.parse(i.body),{ids:['b','c']});return json({profiles:[p]});}});
 assert.deepEqual(await f.social.relatedProfiles(['b','c']),[{id:'b',name:'Synthetic',publicConsentVersion:p.publicConsentVersion}]);
 await assert.rejects(f.social.relatedProfiles(['a']));await assert.rejects(f.social.relatedProfiles(['b','b']));assert.equal(f.calls.length,1);
 for(const rows of [[{...p,id:'d'}],[{...p,publicConsentVersion:'old'}],[p,p]])await assert.rejects(fixture({'/profiles/related':()=>json({profiles:rows})}).social.relatedProfiles(['b','c']));
});

test('nearby uses account district, validates results and excludes coordinates',async()=>{const p={id:'b',name:'Synthetic',districtId:'spb-centralny',publicConsentVersion:'SB78-PUBLIC-2026-10-26',lat:12,lng:34,hasUsedGeolocation:true,lastGeoAt:'private'};const districtId='spb-tsentralny',row={...p,districtId};const f=fixture({'/profiles/nearby':i=>{assert.deepEqual(JSON.parse(i.body),{});return json({districtId,profiles:[row],hasMore:false});}});assert.deepEqual(await f.social.nearby(),{districtId,profiles:[{id:'b',name:'Synthetic',districtId,publicConsentVersion:p.publicConsentVersion}],hasMore:false});for(const invalid of [{districtId,profiles:[{...row,districtId:'khb-centralny'}],hasMore:false},{districtId,profiles:[row,row],hasMore:false},{districtId:null,profiles:[row],hasMore:false}])await assert.rejects(fixture({'/profiles/nearby':()=>json(invalid)}).social.nearby());});

test('notification preferences are session scoped and only allow supported patches',async()=>{
 const prefs={rewards:true,messages:true,friends:true,trainings:true,quiet:false,quietStart:23,quietEnd:8};
 const f=fixture({'/notifications/settings':i=>{if(i.method==='GET')return json({settings:prefs});assert.deepEqual(JSON.parse(i.body),{patch:{messages:false}});return json({settings:{...prefs,messages:false}});}});
 assert.deepEqual(await f.chat.notificationSettings(),prefs);assert.equal((await f.chat.updateNotificationSettings({messages:false})).messages,false);
 await assert.rejects(f.chat.updateNotificationSettings({quietEnd:24}));await assert.rejects(f.chat.updateNotificationSettings({events:false}));assert.equal(f.calls.length,2);
});

test('BOX notifications expose only validated owner reward destinations',async()=>{
 const uuid='00000000-0000-4000-8000-000000000001',id='boxn_'+uuid,notice={id,kind:'reward',rewardKind:'support_answered',rewardId:uuid,createdAt:'2027-01-02T00:00:00.000Z',readAt:null};
 const f=fixture({'/notifications/list':()=>json({notifications:[notice]})});assert.deepEqual((await f.chat.notifications())[0],notice);
 const bad=fixture({'/notifications/list':()=>json({notifications:[{...notice,rewardId:'https://example.test'}]})});await assert.rejects(bad.chat.notifications());
});
