import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const out=await build({entryPoints:['src/services/russianEconomy.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {createRussianEconomyClient}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
const launch='2026-12-31T21:00:00.000Z',until='2027-02-01T21:00:00.000Z',code='SB-0123456789ABCDEF',user={id:'a',subscriptionPlan:'free',totalWorkouts:999};
const premium={active:true,betaFree:false,subscriptionPlan:'premium',premiumUntil:until,effectiveUntil:until,betaEndsAt:launch,checkoutAvailable:false,pricingRevision:1,plans:[{plan:'monthly',days:30,rubles:790,amount:'790.00',currency:'RUB'},{plan:'yearly',days:365,rubles:5900,amount:'5900.00',currency:'RUB'}]};
const box={claimedBoxTiers:[],rewardItems:[],totalWorkouts:7,boxEnabled:true,premium:true,boxPaidUntil:until,launchAt:launch};
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
function fixture(overrides={}){
 let current={uid:'a',sessionId:'one',accessToken:'token'};const calls=[];
 const handlers={'/premium/state':()=>json(premium),'/rewards/state':()=>json(box),'/rewards/promos':()=>json({promos:[{code,days:5,source:'streak',title:'Medal',createdAt:launch,usedAt:null}]}),'/rewards/redeem':()=>json({code,days:5,title:'Medal',premiumUntil:until}),...overrides};
 const client=createRussianEconomyClient({uid:'a',sessionId:'one',session:async()=>current,request:async(path,init)=>{calls.push([path,init.method]);assert.equal(init.headers.Authorization,'Bearer token');return handlers[path](init);}});
 return {client,calls,change:v=>{current=v;}};
}
test('server state and owner codes are authoritative, with checkout disabled',async()=>{
 const f=fixture(),s=await f.client.snapshot();assert.equal(s.box.totalWorkouts,7);assert.equal(s.premium.monthlyRub,790);assert.equal(s.premium.checkoutAvailable,false);
 assert.equal((await f.client.loadCodes())[0].ownerId,'a');assert.ok(f.calls.every(c=>c[1]==='GET'));
 const result=await f.client.redeem(user,code);assert.equal(result.ok,true);assert.equal(result.user.premiumUntil,until);assert.deepEqual(f.calls.at(-1),['/rewards/redeem','POST']);
});
test('beta prevents promo mutation and server progress prevents local forged BOX',async()=>{
 const f=fixture({'/premium/state':()=>json({...premium,betaFree:true})});
 assert.equal((await f.client.redeem(user,code)).ok,false);
 assert.ok((await f.client.openReward(user,2)).error);assert.ok(f.calls.every(c=>c[1]==='GET'));
});
test('BOX out of stock never updates inventory and confirmed certificate is supported',async()=>{
 const f=fixture({'/rewards/box':()=>json({error:'SOCIAL_BOX_OUT_OF_STOCK'},409)});
 const result=await f.client.openReward(user,0);assert.equal(result.updatedUser,user);assert.match(result.error,/Право на BOX сохраняется/);
 const item={id:'certificate',category:'certificate',title:'Prize',description:'Details',location:'SPB',code:'CLAIM-TEST',dateEarned:launch,provider:'Fixture partner',redemptionInstructions:'Contact fixture office',validUntil:until,benefit:{summary:'One guaranteed reserved certificate',discountKind:null,discountValue:null}};
 const g=fixture({'/rewards/box':()=>json({claimedBoxTiers:[7],rewardItems:[item],reward:item,promo:null,alreadyClaimed:false})});
 const won=await g.client.openReward(user,0);assert.equal(won.wonItem.category,'certificate');assert.equal(won.wonItem.provider,'Fixture partner');assert.equal(won.wonItem.redemptionInstructions,'Contact fixture office');assert.equal(won.wonItem.validUntil,until);assert.deepEqual(won.updatedUser.claimedBoxTiers,[7]);
});
test('wrong login and stale response never deliver an entitlement',async()=>{
 let finish;const pending=new Promise(r=>{finish=r;});const f=fixture({'/rewards/redeem':()=>pending});
 const run=f.client.redeem(user,code);await new Promise(r=>setImmediate(r));f.change({uid:'a',sessionId:'two',accessToken:'new'});finish(json({code,days:5,title:'Medal',premiumUntil:until}));assert.equal((await run).ok,false);
 assert.equal((await f.client.redeem({...user,id:'b'},code)).ok,false);
});
test('malformed or inconsistent server state fails closed',async()=>{
 await assert.rejects(fixture({'/premium/state':()=>json({...premium,checkoutAvailable:'true'})}).client.snapshot());
 await assert.rejects(fixture({'/rewards/state':()=>json({...box,premium:false})}).client.snapshot());
 assert.deepEqual((await fixture({'/rewards/state':()=>json({...box,availableBoxTiers:[]})}).client.snapshot()).box.availableBoxTiers,[]);
 await assert.rejects(fixture({'/rewards/state':()=>json({...box,availableBoxTiers:[7,7]})}).client.snapshot());
});

test('BOX fulfillment accepts server-confirmed owner status only',async()=>{
 const id='12345678-1234-1234-1234-123456789071',before={id,revision:0,action:'reported',reason:'terms_mismatch'};
 const status={status:'needs_help',revision:1,actor:'owner',reason:'terms_mismatch',message:null,updatedAt:launch};
 const f=fixture({'/rewards/fulfillment':init=>{assert.deepEqual(JSON.parse(init.body),before);return json({id,fulfillment:status,changed:true});}});
 assert.deepEqual((await f.client.updateFulfillment(before)).fulfillment,status);
 await assert.rejects(fixture({'/rewards/fulfillment':()=>json({id,fulfillment:{...status,actor:'admin'},changed:true})}).client.updateFulfillment(before));
});

test('BOX usage is separate from receipt and only accepts a matching owner feedback response',async()=>{
 const id='12345678-1234-1234-1234-123456789abc',input={id,fulfillmentRevision:3,revision:0,confirmed:true};
 const answer={id,fulfillmentRevision:3,usage:{confirmed:true,revision:1,updatedAt:launch},changed:true};
 const f=fixture({'/rewards/usage':i=>{assert.deepEqual(JSON.parse(i.body),input);return json(answer);}});
 assert.deepEqual(await f.client.updateUsage(input),{id,usage:answer.usage,changed:true});
 await assert.rejects(fixture({'/rewards/usage':()=>json({...answer,fulfillmentRevision:2})}).client.updateUsage(input));
 await assert.rejects(fixture({'/rewards/usage':()=>json({...answer,usage:{...answer.usage,confirmed:false}})}).client.updateUsage(input));
});

test('BOX recipient accepts only valid structured gift benefit',async()=>{
 const item={id:'coupon',category:'coupon',title:'Prize',description:'Details',location:'SPB',code:'CLAIM-TEST',dateEarned:launch,benefit:{summary:'Confirmed 50 percent discount',discountKind:'percent',discountValue:50}};
 const snapshot={...box,claimedBoxTiers:[7],rewardItems:[item]};
 const f=fixture({'/rewards/state':()=>json(snapshot)});
 assert.equal((await f.client.box()).rewardItems[0].benefit.discountValue,50);
 await assert.rejects(fixture({'/rewards/state':()=>json({...snapshot,rewardItems:[{...item,benefit:{...item.benefit,discountValue:101}}]})}).client.box());
});

test('gift Premium stays active but cannot open BOX or reuse a legacy count',async()=>{
 for(const boxPaidUntil of [null,undefined]){
  const f=fixture({'/rewards/state':()=>json({...box,boxPaidUntil,totalWorkouts:28})});
  const snapshot=await f.client.snapshot();
  assert.equal(snapshot.premium.active,true);
  assert.equal(snapshot.box.totalWorkouts,0);
  await assert.rejects(f.client.openOwn(0));
  assert.ok(f.calls.every(([,method])=>method==='GET'));
 }
});

test('welcome eligibility is independent of paid and gift days',async()=>{
 const f=fixture({'/rewards/state':()=>json({...box,boxPaidUntil:null,boxWelcomeUntil:until,boxEligibleUntil:until,totalWorkouts:28})});
 const s=await f.client.snapshot();
 assert.equal(s.box.totalWorkouts,28);
 assert.equal(s.box.boxWelcomeUntil,until);
 assert.equal(s.box.boxEligibleUntil,until);
});

test('BOX uses server time and rejects an already expired server grant',async()=>{
 const asOf='2034-01-01T00:00:00.000Z',end='2034-01-01T00:00:01.000Z';
 const getBox=expiry=>fixture({'/rewards/state':()=>json({...box,boxAsOf:asOf,boxEligibleUntil:expiry})}).client.box();
 const before=Date.now(),state=await getBox(end);
 assert.ok(state.boxClockOffsetMs>=Date.parse(asOf)-Date.now());
 assert.ok(state.boxClockOffsetMs<=Date.parse(asOf)-before);
 await assert.rejects(getBox(asOf));
});

test('BOX goals use period rules without changing permanent claim and stock keys',async()=>{
 const state={...box,boxGoals:[3,6,9],boxTrialDays:12,totalWorkouts:3,availableBoxTiers:[7]};
 const f=fixture({'/rewards/state':()=>json(state),'/rewards/box':()=>json({error:'SOCIAL_BOX_OUT_OF_STOCK'},409)});
 const snapshot=await f.client.snapshot();
 assert.deepEqual(snapshot.box.boxGoals,[3,6,9]);
 await assert.rejects(f.client.openOwn(0));assert.ok(f.calls.some(([path])=>path==='/rewards/box'));
 for(const goals of [[3,3,9],[3,6,13],[0,6,9],[1,2]]){
  const g=fixture({'/rewards/state':()=>json({...state,boxGoals:goals})});
  await assert.rejects(g.client.snapshot());
 }
});

test('checkout is remote controlled, checks rate and only accepts a first-party expiring handoff',async()=>{
 const id='12345678-1234-1234-1234-123456789012',link='https://sportbuddy78.pro/pay/'+'a'.repeat(64),expiresAt=new Date(Date.now()+60000).toISOString();
 const enabled={...premium,checkoutAvailable:true};
 const handler=i=>{assert.deepEqual(JSON.parse(i.body),{product:'premium',plan:'monthly',amountRub:790,pricingRevision:1,requestId:id});return json({requestId:id,currency:'RUB',amountRub:790,url:link,expiresAt});};
 const f=fixture({'/premium/state':()=>json(enabled),'/checkout/start':handler});
 assert.equal((await f.client.premium()).checkoutAvailable,true);
 assert.equal((await f.client.prepareCheckout('monthly',790,1,id)).url,link);
 await assert.rejects(f.client.prepareCheckout('monthly',1,1,id),/Тариф изменился/);
 const off=fixture();await assert.rejects(off.client.prepareCheckout('monthly',790,1,id),/недоступна/);
 assert.ok(off.calls.every(c=>c[1]==='GET'));
 const bad=fixture({'/premium/state':()=>json(enabled),'/checkout/start':()=>json({requestId:id,currency:'RUB',amountRub:790,url:'https://evil.test/pay/'+'a'.repeat(64),expiresAt})});
 await assert.rejects(bad.client.prepareCheckout('monthly',790,1,id));
 await assert.rejects(fixture({'/premium/state':()=>json({...enabled,betaFree:true})}).client.premium());
});
