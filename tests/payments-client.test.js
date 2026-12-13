import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
globalThis.__paymentAuth={currentUser:{uid:'client',getIdToken:async()=> 'token'}};
globalThis.window={setTimeout,clearTimeout};
const result=await build({entryPoints:['src/services/payments.ts'],bundle:true,format:'esm',platform:'node',write:false,define:{'import.meta.env.VITE_API_BASE_URL':'""'},plugins:[{name:'auth',setup(b){
  b.onResolve({filter:/\.\/firebaseAuth$/},()=>({path:'auth',namespace:'fake'}));
  b.onLoad({filter:/.*/,namespace:'fake'},()=>({contents:'export const auth=globalThis.__paymentAuth;',loader:'js'}));
}}]});
const {createPremiumPayment,loadPremiumPricing}=await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text+'\n//# sourceURL=payments-client-fixture.js').toString('base64')}`);
test('client reuses request after network failure even when storage is disabled',async()=>{
  globalThis.sessionStorage={getItem(){throw new Error('disabled');},setItem(){throw new Error('disabled');},removeItem(){throw new Error('disabled');}};
  const requests=[];let fail=true;
  globalThis.fetch=async(_url,options)=>{requests.push(JSON.parse(options.body));if(fail)throw new Error('network');return Response.json({confirmationUrl:'https://yookassa.ru/checkout',paymentId:'p1',amount:'790.00'});};
  await assert.rejects(createPremiumPayment('monthly',790),/network/);fail=false;
  await createPremiumPayment('monthly',790);assert.equal(requests[0].requestId,requests[1].requestId);
  await createPremiumPayment('monthly',790);assert.notEqual(requests[1].requestId,requests[2].requestId);
});


test('client sends the confirmed amount and rejects a different provider quote',async()=>{
 const requests=[];
 globalThis.fetch=async(_url,options)=>{requests.push(JSON.parse(options.body));return Response.json({confirmationUrl:'https://yookassa.ru/checkout',paymentId:'p1',amount:'850.00'});};
 await assert.rejects(createPremiumPayment('monthly',790),e=>e.code==='PRICE_CHANGED');
 assert.equal(requests[0].expectedPriceRub,790);
 await createPremiumPayment('monthly',850);assert.equal(requests[1].expectedPriceRub,850);assert.notEqual(requests[0].requestId,requests[1].requestId);
});
test('public price refresh uses both server fields and does not fall back if missing',async()=>{
 globalThis.fetch=async()=>Response.json({premiumPricing:{monthlyRub:790,yearlyRub:5900}});
 assert.deepEqual(await loadPremiumPricing(),{monthlyRub:790,yearlyRub:5900});
 globalThis.fetch=async()=>Response.json({premiumPricing:null});await assert.rejects(loadPremiumPricing());
 globalThis.fetch=async()=>Response.json({premiumPricing:{monthlyRub:'790',yearlyRub:5900}});await assert.rejects(loadPremiumPricing());
});
