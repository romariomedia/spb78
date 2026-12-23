import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {
  COMMERCIAL_LAUNCH_AT,DEFAULT_BILLING_CONFIG,addCalendarMonths,billingIsOpen,
  businessListingStates,businessPaymentMatches,businessPromotionPaymentMatches,publicBusinessSubscription,sanitizeBillingConfig
} from '../server/business-billing.js';
import {
  BUSINESS_OFFER_VERSION,buildBusinessContractSnapshot,businessLegalProfileReady,renderBusinessContractRtf
} from '../server/business-legal.js';

test('business billing stays closed throughout the free pilot even when admin switch is on',()=>{
  const config=sanitizeBillingConfig({enabled:true,plans:DEFAULT_BILLING_CONFIG.plans});
  assert.equal(config.commercialLaunchAt,COMMERCIAL_LAUNCH_AT);
  assert.equal(billingIsOpen(config,Date.parse('2026-12-31T20:59:59Z')),false);
  assert.equal(billingIsOpen(config,Date.parse('2026-12-31T21:00:00Z')),false);
  assert.equal(billingIsOpen(config,Date.parse('2027-03-30T20:59:59Z')),false);
  assert.equal(billingIsOpen(config,Date.parse('2027-03-30T21:00:00Z')),true);
});

test('business billing config keeps editable ruble prices within safe limits',()=>{
  const config=sanitizeBillingConfig({enabled:true,plans:{
    trainer:{monthlyRub:700,yearlyRub:7000},
    venue:{monthlyRub:1300,yearlyRub:13000},
    massage:{monthlyRub:1700,yearlyRub:17000}
  },promotions:{
    trainer:{priceRub:349},venue:{priceRub:649},massage:{priceRub:849}
  }});
  assert.equal(config.plans.trainer.monthlyRub,700);
  assert.equal(config.plans.venue.monthlyRub,1300);
  assert.equal(config.plans.massage.yearlyRub,17000);
  assert.equal(config.promotions.trainer.priceRub,349);
  assert.equal(config.promotions.venue.days,7);
});

test('calendar subscription renewal preserves end-of-month semantics',()=>{
  assert.equal(addCalendarMonths(new Date('2027-01-31T12:00:00Z'),1).toISOString(),'2027-02-28T12:00:00.000Z');
  assert.equal(addCalendarMonths(new Date('2028-01-31T12:00:00Z'),1).toISOString(),'2028-02-29T12:00:00.000Z');
});


test('admin pause keeps entitlement dates but hides promotion and marks subscription paused',()=>{
  const view=publicBusinessSubscription({
    subjectType:'venue',subjectId:'venue-1',subjectLabel:'Venue',ownerUserId:'owner',
    activeUntil:'2027-04-01T12:00:00.000Z',promotedUntil:'2027-03-01T12:00:00.000Z',
    adminPaused:true,adminPausedAt:'2027-02-01T12:00:00.000Z',adminPausedReason:'moderation'
  },'',Date.parse('2027-02-10T12:00:00.000Z'));
  assert.equal(view.status,'paused');
  assert.equal(view.activeUntil,'2027-04-01T12:00:00.000Z');
  assert.equal(view.isPromoted,false);
  assert.equal(view.adminPausedReason,'moderation');
});

test('admin pause hides a business listing during the free beta period',async()=>{
  const docs=[
    {data:()=>({subjectType:'venue',subjectId:'paused',adminPaused:true,promotedUntil:'2026-12-01T00:00:00Z'})},
    {data:()=>({subjectType:'venue',subjectId:'visible',adminPaused:false})}
  ];
  const db={collection(name){
    assert.equal(name,'businessSubscriptions');
    return {where(){return this;},limit(){return this;},get:async()=>({docs})};
  }};
  const config=sanitizeBillingConfig({enabled:false,plans:DEFAULT_BILLING_CONFIG.plans,promotions:DEFAULT_BILLING_CONFIG.promotions});
  const states=await businessListingStates(db,'venue',['paused','visible'],config,Date.parse('2026-10-26T12:00:00Z'));
  assert.equal(states.get('paused').allowed,false);
  assert.equal(states.get('paused').isPromoted,false);
  assert.equal(states.get('visible').allowed,true);
});

test('business payment verification binds owner, subject, interval and amount',()=>{
  const expected={product:'business_subscription',ownerUserId:'u',subjectType:'trainer',subjectId:'u',interval:'monthly',months:1,amount:'500.00',currency:'RUB'};
  const remote={id:'p',status:'succeeded',paid:true,amount:{value:'500.00',currency:'RUB'},metadata:{product:'sportbuddy78_business_subscription',userId:'u',subjectType:'trainer',subjectId:'u',interval:'monthly',months:'1'}};
  assert.equal(businessPaymentMatches(remote,expected,'p'),true);
  assert.equal(businessPaymentMatches({...remote,amount:{value:'1.00',currency:'RUB'}},expected,'p'),false);
  assert.equal(businessPaymentMatches({...remote,metadata:{...remote.metadata,subjectId:'other'}},expected,'p'),false);
  const promotionExpected={product:'business_promotion',ownerUserId:'u',subjectType:'trainer',subjectId:'u',days:7,amount:'299.00',currency:'RUB'};
  const promotionRemote={id:'promo',status:'succeeded',paid:true,amount:{value:'299.00',currency:'RUB'},metadata:{product:'sportbuddy78_business_promotion',userId:'u',subjectType:'trainer',subjectId:'u',days:'7'}};
  assert.equal(businessPromotionPaymentMatches(promotionRemote,promotionExpected,'promo'),true);
  assert.equal(businessPromotionPaymentMatches({...promotionRemote,metadata:{...promotionRemote.metadata,userId:'other'}},promotionExpected,'promo'),false);
});

async function load(file){
  const result=await build({entryPoints:[file],bundle:true,format:'esm',platform:'node',write:false,plugins:[{name:'fake-admin',setup(b){
    b.onResolve({filter:/^firebase-admin\//},a=>({path:a.path,namespace:'fake'}));
    b.onLoad({filter:/.*/,namespace:'fake'},a=>({contents:{
      'firebase-admin/app':'export const getApps=()=>[{}],initializeApp=()=>{},cert=x=>x;',
      'firebase-admin/auth':'export const getAuth=()=>({verifyIdToken:async()=>({uid:"athlete"})});',
      'firebase-admin/firestore':'export const getFirestore=()=>globalThis.__businessDb;'
    }[a.path],loader:'js'}));
  }}]});
  return (await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'))).default;
}
const createPayment=await load('api/create-business-payment.js');
const webhook=await load('api/payment-webhook.js');

function fixture(){
  const data=new Map([
    ['users/athlete',{name:'Coach',isSuspended:false,personalTrainer:{enabled:true,status:'verified',sports:['Бег']}}],
    ['billingConfig/main',{enabled:true,plans:{
      trainer:{label:'Персональный тренер',monthlyRub:500,yearlyRub:5000},
      venue:{label:'Спортивная площадка / студия',monthlyRub:1000,yearlyRub:10000},
      massage:{label:'Массаж / wellness',monthlyRub:1500,yearlyRub:15000}
    }}],
    ['businessLegalProfiles/athlete',{
      entityType:'self_employed',legalName:'Иванов Иван Иванович',inn:'781234567890',ogrn:'',
      address:'Санкт-Петербург',email:'athlete@example.ru',phone:'',representative:'',basis:''
    }]
  ]);
  let providerMode='create';
  let remoteValue={
    id:'business-payment-1',status:'succeeded',paid:true,test:false,
    amount:{value:'500.00',currency:'RUB'},
    metadata:{product:'sportbuddy78_business_subscription',userId:'athlete',subjectType:'trainer',subjectId:'athlete',interval:'monthly',months:'1'}
  };
  const snapshot=path=>({exists:data.has(path),data:()=>structuredClone(data.get(path))});
  const ref=path=>({path,get:async()=>snapshot(path)});
  const query=(name,filters=[])=>({
    where(field,op,value){return query(name,[...filters,[field,op,value]]);},
    limit(){return this;},
    async get(){
      const prefix=name+'/';
      const docs=[...data.entries()].filter(([path,value])=>{
        if(!path.startsWith(prefix)||path.slice(prefix.length).includes('/'))return false;
        return filters.every(([field,op,expected])=>op==='=='&&value?.[field]===expected);
      }).map(([path,value])=>({id:path.slice(prefix.length),data:()=>structuredClone(value)}));
      return {docs};
    }
  });
  let queue=Promise.resolve();
  globalThis.__businessDb={
    collection(name){return {...query(name),doc:id=>ref(name+'/'+id)};},
    runTransaction(callback){
      const run=queue.then(async()=>{
        let wrote=false;const writes=[];
        const tx={
          get:async r=>{if(wrote)throw new Error('Read after write');return snapshot(r.path);},
          create(r,v){wrote=true;writes.push(()=>{if(data.has(r.path))throw new Error('already exists');data.set(r.path,structuredClone(v));});},
          update(r,v){wrote=true;writes.push(()=>{if(!data.has(r.path))throw new Error('missing');data.set(r.path,{...data.get(r.path),...structuredClone(v)});});},
          set(r,v,opts){wrote=true;writes.push(()=>data.set(r.path,opts?.merge?{...(data.get(r.path)||{}),...structuredClone(v)}:structuredClone(v)));}
        };
        const value=await callback(tx);writes.forEach(fn=>fn());return value;
      });
      queue=run.catch(()=>{});return run;
    }
  };
  process.env.YOOKASSA_SHOP_ID='shop';process.env.YOOKASSA_SECRET_KEY='secret';delete process.env.YOOKASSA_ALLOW_TEST_PAYMENTS;
  process.env.YOOKASSA_RECEIPT_MODE='yookassa';process.env.YOOKASSA_VAT_CODE='1';process.env.YOOKASSA_PAYMENT_MODE='full_payment';delete process.env.YOOKASSA_TAX_SYSTEM_CODE;
  process.env.SB_LEGAL_COMPLIANCE_READY='true';process.env.SB_AD_MARKING_READY='true';
  globalThis.fetch=async(url)=>{
    if(providerMode==='create')return {ok:true,json:async()=>({id:'business-payment-1',status:'pending',confirmation:{confirmation_url:'https://yookassa.ru/checkout'}})};
    return {ok:true,json:async()=>structuredClone(remoteValue)};
  };
  async function request(handler,body){
    const res={statusCode:200,status(code){this.statusCode=code;return this},json(value){this.body=value;return this}};
    await handler({method:'POST',headers:{authorization:'Bearer token'},body},res);return res;
  }
  return {data,request,setProviderMode:v=>providerMode=v,setRemote:v=>remoteValue=v};
}

test('trainer can buy a business month after launch and webhook activates exactly one entitlement',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-04-01T12:00:00Z')});
  const f=fixture();
  const created=await f.request(createPayment,{subjectType:'trainer',subjectId:'athlete',interval:'monthly',requestId:'business-request-123456',offerAccepted:true,offerVersion:BUSINESS_OFFER_VERSION});
  assert.equal(created.statusCode,200);
  assert.equal(created.body.amount,'500.00');
  assert.equal(f.data.get('payments/business-payment-1').processed,false);
  assert.equal(f.data.get('businessSubscriptions/trainer:athlete').ownerUserId,'athlete');

  f.setProviderMode('webhook');
  const event={event:'payment.succeeded',object:{id:'business-payment-1'}};
  const first=await f.request(webhook,event);
  assert.equal(first.statusCode,200);
  const sub=f.data.get('businessSubscriptions/trainer:athlete');
  assert.equal(sub.lastPaymentId,'business-payment-1');
  assert.equal(sub.activeUntil,'2027-05-01T12:00:00.000Z');
  assert.equal(f.data.get('payments/business-payment-1').processed,true);
  assert.ok(f.data.has('billingLedger/yookassa:business-payment-1'));
  assert.ok(f.data.has('businessContracts/business-payment-1'));
  assert.equal(f.data.get('businessContracts/business-payment-1').ownerUserId,'athlete');
  assert.match(f.data.get('businessContracts/business-payment-1').contractNumber,/^SB78-/);

  const second=await f.request(webhook,event);
  assert.equal(second.statusCode,200);
  assert.equal(f.data.get('businessSubscriptions/trainer:athlete').activeUntil,'2027-05-01T12:00:00.000Z');
});


test('admin-paused business listing cannot create a YooKassa payment',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-04-01T12:00:00Z')});
  const f=fixture();
  f.data.set('businessSubscriptions/trainer:athlete',{
    subjectType:'trainer',subjectId:'athlete',subjectLabel:'Coach',ownerUserId:'athlete',
    activeUntil:'2027-06-01T12:00:00.000Z',paidUntil:'2027-06-01T12:00:00.000Z',
    adminPaused:true,adminPausedReason:'moderation'
  });
  const created=await f.request(createPayment,{subjectType:'trainer',subjectId:'athlete',interval:'monthly',requestId:'paused-payment-123456',offerAccepted:true,offerVersion:BUSINESS_OFFER_VERSION});
  assert.equal(created.statusCode,409);
  assert.match(created.body.error,/приостановлено/i);
  assert.equal([...f.data.keys()].some(key=>key.startsWith('businessPaymentRequests/')),false);
});

test('paid promotion activates for seven days exactly once',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-04-01T12:00:00Z')});
  const f=fixture();
  f.data.set('businessSubscriptions/trainer:athlete',{
    subjectType:'trainer',subjectId:'athlete',subjectLabel:'Coach',ownerUserId:'athlete',
    activeUntil:'2027-06-01T12:00:00.000Z',paidUntil:'2027-06-01T12:00:00.000Z'
  });
  const created=await f.request(createPayment,{
    subjectType:'trainer',subjectId:'athlete',purpose:'promotion',interval:'',requestId:'promotion-request-123456',offerAccepted:true,offerVersion:BUSINESS_OFFER_VERSION
  });
  assert.equal(created.statusCode,200);
  assert.equal(created.body.amount,'299.00');
  assert.equal(f.data.get('payments/business-payment-1').product,'business_promotion');

  f.setProviderMode('webhook');
  f.setRemote({
    id:'business-payment-1',status:'succeeded',paid:true,test:false,
    amount:{value:'299.00',currency:'RUB'},
    metadata:{product:'sportbuddy78_business_promotion',userId:'athlete',subjectType:'trainer',subjectId:'athlete',days:'7'}
  });
  const event={event:'payment.succeeded',object:{id:'business-payment-1'}};
  assert.equal((await f.request(webhook,event)).statusCode,200);
  assert.equal(f.data.get('businessSubscriptions/trainer:athlete').promotedUntil,'2027-04-08T12:00:00.000Z');
  assert.equal(f.data.get('billingLedger/yookassa:business-payment-1').eventType,'promotion_payment');

  assert.equal((await f.request(webhook,event)).statusCode,200);
  assert.equal(f.data.get('businessSubscriptions/trainer:athlete').promotedUntil,'2027-04-08T12:00:00.000Z');
});


test('business checkout requires explicit current offer acceptance',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-04-01T12:00:00Z')});
  const f=fixture();
  const response=await f.request(createPayment,{
    subjectType:'trainer',subjectId:'athlete',interval:'monthly',requestId:'missing-offer-123456'
  });
  assert.equal(response.statusCode,409);
  assert.equal(response.body.code,'OFFER_ACCEPTANCE_REQUIRED');
  assert.equal([...f.data.keys()].some(key=>key.startsWith('payments/')),false);
});

test('business checkout requires complete legal requisites',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-04-01T12:00:00Z')});
  const f=fixture();
  f.data.delete('businessLegalProfiles/athlete');
  const response=await f.request(createPayment,{
    subjectType:'trainer',subjectId:'athlete',interval:'monthly',requestId:'missing-legal-123456',
    offerAccepted:true,offerVersion:BUSINESS_OFFER_VERSION
  });
  assert.equal(response.statusCode,409);
  assert.equal(response.body.code,'LEGAL_PROFILE_REQUIRED');
});

test('business checkout fails closed when fiscalization is not configured',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-04-01T12:00:00Z')});
  const f=fixture();
  delete process.env.YOOKASSA_RECEIPT_MODE;
  const response=await f.request(createPayment,{
    subjectType:'trainer',subjectId:'athlete',interval:'monthly',requestId:'missing-fiscal-123456',
    offerAccepted:true,offerVersion:BUSINESS_OFFER_VERSION
  });
  assert.equal(response.statusCode,503);
  assert.equal(response.body.code,'FISCALIZATION_NOT_CONFIGURED');
});

test('all paid business placements fail closed until ad marking is enabled',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-04-01T12:00:00Z')});
  const f=fixture();
  f.data.set('businessSubscriptions/trainer:athlete',{
    subjectType:'trainer',subjectId:'athlete',subjectLabel:'Coach',ownerUserId:'athlete',
    activeUntil:'2027-06-01T12:00:00.000Z',paidUntil:'2027-06-01T12:00:00.000Z'
  });
  delete process.env.SB_AD_MARKING_READY;
  const response=await f.request(createPayment,{
    subjectType:'trainer',subjectId:'athlete',interval:'monthly',requestId:'no-ad-marking-123456',
    offerAccepted:true,offerVersion:BUSINESS_OFFER_VERSION
  });
  assert.equal(response.statusCode,503);
  assert.equal(response.body.code,'AD_MARKING_NOT_CONFIGURED');
});

test('legal profile validation and generated contract preserve immutable payment terms',()=>{
  assert.equal(businessLegalProfileReady({
    entityType:'ip',legalName:'ИП Петров Петр Петрович',inn:'781234567890',ogrn:'326784700311111',
    address:'Санкт-Петербург',email:'petrov@example.ru'
  }),true);
  const contract=buildBusinessContractSnapshot({
    payment:{
      id:'pay-legal-1',paymentId:'pay-legal-1',product:'business_subscription',
      ownerUserId:'owner-1',subjectType:'trainer',subjectId:'trainer-1',subjectLabel:'Тренер',
      interval:'monthly',months:1,amount:'500.00',currency:'RUB',
      offerAcceptedAt:'2027-04-01T12:00:00.000Z',
      legalProfileSnapshot:{
        entityType:'self_employed',legalName:'Иванов Иван Иванович',inn:'781234567890',ogrn:'',
        address:'Санкт-Петербург',email:'ivanov@example.ru'
      }
    },
    serviceStart:'2027-04-01T12:00:00.000Z',
    serviceUntil:'2027-05-01T12:00:00.000Z',
    createdAt:new Date('2027-04-01T12:00:00.000Z')
  });
  assert.equal(contract.amountRub,500);
  assert.equal(contract.contractVersion,BUSINESS_OFFER_VERSION);
  assert.equal(contract.provider.inn,'272199019189');
  assert.equal(contract.customer.email,'ivanov@example.ru');
  const rtf=renderBusinessContractRtf(contract);
  assert.match(rtf,/SB78-/);
  assert.match(rtf,/40802810300010024999/);
});


test('all paid business services fail closed until legal compliance gate is enabled',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-04-01T12:00:00Z')});
  const f=fixture();
  delete process.env.SB_LEGAL_COMPLIANCE_READY;
  const response=await f.request(createPayment,{
    subjectType:'trainer',subjectId:'athlete',interval:'monthly',requestId:'legal-gate-123456',
    offerAccepted:true,offerVersion:BUSINESS_OFFER_VERSION
  });
  assert.equal(response.statusCode,503);
  assert.equal(response.body.code,'LEGAL_COMPLIANCE_NOT_READY');
});


test('late business payment after owner change is quarantined and never rewrites the new owner',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-04-01T12:00:00Z')});
  const f=fixture();
  f.data.set('businessSubscriptions/venue:venue-1',{
    subjectType:'venue',subjectId:'venue-1',subjectLabel:'Venue',
    ownerUserId:'new-owner',activeUntil:'2027-06-01T12:00:00.000Z',paidUntil:'2027-06-01T12:00:00.000Z'
  });
  f.data.set('payments/business-payment-1',{
    product:'business_subscription',ownerUserId:'old-owner',
    subjectType:'venue',subjectId:'venue-1',subjectLabel:'Venue',
    interval:'monthly',months:1,amount:'1000.00',currency:'RUB',
    processed:false,createdAt:'2027-03-31T12:00:00.000Z'
  });
  f.setProviderMode('webhook');
  f.setRemote({
    id:'business-payment-1',status:'succeeded',paid:true,test:false,
    amount:{value:'1000.00',currency:'RUB'},
    metadata:{
      product:'sportbuddy78_business_subscription',userId:'old-owner',
      subjectType:'venue',subjectId:'venue-1',interval:'monthly',months:'1'
    }
  });
  const response=await f.request(webhook,{event:'payment.succeeded',object:{id:'business-payment-1'}});
  assert.equal(response.statusCode,200);
  const subscription=f.data.get('businessSubscriptions/venue:venue-1');
  assert.equal(subscription.ownerUserId,'new-owner');
  assert.equal(subscription.activeUntil,'2027-06-01T12:00:00.000Z');
  const payment=f.data.get('payments/business-payment-1');
  assert.equal(payment.processed,true);
  assert.equal(payment.fulfillmentStatus,'owner_changed_manual_review');
  assert.equal(payment.fulfillmentExpectedOwnerUserId,'old-owner');
  assert.equal(payment.fulfillmentCurrentOwnerUserId,'new-owner');
  assert.ok(f.data.has('billingLedger/yookassa-owner-conflict:business-payment-1'));
  assert.equal(f.data.has('billingLedger/yookassa:business-payment-1'),false);
  assert.equal(f.data.has('businessContracts/business-payment-1'),false);

  const duplicate=await f.request(webhook,{event:'payment.succeeded',object:{id:'business-payment-1'}});
  assert.equal(duplicate.statusCode,200);
  assert.equal(f.data.get('businessSubscriptions/venue:venue-1').ownerUserId,'new-owner');
});
