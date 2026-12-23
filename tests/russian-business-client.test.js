import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const out=await build({entryPoints:['src/services/russianBusiness.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {createRussianBusinessClient}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
const at='2027-01-02T00:00:00.000Z',profile={entityType:'self_employed',legalName:'Synthetic owner',inn:'123456789012',ogrn:'',address:'',email:'fixture@example.test',phone:'',representative:'',basis:'',ready:true,errors:[]};
const legal={profile,revision:1,offerVersion:'fixture',legalVersion:'fixture'};
const counts={views:2,clicks:1,leads:1};
const entry={subjectType:'venue',subjectId:'venue-1',ownerUserId:'a',label:'Synthetic venue',activeUntil:at,paidUntil:at,complimentaryUntil:null,foundingCoachUntil:null,promotedUntil:null,adminPaused:false,allowed:true,isPromoted:false,expiresSoon:true,checkoutAvailable:false,series:Array.from({length:30},(_,i)=>({day:'2026-12-'+String(i+1).padStart(2,'0'),views:i===29?2:0,clicks:i===29?1:0,leads:i===29?1:0})),metrics:{total30:counts,total7:counts,conversion30:50,clickRate30:50},finance:{revenue30Rub:0,testVolume30Rub:1000,testManualReview30:1}};
const contract={id:'payment-id',contractNumber:'SB78-fixture',contractVersion:'fixture',subjectType:'venue',subjectId:'venue-1',subjectLabel:'Synthetic venue',product:'business_subscription',amountRub:1000,currency:'RUB',createdAt:at,serviceStart:at,serviceUntil:'2027-02-02T00:00:00.000Z',test:true};
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
const rtf=()=>new Response('{\\rtf1 fixture}',{headers:{'content-type':'application/rtf'}});
function fixture(overrides={}){
 let current={uid:'a',sessionId:'one',accessToken:'token'};const calls=[];
 const handlers={'/business/dashboard':()=>json({entries:[entry],nextCursor:null,generatedAt:at,metricsMeaning:'deduplicated_interactions_not_confirmed_sales'}),'/business/legal-profile':i=>i.method==='GET'?json(legal):json({...legal,revision:2,ok:true}),'/business/contracts':()=>json({contracts:[contract],nextCursor:null}),'/business/contracts/download':rtf,...overrides};
 const client=createRussianBusinessClient({uid:'a',sessionId:'one',session:async()=>current,request:async(path,init)=>{calls.push([path,init]);assert.equal(init.headers.Authorization,'Bearer token');assert.equal(init.cache,'no-store');return handlers[path](init);}});
 return {client,calls,change:v=>{current=v;}};
}
test('owner CRM separates test turnover and real revenue, does not expose raw fields',async()=>{
 const f=fixture();const page=await f.client.dashboard();assert.equal(page.entries[0].finance.revenue30Rub,0);assert.equal(page.entries[0].finance.testVolume30Rub,1000);
 assert.equal(page.entries[0].metrics.clickRate30,50);
 const other=fixture({'/business/dashboard':()=>json({entries:[{...entry,ownerUserId:'b'}],nextCursor:null,generatedAt:at,metricsMeaning:'deduplicated_interactions_not_confirmed_sales'})});
 await assert.rejects(other.client.dashboard());
});
test('legal writes send only draft fields and optimistic revision',async()=>{
 const f=fixture();const p=await f.client.profile();const next=await f.client.saveProfile(p.profile,p.revision);assert.equal(next.revision,2);
 const body=JSON.parse(f.calls.at(-1)[1].body);assert.equal(body.revision,1);assert.equal('ready' in body.profile,false);assert.equal('errors' in body.profile,false);
 const stale=fixture({'/business/legal-profile':()=>json({error:'SOCIAL_BUSINESS_PROFILE_STALE'},409)});
 await assert.rejects(stale.client.saveProfile(profile,1),{code:'SOCIAL_BUSINESS_PROFILE_STALE'});
});
test('test contract download keeps marker, rejects HTML and stale sessions',async()=>{
 const f=fixture();const page=await f.client.contracts();const file=await f.client.download(page.contracts[0]);assert.match(file.filename,/TEST/);assert.match(await file.blob.text(),/rtf1/);
 const malformed=fixture({'/business/contracts/download':()=>new Response('<html/>',{headers:{'content-type':'application/rtf'}})});
 await assert.rejects(malformed.client.download(contract));
 let finish;const pending=new Promise(r=>{finish=r;});const s=fixture({'/business/contracts/download':()=>pending});const run=s.client.download(contract);await new Promise(r=>setImmediate(r));s.change({uid:'a',sessionId:'two',accessToken:'new'});finish(rtf());await assert.rejects(run,/Аккаунт изменился/);
});

test('owner CRM rejects inconsistent totals and nonconsecutive daily observations',async()=>{
 const response=entry=>json({entries:[entry],nextCursor:null,generatedAt:at,metricsMeaning:'deduplicated_interactions_not_confirmed_sales'});
 const f=fixture({'/business/dashboard':()=>response({...entry,metrics:{...entry.metrics,total7:{views:999,clicks:1,leads:1}}})});
 await assert.rejects(f.client.dashboard());
 const g=fixture({'/business/dashboard':()=>response({...entry,series:entry.series.map((r,i)=>i===0?{...r,day:'2026-11-30'}:r)})});
 await assert.rejects(g.client.dashboard());
});

test('legal editor never rebases dirty draft on a newer server revision',async()=>{
 const bundle=await build({entryPoints:['src/services/partnerLegalEditor.ts'],bundle:true,format:'esm',platform:'node',write:false});
 const {openLegalEditor,receiveLegalSnapshot,legalEditorDirty}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
 const edited={...openLegalEditor(legal),draft:{...openLegalEditor(legal).draft,legalName:'Local edit'}};
 const remote={...legal,revision:2,profile:{...profile,legalName:'Remote edit'}};
 const result=receiveLegalSnapshot(edited,remote);
 assert.equal(result.base.revision,1);assert.equal(result.latest.revision,2);assert.equal(result.draft.legalName,'Local edit');assert.equal(result.blocked,true);assert.equal(legalEditorDirty(result),true);
 assert.equal(receiveLegalSnapshot(openLegalEditor(legal),remote).base.revision,2);
});
test('partner card video publication is explicitly gated and selection is validated',async()=>{
 const video='12345678-1234-1234-1234-123456789012';
 const row={subjectType:'venue',subjectId:'venue-1',revision:1,card:{name:'Fixture',partnerVideoIds:[]},published:false,editable:true};
 const f=fixture({'/business/cards':()=>json({items:[row],pilotFrom:'2027-01-01T00:00:00+03:00',pilotUntil:'2027-04-01T00:00:00+03:00',pilotActive:true,videoDraftsEnabled:true,videoPublicationEnabled:true}),'/business/cards/save':i=>{const x=JSON.parse(i.body);return json({...row,revision:2,published:x.published,card:{...row.card,...x.changes}});}});
 assert.equal((await f.client.cards()).videoPublicationEnabled,true);
 await assert.rejects(f.client.saveCard(row,{partnerVideoIds:[video,video]},true));
 const saved=await f.client.saveCard(row,{partnerVideoIds:[video]},true);assert.deepEqual(saved.card.partnerVideoIds,[video]);
});

test('partner photo library validates scoped entries, limits and duplicate IDs',async()=>{
 const id='a'.repeat(64),row={subjectType:'venue',subjectId:'venue-1',revision:1,card:{name:'Fixture'},published:false,editable:true};
 const photo={id,path:'/catalog-photos/asset-'+id+'.webp',width:1600,height:800,bytes:1024,createdAt:at,detachedAt:null,attached:false};
 const route='/business/photos/list/venue/venue-1';
 const f=fixture({[route]:()=>json({limit:24,items:[photo]})});
 assert.deepEqual((await f.client.listCardPhotos(row)).items,[photo]);
 await assert.rejects(f.client.listCardPhotos({...row,editable:false}));
 for(const items of [[photo,photo],[{...photo,path:'/wrong.webp'}],[{...photo,bytes:524289}]]){
  await assert.rejects(fixture({[route]:()=>json({limit:24,items})}).client.listCardPhotos(row));
 }
});

test('partner video library validates registered quota separately from playable entries',async()=>{
 const id='12345678-1234-1234-1234-123456789012',row={subjectType:'venue',subjectId:'venue-1',revision:1,card:{name:'Fixture'},published:false,editable:true};
 const video={id,mediaType:'video',mimeType:'video/mp4',purpose:'partner-video',bytes:1024,createdAt:at,detachedAt:null};
 const route='/business/videos/list/venue/venue-1',body={limit:3,used:3,usedBytes:3072,items:[video]};
 const f=fixture({[route]:()=>json(body)});assert.deepEqual(await f.client.listCardVideos(row),body);
 await assert.rejects(f.client.listCardVideos({...row,editable:false}));
 for(const patch of [{used:0},{usedBytes:1},{limit:4},{items:[video,video]}])await assert.rejects(fixture({[route]:()=>json({...body,...patch})}).client.listCardVideos(row));
});

test('BOX analytics uses the authenticated session and refuses inconsistent aggregate data',async()=>{
 const analyticsFixture={days:30,asOf:at,usageConfirmed:null,audience:null,groups:['ticket','gear','coupon','certificate'].map(category=>({category,available:category==='ticket'?2:0,issued:category==='ticket'?1:0,received:category==='ticket'?1:0,usageConfirmed:null,needsHelp:0,awaiting:0,expiredPending:0,unlinkedIssued:0,receiptSeconds:category==='ticket'?3600:0,reasons:{partner_refused:0,cannot_contact:0,terms_mismatch:0,other:0}}))};
 const f=fixture({'/rewards/partner-analytics':i=>{assert.deepEqual(JSON.parse(i.body),{days:30});return json(analyticsFixture);}});
 assert.equal((await f.client.boxAnalytics(30)).groups[0].received,1);
 const bad=fixture({'/rewards/partner-analytics':()=>json({...analyticsFixture,groups:analyticsFixture.groups.map((g,i)=>i===0?{...g,unlinkedIssued:1}:g)})});
 await assert.rejects(bad.client.boxAnalytics(30));
});

test('business checkout uses server rates, own nonpaused placement and ready legal details',async()=>{
 const id='12345678-1234-1234-1234-123456789012',link='https://sportbuddy78.pro/pay/'+'b'.repeat(64);
 const state={enabled:true,commercialOpen:true,commercialLaunchAt:at,checkoutAvailable:true,plans:['venue','trainer','massage'].map(subjectType=>({subjectType,label:subjectType,monthlyRub:500,yearlyRub:5000,promotionRub:100,promotionDays:7,revision:1})),subscriptions:[{...entry,checkoutAvailable:true}]};
 const result={requestId:id,currency:'RUB',amountRub:500,url:link,expiresAt:new Date(Date.now()+60000).toISOString()};
 const f=fixture({'/business/state':()=>json(state),'/checkout/start':i=>{assert.deepEqual(JSON.parse(i.body),{product:'business',plan:'monthly',subjectType:'venue',subjectId:'venue-1',amountRub:500,pricingRevision:1,requestId:id});return json(result);}});
 assert.equal((await f.client.configuration()).subscriptions[0].checkoutAvailable,true);
 assert.equal((await f.client.prepareCheckout('venue','venue-1','monthly',500,1,id)).url,link);
 await assert.rejects(f.client.prepareCheckout('venue','wrong','monthly',500,1,id));
 const other=fixture({'/business/state':()=>json({...state,subscriptions:[{...entry,ownerUserId:'b',checkoutAvailable:true}]})});
 await assert.rejects(other.client.configuration());
 const paused=fixture({'/business/state':()=>json({...state,subscriptions:[{...entry,adminPaused:true,checkoutAvailable:false}]})});
 await assert.rejects(paused.client.prepareCheckout('venue','venue-1','monthly',500,1,id));
 const missing=fixture({'/business/state':()=>json(state),'/business/legal-profile':()=>json({...legal,profile:{...profile,ready:false}})});
 await assert.rejects(missing.client.prepareCheckout('venue','venue-1','monthly',500,1,id),/реквизиты/);
});
