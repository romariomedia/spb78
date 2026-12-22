import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const out=await build({entryPoints:['src/services/russianAdmin.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {createRussianAdminClient}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
const at='2027-01-02T00:00:00.000Z',email='admin@example.test',token='a'.repeat(64),now=()=>Date.parse('2027-01-01T23:00:00.000Z');
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
function fixture(overrides={}){
 const calls=[];
 const handlers={'/auth/request-otp':()=>json({expiresAt:at,retryAfterSeconds:60}),'/auth/verify-otp':()=>json({sessionId:token,expiresAt:at}),'/auth/session':()=>json({authorized:true,email,expiresAt:at}),'/auth/revoke':()=>json({ok:true}),'/premium/prices':()=>json({monthlyRub:790,yearlyRub:5900,revision:1}),'/premium/grant':()=>json({userId:'owner',days:30,premiumUntil:at,created:true}),...overrides};
 const client=createRussianAdminClient({now,request:async(path,init)=>{calls.push({path,init});assert.equal(init.cache,'no-store');assert.equal(init.redirect,'error');assert.equal('x-sb78-admin-stage-key' in init.headers,false);return handlers[path](init);}});
 return {client,calls,login:async()=>{await client.requestOtp(email,'synthetic-password');await client.verifyOtp('1234');}};
}
test('admin is independent and only exposes verified session metadata',async()=>{
 const f=fixture();await assert.rejects(f.client.premiumPrices(),{status:401});await f.login();
 assert.deepEqual(f.client.getSession(),{email,expiresAt:at});
 assert.equal(f.calls[0].init.headers.Authorization,undefined);assert.equal(f.calls[1].init.headers.Authorization,undefined);
 assert.equal(f.calls[2].init.headers.Authorization,'Bearer '+token);
 assert.equal((await f.client.premiumPrices()).monthlyRub,790);
 await f.client.logout();assert.equal(f.client.getSession(),null);await assert.rejects(f.client.premiumPrices(),{status:401});
});
test('failed server session verification never authorizes client',async()=>{
 const f=fixture({'/auth/session':()=>json({authorized:true,email:'other@example.test',expiresAt:at})});
 await assert.rejects(f.login());assert.equal(f.client.getSession(),null);
});
test('grant retry uses original UUID after uncertain result',async()=>{
 let attempt=0;const keys=[];
 const f=fixture({'/premium/grant':i=>{keys.push(JSON.parse(i.body).requestId);return ++attempt===1?json({error:'ADMIN_STAGE_UNAVAILABLE'},503):json({userId:'owner',days:30,premiumUntil:at,created:false});}});
 await f.login();const input={userId:'owner',days:30,reason:'Synthetic grant'};
 await assert.rejects(f.client.grantPremium(input));assert.equal((await f.client.grantPremium(input)).created,false);assert.equal(keys[0],keys[1]);
});
test('grant retry retains UUID until the exact successful response is validated',async()=>{
 let attempt=0;const keys=[];
 const f=fixture({'/premium/grant':i=>{keys.push(JSON.parse(i.body).requestId);return ++attempt===1?json({userId:'owner',days:30,premiumUntil:'invalid',created:true}):json({userId:'owner',days:30,premiumUntil:at,created:attempt===3});}});
 await f.login();const input={userId:'owner',days:30,reason:'Synthetic grant'};
 await assert.rejects(f.client.grantPremium(input));assert.equal((await f.client.grantPremium(input)).created,false);assert.equal(keys[0],keys[1]);
 assert.equal((await f.client.grantPremium(input)).created,true);assert.notEqual(keys[1],keys[2]);
});
test('logout discards an outstanding response and 401 clears current session',async()=>{
 let resolve;const pending=new Promise(r=>{resolve=r;});const f=fixture({'/premium/prices':()=>pending});await f.login();
 const result=f.client.premiumPrices();await new Promise(r=>setImmediate(r));await f.client.logout();resolve(json({monthlyRub:790,yearlyRub:5900,revision:1}));await assert.rejects(result,/Сессия администратора изменилась/);
 const g=fixture({'/premium/prices':()=>json({error:'ADMIN_ACCESS_DENIED'},401)});await g.login();await assert.rejects(g.client.premiumPrices(),{status:401});assert.equal(g.client.getSession(),null);
});

test('stock retry uses id not requestId and confirms actual inventory',async()=>{
 const ids=[];let attempt=0;
 const f=fixture({'/rewards/state':()=>json({enabled:false,launchAt:at,stock:[7,14,28].map(tier=>({tier,total:1,available:1}))}),'/rewards/stock':i=>{const b=JSON.parse(i.body);assert.equal('requestId' in b,false);assert.equal(b.confirmedExistingCustomers,true);assert.equal(b.confirmedTerms,true);ids.push(b.id);return ++attempt===1?json({error:'ADMIN_STAGE_UNAVAILABLE'},503):json({id:b.id,created:false});}});
 await f.login();assert.equal((await f.client.rewardsState()).stock[0].available,1);
 const input={tier:7,category:'premium',title:'Fixture',description:'Fixture only',location:'Online',premiumDays:5,confirmedAvailable:true,confirmedExistingCustomers:true,confirmedTerms:true};
 await assert.rejects(f.client.addStock({...input,confirmedAvailable:false}));await assert.rejects(f.client.addStock({...input,confirmedExistingCustomers:false}));await assert.rejects(f.client.addStock({...input,confirmedTerms:false}));await assert.rejects(f.client.addStock(input));assert.equal((await f.client.addStock(input)).created,false);assert.equal(ids[0],ids[1]);
});
test('verification sends exact request version and private evidence identifier',async()=>{
 const row={id:'f'.repeat(64),userId:'owner',userName:'Fixture',claimType:'trainer',title:'Fixture trainer',sport:'Football',note:'',officialUrl:'',evidenceIds:['12345678-1234-1234-1234-123456789012'],status:'pending',requestVersion:'12345678-1234-1234-1234-123456789013',createdAt:at,trainerLevel:'',reviewNote:''};
 const f=fixture({'/verification/list':()=>json({requests:[row],nextCursor:null}),'/verification/evidence':i=>{const b=JSON.parse(i.body);assert.equal(b.requestVersion,row.requestVersion);assert.equal(b.evidenceId,row.evidenceIds[0]);return new Response(new Uint8Array([255,216,255,217]),{headers:{'content-type':'image/jpeg'}});},'/verification/review':i=>{const b=JSON.parse(i.body);assert.equal(b.expectedVersion,row.requestVersion);return json({ok:true,request:{id:row.id,status:'approved',requestVersion:'12345678-1234-1234-1234-123456789014'}});}});
 await f.login();const p=await f.client.verificationQueue({status:'pending',claimType:'trainer'});assert.equal(p.requests.length,1);
 await assert.rejects(f.client.evidence(row,'not-owned'));assert.equal((await f.client.evidence(row,row.evidenceIds[0])).size,4);
 await assert.rejects(f.client.review(row,'approve','short','pro'));assert.equal((await f.client.review(row,'approve','Verified fixture evidence','pro')).status,'approved');
});

test('catalogue admin preserves revision and publication consent',async()=>{
 const row={subject_type:'massage',subject_id:'spa-fixture',city:'spb',revision:1,published:false,archived:false,card:{name:'Synthetic spa',providerType:'private',isPublished:false}};
 const f=fixture({'/places/list':()=>json({items:[row],nextCursor:null}),'/places/mutate':i=>{const b=JSON.parse(i.body);assert.equal(b.revision,1);if(b.operation==='archive')return json({...row,revision:2,archived:true});assert.equal(b.confirmedPublicConsent,true);return json({...row,revision:2,published:true,card:b.card});}});
 await f.login();const p=(await f.client.places({subjectType:'massage',city:'spb',status:'all',search:'spa',after:null})).items[0];
 const input={...p,card:{...p.card,isPublished:true}};
 await assert.rejects(f.client.savePlace(input),/согласие/);
 assert.equal((await f.client.savePlace({...input,confirmedPublicConsent:true})).published,true);
 assert.equal((await f.client.archivePlace(p)).archived,true);
});

test('catalogue conflict never retries or rebases the original revision',async()=>{
 const row={subject_type:'venue',subject_id:'fixture-venue',city:'spb',revision:4,published:false,archived:false,card:{name:'Fixture',isPublished:false}};
 let calls=0;
 const f=fixture({'/places/list':()=>json({items:[row],nextCursor:null}),'/places/mutate':i=>{calls++;assert.equal(JSON.parse(i.body).revision,4);return json({error:'ADMIN_PLACE_STALE'},409);}});
 await f.login();const p=(await f.client.places({subjectType:'venue',city:'spb',status:'all',search:'',after:null})).items[0];
 const draft={...p,card:{...p.card,name:'Changed'}};
 await assert.rejects(f.client.savePlace(draft),{status:409});
 assert.equal(calls,1);assert.equal(draft.revision,4);assert.equal(draft.card.name,'Changed');assert.ok(f.client.getSession());
});

test('premium tariff save checks exact price and next revision, no blind retry on conflict',async()=>{
 let calls=0;
 const input={monthlyRub:500,yearlyRub:5000,revision:1};
 const f=fixture({'/premium/prices':i=>{calls++;assert.deepEqual(JSON.parse(i.body),input);return calls===1?json({error:'ADMIN_PREMIUM_STALE'},409):json({...input,revision:2});}});
 await f.login();await assert.rejects(f.client.savePremiumPrices(input),{status:409});assert.equal(calls,1);
 assert.deepEqual(await f.client.savePremiumPrices(input),{...input,revision:2});
 const g=fixture({'/premium/prices':()=>json({...input,revision:1})});await g.login();await assert.rejects(g.client.savePremiumPrices(input));
});

test('named promo retry retains request ID and returns previously issued code',async()=>{
 const ids=[];let calls=0;const code='SPB-'+'A'.repeat(24);
 const f=fixture({'/rewards/promo':i=>{const b=JSON.parse(i.body);ids.push(b.requestId);assert.equal(b.userId,'owner');return ++calls===1?json({error:'ADMIN_STAGE_UNAVAILABLE'},503):json({code,source:'partner',days:7,created:false});}});
 await f.login();const input={userId:'owner',days:7,title:'Synthetic promo'};
 await assert.rejects(f.client.issuePromo(input),{status:503});
 assert.deepEqual(await f.client.issuePromo(input),{code,created:false});assert.equal(ids[0],ids[1]);
});
test('verification conflict does not retry or change expected version',async()=>{
 const row={id:'f'.repeat(64),userId:'owner',userName:'Fixture',claimType:'trainer',title:'Fixture trainer',sport:'Football',note:'',officialUrl:'',evidenceIds:[],status:'pending',requestVersion:'12345678-1234-1234-1234-123456789013',createdAt:at,trainerLevel:'',reviewNote:''};
 let calls=0;const f=fixture({'/verification/review':i=>{calls++;assert.equal(JSON.parse(i.body).expectedVersion,row.requestVersion);return json({error:'ADMIN_VERIFICATION_STALE'},409);}});
 await f.login();await assert.rejects(f.client.review(row,'approve','Verified fixture evidence','pro'),{status:409});assert.equal(calls,1);assert.equal(row.status,'pending');
});

test('moderation conflicts retain original revision and never retry automatically',async()=>{
 const calls=[];const f=fixture({'/moderation/suspension':i=>{calls.push(JSON.parse(i.body));return json({error:'ADMIN_MODERATION_STALE'},409);},'/moderation/post-visibility':i=>{calls.push(JSON.parse(i.body));return json({error:'ADMIN_MODERATION_STALE'},409);}});
 await f.login();await assert.rejects(f.client.setSuspension({userId:'owner',revision:3,suspended:true,reason:'Synthetic reason'}),{status:409});
 await assert.rejects(f.client.setPostHidden({postId:'fixture',revision:4,hidden:true,reason:'Synthetic reason'}),{status:409});assert.deepEqual(calls.map(x=>x.revision),[3,4]);assert.ok(f.client.getSession());
});
test('report and group-message conflicts do not replay decision',async()=>{
 const calls=[];const f=fixture({'/reports/review':i=>{calls.push(JSON.parse(i.body));return json({error:'ADMIN_REPORT_STALE'},409);},'/reports/moderate-message':i=>{calls.push(JSON.parse(i.body));return json({error:'ADMIN_REPORT_STALE'},409);}});
 await f.login();const row={id:'f'.repeat(64),source:'city',status:'reviewing',revision:2};
 await assert.rejects(f.client.reviewReport(row,'resolved','Synthetic reason'),{status:409});
 await assert.rejects(f.client.moderateCityMessage(row,5,true,'Synthetic reason'),{status:409});assert.equal(calls.length,2);assert.equal(calls[0].revision,2);assert.equal(calls[1].messageRevision,5);assert.equal(row.status,'reviewing');
});

test('admin BOX fulfillment search and audited response are revision-bound',async()=>{
 const id='12345678-1234-1234-1234-123456789071',searchCode='CLAIM-'+'A'.repeat(24),input={status:'needs_help',cursor:null,searchCode};
 const old={status:'needs_help',revision:1,actor:'owner',reason:'partner_refused',message:null,updatedAt:at};
 const row={id,userId:'owner',tier:7,title:'Synthetic award',provider:'Fixture partner',validUntil:at,claimedAt:at,fulfillment:old};
 const answer={id,revision:1,action:'resolved',message:'Fixture conditions corrected',confirmed:false};
 const result={id,changed:true,fulfillment:{status:'awaiting',revision:2,actor:'admin',reason:null,message:answer.message,updatedAt:at}};
 const f=fixture({'/rewards/fulfillment/list':i=>{assert.deepEqual(JSON.parse(i.body),input);return json({items:[row],nextCursor:null});},'/rewards/fulfillment/update':i=>{assert.deepEqual(JSON.parse(i.body),answer);return json(result);}});
 await f.login();assert.deepEqual((await f.client.listFulfillment(input)).items,[row]);assert.deepEqual(await f.client.updateFulfillment(answer),result);
 await assert.rejects(f.client.updateFulfillment({...answer,action:'received',confirmed:false}));
});

test('BOX analytics admin scope and period',async()=>{
 const analyticsFixture={days:30,asOf:at,usageConfirmed:1,audience:{recipients:1,trainedAfterClaim:1},groups:['ticket','gear','coupon','certificate'].map(category=>({category,available:category==='ticket'?2:0,issued:category==='ticket'?1:0,received:category==='ticket'?1:0,usageConfirmed:category==='ticket'?1:0,needsHelp:0,awaiting:0,expiredPending:0,unlinkedIssued:0,receiptSeconds:category==='ticket'?3600:0,reasons:{partner_refused:0,cannot_contact:0,terms_mismatch:0,other:0}}))};
 const f=fixture({'/rewards/analytics':i=>{assert.deepEqual(JSON.parse(i.body),{days:30,partnerOwnerId:'owner'});return json(analyticsFixture);}});
 await f.login();assert.equal((await f.client.boxAnalytics(30,'owner')).groups[0].received,1);
 await assert.rejects(f.client.boxAnalytics(30,'bad value'));
});

test('partner quality control validates scope, confirmation, revision and aggregated counts',async()=>{
 const row={partnerOwnerId:'owner',provider:'Synthetic partner',paused:false,revision:0,reason:null,changedAt:null,issued30:1,received30:0,openReports:1,refused:0,mismatch:1,expiredPending:0,available:2,held:0,recheckDue:1};
 const input={partnerOwnerId:'owner',paused:true,revision:0,reason:'Synthetic review',confirmed:true};
 const f=fixture({'/rewards/partner-quality/list':i=>{assert.deepEqual(JSON.parse(i.body),{filter:'attention',cursor:null});return json({items:[row],nextCursor:null});},'/rewards/partner-quality/update':i=>{assert.deepEqual(JSON.parse(i.body),input);return json({partnerOwnerId:'owner',paused:true,revision:1,reason:input.reason,changedAt:at,changed:true});}});
 await f.login();assert.equal((await f.client.listPartnerQuality('attention',null)).items[0].mismatch,1);
 await assert.rejects(f.client.setPartnerControl({...input,confirmed:false}));
 assert.equal((await f.client.setPartnerControl(input)).paused,true);
 const bad=fixture({'/rewards/partner-quality/list':()=>json({items:[{...row,received30:2}],nextCursor:null})});await bad.login();await assert.rejects(bad.client.listPartnerQuality('attention',null));
});

 test('integrity queue requires an admin session and checks review identity',async()=>{
 const signalId='11111111-2222-4333-8444-555555555555',row={id:signalId,userId:'fixture-owner',trainingId:'tr_fixture',kind:'repeated_pair',evidenceCount:5,occurredAt:'2026-12-31T12:00:00.000Z',reviewedAt:null,outcome:null};
 const f=fixture({'/rewards/integrity/list':i=>{assert.equal(i.headers.Authorization,'Bearer '+token);return json({items:[row],nextCursor:null});},'/rewards/integrity/review':i=>{assert.deepEqual(JSON.parse(i.body),{id:signalId,outcome:'cleared',confirmed:true});return json({...row,outcome:'cleared',reviewedAt:at,changed:true});}});
 await assert.rejects(f.client.listTrainingIntegrity('pending',null),{status:401});
 await f.login();assert.deepEqual((await f.client.listTrainingIntegrity('pending',null)).items,[row]);
 assert.equal((await f.client.reviewTrainingIntegrity({id:signalId,outcome:'cleared',confirmed:true})).changed,true);
 const g=fixture({'/rewards/integrity/list':()=>json({items:[{...row,evidenceCount:1}],nextCursor:null})});await g.login();await assert.rejects(g.client.listTrainingIntegrity('pending',null));
 });

 test('mock location is a separate review-only integrity signal',async()=>{
 const row={id:'11111111-2222-4333-8444-555555555555',userId:'fixture-owner',trainingId:'tr_fixture',kind:'mock_location',evidenceCount:1,occurredAt:'2026-12-31T12:00:00.000Z',reviewedAt:null,outcome:null};
 const f=fixture({'/rewards/integrity/list':()=>json({items:[row],nextCursor:null})});await f.login();
 assert.deepEqual((await f.client.listTrainingIntegrity('pending',null)).items,[row]);
 });

test('finance separates test money from real revenue, refuses invalid or unconfirmed cost records',async()=>{
 const id='12345678-1234-1234-1234-123456789012';
 const dashboard={days:30,asOf:at,since:new Date(Date.parse(at)-30*86400000).toISOString(),realRevenueKopecks:null,payments:{intents:1,pending:0,cancelled:0,fulfilled:1,manualReview:0,reviewCases:1,capturedCount:1,refundUnknown:0,testCapturedKopecks:79000,observedRefundKopecks:200},box:{externalIssued:2,premiumIssued:0,boxPremiumDays:0,knownCostCount:1,unknownCostCount:1,knownCostKopecks:0,openReports:1,outstanding:2,partnerOutstanding:1,anonymizedIssued:0},gifts:{medalDaysIssued:0,medalDaysRedeemed:0,partnerDaysIssued:0,partnerDaysRedeemed:0,boxDaysRedeemed:0}};
 const f=fixture({'/finance/dashboard':()=>json(dashboard),'/finance/costs/record':i=>{const b=JSON.parse(i.body);assert.equal(b.confirmed,true);return json({id:b.id,revision:b.revision+1,funding:b.funding,costKopecks:b.costKopecks,reason:b.reason,recordedAt:at,changed:true});}});
 await assert.rejects(f.client.financeDashboard(30),{status:401});await f.login();
 const r=await f.client.financeDashboard(30);assert.equal(r.realRevenueKopecks,null);assert.equal(r.box.unknownCostCount,1);assert.equal(r.box.knownCostKopecks,0);
 const input={id,revision:0,funding:'partner',costKopecks:0,reason:'Confirmed fixture funding',confirmed:true};
 await assert.rejects(f.client.recordFinanceCost({...input,confirmed:false}));await assert.rejects(f.client.recordFinanceCost({...input,costKopecks:500}));
 assert.equal((await f.client.recordFinanceCost(input)).costKopecks,0);
 dashboard.realRevenueKopecks=79000;await assert.rejects(f.client.financeDashboard(30));
});

test('BOX review requires the same confirmed commercial terms and revision-bound response',async()=>{
 const id='12345678-1234-1234-1234-123456789abc',review={benefitSummary:'50 percent off for existing clients',evidenceReference:'Fixture approval 123',discountKind:'percent',discountValue:50},input={id,category:'coupon',revision:1,review,confirmed:true};
 const answer={id,review:{...review,revision:2,reviewedAt:at,reviewUntil:new Date(Date.parse(at)+14*86400000).toISOString()},changed:true};
 const f=fixture({'/rewards/stock/review':i=>{assert.deepEqual(JSON.parse(i.body),{id,revision:1,review,confirmedAvailable:true,confirmedExistingCustomers:true,confirmedTerms:true});return json(answer);}});
 await f.login();assert.equal((await f.client.reviewStock(input)).review.revision,2);
 await assert.rejects(f.client.reviewStock({...input,review:{...review,discountValue:101}}));
 const bad=fixture({'/rewards/stock/review':()=>json({...answer,review:{...answer.review,discountValue:49}})});await bad.login();await assert.rejects(bad.client.reviewStock(input));
});
