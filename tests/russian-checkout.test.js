import test from 'node:test';
import assert from 'node:assert/strict';
import {checkoutRequest,checkoutHandoff,allowedCheckoutUrl} from '../shared/checkout-handoff.js';
import {createRussianCheckout,createRussianCheckoutAdmin} from '../server/russian-checkout.js';
import {allowedMethod,anonymousUserRoute} from '../server/russian-user-http-contract.js';

const now=Date.now(),requestId='12345678-1234-1234-1234-123456789012',uid='fixture-user',url='https://sportbuddy78.pro/pay/'+'a'.repeat(64),expiresAt=new Date(now+60000).toISOString();
const input={product:'premium',plan:'monthly',amountRub:790,pricingRevision:1,requestId};
const businessInput={product:'business',plan:'monthly',subjectType:'venue',subjectId:'v1',amountRub:500,pricingRevision:1,requestId};
const quote=(p)=>({requestId:p.requestId,currency:'RUB',amountRub:p.amountRub,url,expiresAt});
const row={revision:1,title:'SB78_CHECKOUT_V1',body:JSON.stringify({premium:true,business:true}),tag:null,photo_id:null};
const pool={query:async()=>({rows:[row]})};
const premium={state:async()=>({betaFree:false,pricingRevision:1,plans:[{plan:'monthly',rubles:790}]})};
const business={state:async()=>({commercialOpen:true,plans:[{subjectType:'venue',revision:1,monthlyRub:500}],subscriptions:[{subjectType:'venue',subjectId:'v1',ownerUserId:uid,adminPaused:false,allowed:true}]})};
const businessLegal={get:async()=>({profile:{ready:true}})};
const deps={pool,premium,business,businessLegal,now:()=>now};
test('checkout protocol never accepts external schemes, domains, query tokens or price substitution',()=>{
 assert.deepEqual(checkoutRequest(input),input);assert.deepEqual(checkoutRequest(businessInput),businessInput);
 assert.equal(allowedCheckoutUrl(url),true);
 for(const bad of [url+'\n',url+'?x=1',url+'#x',url.replace('https','http'),url.replace('sportbuddy78.pro','sportbuddy78.pro.evil.test'),url.replace('sportbuddy78.pro','evil.test@sportbuddy78.pro'),url.replace('/pay/','/admin/'),url.replace('/pay/','/%70ay/')])
  assert.equal(allowedCheckoutUrl(bad),false,bad);
 for(const patch of [{amountRub:0},{amountRub:1.5},{product:'gift'},{plan:'promotion'},{extra:'secret'}])assert.throws(()=>checkoutRequest({...input,...patch}));
 assert.deepEqual(checkoutHandoff(quote(input),input,now),quote(input));
 for(const patch of [{amountRub:1},{currency:'USD'},{requestId:'other'},{url:'https://evil.test'},{expiresAt:new Date(now-1).toISOString()}])assert.throws(()=>checkoutHandoff({...quote(input),...patch},input,now));
});
test('unconnected provider locks both paths even when admin flags exist, never writes payment',async()=>{
 const service=createRussianCheckout(deps);
 assert.equal((await service.premiumState(uid)).checkoutAvailable,false);
 assert.equal((await service.businessState(uid)).subscriptions[0].checkoutAvailable,false);
 await assert.rejects(service.start(uid,input),{code:'PAYMENT_CHECKOUT_UNAVAILABLE'});
 assert.equal(allowedMethod('/checkout/start','POST'),true);
 assert.equal(allowedMethod('/checkout/start','GET'),false);
 assert.equal(anonymousUserRoute('/checkout/start'),false);
 const admin=createRussianCheckoutAdmin({pool,requireAdmin:async()=>({authorized:true,email:'fixture@test.invalid'})});
 assert.equal((await admin.get('token')).providerReady,false);
});
test('a provider-neutral adapter is called only with validated current prices, active ownership and gates',async()=>{
 const calls=[],provider={ready:async()=>true,start:async(owner,p)=>{calls.push([owner,p]);return quote(p);}};
 const service=createRussianCheckout({...deps,provider});
 assert.equal((await service.premiumState(uid)).checkoutAvailable,true);
 assert.equal((await service.businessState(uid)).subscriptions[0].checkoutAvailable,true);
 assert.deepEqual(await service.start(uid,input),quote(input));
 assert.deepEqual(await service.start(uid,businessInput),quote(businessInput));
 await assert.rejects(service.start(uid,{...input,amountRub:1}),{code:'PAYMENT_PRICE_CHANGED'});
 await assert.rejects(service.start(uid,{...businessInput,subjectId:'v2'}),{code:'SOCIAL_ACCESS_DENIED'});
 const beta=createRussianCheckout({...deps,provider,premium:{state:async()=>({betaFree:true})}});
 await assert.rejects(beta.start(uid,input),{code:'PAYMENT_CHECKOUT_UNAVAILABLE'});
 const missing=createRussianCheckout({...deps,provider,businessLegal:{get:async()=>({profile:{ready:false}})}});
 await assert.rejects(missing.start(uid,businessInput),{code:'PAYMENT_LEGAL_PROFILE_REQUIRED'});
 assert.equal(calls.length,2);
});
test('admin writes are optimistic, audited, and cannot switch on an unready provider',async()=>{
 let current=null,ready=false,writes=0,audit=0;
 const db={async query(sql,params){
  if(sql.startsWith('SELECT revision'))return {rows:current?[current]:[]};
  if(sql.startsWith('INSERT INTO sb78.presentation')){writes++;current={revision:params[1],title:params[2],body:params[3],tag:null,photo_id:null};}
  if(sql.startsWith('INSERT INTO sb78.admin_audit'))audit++;
  return {rows:[]};
 },release(){}};
 const p={query:db.query,connect:async()=>db};
 const admin=createRussianCheckoutAdmin({pool:p,requireAdmin:async token=>({authorized:token==='ok',email:'fixture@test.invalid'}),provider:{ready:async()=>ready}});
 const change={revision:0,premium:true,business:false,confirmed:true};
 await assert.rejects(admin.save('wrong',change),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(admin.save('ok',change),{code:'ADMIN_CHECKOUT_PROVIDER_NOT_READY'});
 assert.equal(writes,0);ready=true;
 assert.deepEqual(await admin.save('ok',change),{revision:1,premium:true,business:false,providerReady:true});
 await assert.rejects(admin.save('ok',change),{code:'ADMIN_CHECKOUT_STALE'});
 ready=false;
 assert.deepEqual(await admin.save('ok',{revision:1,premium:false,business:false,confirmed:true}),{revision:2,premium:false,business:false,providerReady:false});
 assert.equal(writes,2);assert.equal(audit,2);
});
