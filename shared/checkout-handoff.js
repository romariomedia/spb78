// Stable mobile/server protocol. The application never accepts a provider URL,
// card data or a payment-success assertion. The hosted page is on our domain.
const invalid=()=>new Error('Некорректные данные оплаты.');
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const uuid=v=>typeof v==='string'&&v.length===36&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const id=v=>typeof v==='string'&&!/\s/.test(v)&&/^[A-Za-z0-9_:-]{1,180}$/.test(v);
export const allowedCheckoutUrl=v=>typeof v==='string'&&v.length==='https://sportbuddy78.pro/pay/'.length+64&&/^https:\/\/sportbuddy78\.pro\/pay\/[a-f0-9]{64}$/.test(v);
export function checkoutRequest(v){
 if(!object(v)||!uuid(v.requestId)||!Number.isSafeInteger(v.amountRub)||v.amountRub<1||v.amountRub>10000000||
    !Number.isSafeInteger(v.pricingRevision)||v.pricingRevision<1||!['monthly','yearly','promotion'].includes(v.plan))throw invalid();
 const base={product:v.product,plan:v.plan,pricingRevision:v.pricingRevision,amountRub:v.amountRub,requestId:v.requestId};
 if(v.product==='premium'){
  if(v.plan==='promotion'||Object.keys(v).sort().join(',')!==Object.keys(base).sort().join(','))throw invalid();
  return base;
 }
 if(v.product!=='business'||!['trainer','venue','massage'].includes(v.subjectType)||!id(v.subjectId))throw invalid();
 const result={...base,subjectType:v.subjectType,subjectId:v.subjectId};
 if(Object.keys(v).sort().join(',')!==Object.keys(result).sort().join(','))throw invalid();
 return result;
}
export function checkoutHandoff(v,expected,now=Date.now()){
 if(!object(v)||v.requestId!==expected.requestId||v.currency!=='RUB'||v.amountRub!==expected.amountRub||
    !allowedCheckoutUrl(v.url)||typeof v.expiresAt!=='string')throw invalid();
 const expires=Date.parse(v.expiresAt);
 if(!Number.isFinite(expires)||expires<=now||expires>now+1800000)throw invalid();
 return {requestId:v.requestId,currency:'RUB',amountRub:v.amountRub,url:v.url,expiresAt:v.expiresAt};
}
