import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
async function load(path){const b=await build({entryPoints:[path],bundle:true,format:'esm',platform:'node',write:false});return import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));}
const {createRussianSportIdClient}=await load('src/services/russianSportId.ts');
const {createRussianTrainerClient}=await load('src/services/russianTrainers.ts');
const at='2027-01-02T00:00:00Z',uuid='12345678-1234-1234-1234-123456789012',json=v=>new Response(JSON.stringify(v),{headers:{'content-type':'application/json'}});
function fixture(handlers){let current={uid:'a',sessionId:'one',accessToken:'token'};const calls=[];const options={uid:'a',sessionId:'one',session:async()=>current,request:async(path,init)=>{calls.push({path,init});assert.equal(init.headers.Authorization,'Bearer token');return handlers[path](init);}};return {id:createRussianSportIdClient(options),trainer:createRussianTrainerClient(options),calls,change:v=>{current=v;}};}
const draft={mainSport:'',level:'beginner',rankTitle:'',yearsExperience:0,declaredAchievements:[]};
const profile={...draft,rankVerification:'declared',levelLabel:'Начинающий',publicEnabled:false,publicSlug:''};
const progress={tier:'bronze',cycleDays:0,cycleWorkouts:0,totals:{bronze:0,silver:0,gold:0},cyclesCompleted:{bronze:0,silver:0,gold:0},lastClaimDayKey:null,hasWorkoutEver:false};
test('passport rejects forged verified fields and explicit publication consent is separate',async()=>{
 const f=fixture({'/sport-id/profile':()=>json({profile}),'/sport-id/state':()=>json({profile,progress,medals:0,totalWorkouts:0,premiumUntil:null})});
 assert.equal((await f.id.state()).medals,0);await assert.rejects(f.id.save({...draft,publicEnabled:true}));
 await assert.rejects(f.id.save({...draft,declaredAchievements:[{id:'one',title:'Result',date:'',sport:'',placement:'',verification:'verified'}]}));
 await assert.rejects(f.id.publication(true,false));assert.equal((await f.id.save(draft)).rankVerification,'declared');
 assert.equal(f.calls.length,2);
});
test('medal count and promo ownership are checked',async()=>{
 const f=fixture({'/sport-id/claim':()=>json({progress,medals:999,streak:0,rewardGiven:false,promoted:false,newTier:'bronze',promo:null})});
 await assert.rejects(f.id.claim());
 const g=fixture({'/sport-id/claim':()=>json({progress,medals:0,streak:0,rewardGiven:true,promoted:false,newTier:'bronze',promo:{ownerId:'other',source:'streak',code:'SB-AAAAAAAAAAAAAAAA',days:5,createdAt:at}})});
 await assert.rejects(g.id.claim());
});
test('private evidence uses raw bytes and late response cannot cross login',async()=>{
 let finish;const pending=new Promise(r=>{finish=r;});const f=fixture({'/sport-id/verification/evidence':i=>{assert.equal(i.headers['Content-Type'],'image/png');assert.ok(i.body instanceof Blob);return pending;}});
 const run=f.id.uploadEvidence(new Blob([new Uint8Array([1,2,3])],{type:'image/png'}));await new Promise(r=>setImmediate(r));f.change({uid:'a',sessionId:'two',accessToken:'next'});finish(json({id:uuid,mediaType:'image',mimeType:'image/jpeg',bytes:3}));await assert.rejects(run,/Аккаунт изменился/);
});
test('booking decision keeps exact version and does not create fake match',async()=>{
 const row={id:'a'.repeat(64),version:uuid,trainerId:'a',clientId:'b',trainerName:'Trainer',clientName:'Client',sport:'fixture',hourlyRate:1500,currency:'RUB',durationMinutes:60,serviceDescription:'',preferredTime:'Tomorrow',note:'',status:'pending',chatId:'',createdAt:at,updatedAt:at};
 const f=fixture({'/sport-id/trainer/bookings/list':()=>json({requests:[row],nextCursor:null}),'/sport-id/trainer/bookings/mutate':i=>{assert.deepEqual(JSON.parse(i.body),{operation:'accept',requestId:row.id,version:uuid});return json({request:{...row,status:'accepted',chatId:'direct_'+'b'.repeat(64)}});}});
 const p=(await f.trainer.bookings('trainer')).requests[0];
 await assert.rejects(f.trainer.decide(p,'cancel'));const result=await f.trainer.decide(p,'accept');assert.equal(result.hourlyRate,1500);assert.equal(result.status,'accepted');assert.equal('matchIds' in result,false);
});

test('Summit state requires both confirmed lifetime totals and only accepts a server-issued reward',async()=>{
 const tierProgress={...progress,totals:{bronze:7,silver:7,gold:189},hasWorkoutEver:true};
 const base={profile,progress:tierProgress,medals:203,totalWorkouts:999,premiumUntil:null};
 let ascent={medals:203,workouts:99,level:29,eligible:false,rewardEnabled:true,reward:null};
 let claimResponse={ascent,premiumUntil:at};
 const f=fixture({'/sport-id/state':()=>json({...base,ascent}),'/sport-id/ascent/claim':req=>{assert.deepEqual(JSON.parse(req.body),{});return json(claimResponse);}});
 assert.equal((await f.id.state()).ascent.level,29);assert.equal((await f.id.state()).ascent.workouts,99);
 assert.equal((await f.id.claimAscent()).ascent.reward,null);
 ascent={...ascent,level:30};await assert.rejects(f.id.state());
 ascent={...ascent,workouts:100,eligible:true,reward:null};assert.equal((await f.id.state()).ascent.level,30);
 const reward={grantedAt:at,premiumUntil:'2027-04-12T00:00:00Z',merchStatus:'pending'};claimResponse={ascent:{...ascent,reward},premiumUntil:reward.premiumUntil};
 assert.deepEqual((await f.id.claimAscent()).ascent.reward,reward);
 claimResponse={...claimResponse,ascent:{...ascent,reward:{...reward,merchStatus:'free-money'}}};await assert.rejects(f.id.claimAscent());
 ascent={...ascent,medals:202,level:29,eligible:false};await assert.rejects(f.id.state());
});
