import {createHash,randomInt,timingSafeEqual} from 'node:crypto';
import {getPlan} from './payment-config.js';
import {isPremiumPlan,isPremiumPriceRub,premiumAmountString} from '../shared/premium-pricing.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const hash=v=>createHash('sha256').update(v,'utf8').digest('hex');
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const requestOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{16,128}$/.test(v);
const invoiceOk=v=>typeof v==='string'&&/^1[0-9]{14}$/.test(v);
const orderKey=id=>'robokassa:test:order:'+id;
const invoiceKey=invoice=>'robokassa:test:invoice:'+invoice;
const confirmationKey=invoice=>'robokassa:test:confirmed:'+invoice;
const signatureFields=order=>['Shp_mode=test','Shp_order='+order];
function amount(v){
 if(typeof v!=='string'||!/^\d{1,7}(?:\.\d{1,6})?$/.test(v))throw fail('ROBO_AMOUNT_INVALID');
 const [rub,dec='']=v.split('.');
 if(/[^0]/.test(dec.slice(2)))throw fail('ROBO_AMOUNT_INVALID');
 const cents=Number(rub)*100+Number(dec.padEnd(2,'0').slice(0,2));
 if(!Number.isSafeInteger(cents)||cents<1)throw fail('ROBO_AMOUNT_INVALID');
 return cents;
}
function equal(a,b){return a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));}
/** Test-only shop form. SHA256 must be selected for BOTH incoming/outgoing
 * hashes in technical settings. Passwords must be the separate TEST pair. */
export function createRobokassaTestProvider({merchantLogin,testPassword1,testPassword2}={}){
 if(typeof merchantLogin!=='string'||!/^[-A-Za-z0-9_]{3,100}$/.test(merchantLogin)||
    typeof testPassword1!=='string'||typeof testPassword2!=='string'||testPassword1===testPassword2||
    [testPassword1,testPassword2].some(v=>v.length<8||v.length>256||/[\r\n\0]/.test(v)))throw fail('ROBO_TEST_CONFIG_REQUIRED',503);
 return Object.freeze({
  createForm({invoice,orderId,plan,rubles}){
   if(!invoiceOk(invoice)||!hex(orderId)||!isPremiumPlan(plan)||!isPremiumPriceRub(rubles))throw fail('ROBO_INPUT_INVALID');
   const out=premiumAmountString(rubles),title='SportBuddy78 Premium '+(plan==='monthly'?'30':'365')+' дней';
   // Generic receipt nomenclature format per Robokassa payment docs.
   // Confirm with the merchant's NPD scheme in the real acceptance run.
   const receipt=encodeURIComponent(JSON.stringify({items:[{name:title,quantity:1,sum:rubles,payment_method:'full_payment',payment_object:'service',tax:'none'}]}));
   const signature=hash([merchantLogin,out,invoice,receipt,testPassword1,...signatureFields(orderId)].join(':'));
   const fields={MerchantLogin:merchantLogin,OutSum:out,InvId:invoice,Description:title+' ТЕСТ',Receipt:receipt,SignatureValue:signature,IsTest:'1',Culture:'ru',Encoding:'UTF-8',Shp_mode:'test',Shp_order:orderId};
   return {method:'GET',url:'https://auth.robokassa.ru/Merchant/Index.aspx?'+new URLSearchParams(fields).toString()};
  },
  verifyResult(form){
   if(!(form instanceof URLSearchParams))throw fail('ROBO_INPUT_INVALID');
   const seen=new Set();for(const [key,val] of form){const k=key.toLowerCase();if(seen.has(k)||key.length>100||val.length>500||k.startsWith('shp_')&&!['Shp_mode','Shp_order'].includes(key))throw fail('ROBO_INPUT_INVALID');seen.add(k);}
   const out=form.get('OutSum'),invoice=form.get('InvId'),orderId=form.get('Shp_order'),sig=form.get('SignatureValue');
   if(form.get('Shp_mode')!=='test'||!invoiceOk(invoice)||!hex(orderId)||typeof sig!=='string'||!(/^[a-fA-F0-9]{64}$/.test(sig)))throw fail('ROBO_SIGNATURE_INVALID',403);
   const cents=amount(out);
   const expected=hash([out,invoice,testPassword2,...signatureFields(orderId)].join(':'));
   if(!equal(sig.toLowerCase(),expected))throw fail('ROBO_SIGNATURE_INVALID',403);
   return {invoice,orderId,amountKopecks:cents,test:true};
  }
 });
}
async function tx(pool,fn){const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}}
const snapshot=r=>r.payload;
const iso=d=>new Date(d).toISOString();
/** Operator-only rehearsal. It never grants Premium, records live revenue,
 * sends receipts or changes test/live checkout availability in the user API. */
export function createRobokassaTestOrders({pool,provider,now=Date.now,newInvoice=()=>String(randomInt(100000000000000,200000000000000))}={}){
 if(!pool||typeof provider?.createForm!=='function'||typeof provider?.verifyResult!=='function')throw fail('ROBO_TEST_CONFIG_REQUIRED',503);
 async function orderById(db,id){const {rows:[r]}=await db.query("SELECT payload,created_at FROM sb78.billing_ledger WHERE id=$1 AND event_type='robokassa_test_order' AND payload->'test'='true'::jsonb",[orderKey(id)]);return r;}
 async function statusOf(db,id){
  const r=await orderById(db,id);if(!r)throw fail('ROBO_ORDER_NOT_FOUND',404);
  const x=snapshot(r),{rows:[confirmed]}=await db.query("SELECT created_at FROM sb78.billing_ledger WHERE id=$1 AND event_type='robokassa_test_confirmed' AND payload->>'orderId'=$2 AND payload->'test'='true'::jsonb",[confirmationKey(x.invoice),id]);
  return {orderId:id,invoice:x.invoice,plan:x.plan,rubles:x.rubles,status:confirmed?'test_confirmed':'awaiting_test_result',createdAt:iso(r.created_at),confirmedAt:confirmed?iso(confirmed.created_at):null,test:true,premiumGranted:false,npdReceiptIssued:false};
 }
 return Object.freeze({
  async create({plan,expectedPriceRub,requestId}={}){
   if(!isPremiumPlan(plan)||!isPremiumPriceRub(expectedPriceRub)||!requestOk(requestId))throw fail('ROBO_INPUT_INVALID');
   const id=hash(JSON.stringify(['robokassa-test-v1',requestId]));
   const order=await tx(pool,async db=>{
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[orderKey(id)]);
    const old=await orderById(db,id);
    if(old){const x=snapshot(old);if(x.plan!==plan||x.rubles!==expectedPriceRub)throw fail('ROBO_ORDER_CONFLICT',409);return x;}
    const {rows:[prices]}=await db.query("SELECT monthly_rub,yearly_rub,revision FROM sb78.premium_settings WHERE id='main' FOR SHARE");
    if(!prices)throw fail('ROBO_TEST_CONFIG_REQUIRED',503);
    const quote=getPlan(plan,{premiumMonthlyRub:prices.monthly_rub,premiumYearlyRub:prices.yearly_rub});
    if(quote.rubles!==expectedPriceRub)throw fail('ROBO_PRICE_CHANGED',409);
    let invoice;
    for(let i=0;i<5;i++){
     const candidate=newInvoice();if(!invoiceOk(candidate))throw fail('ROBO_INVOICE_INVALID',503);
     const v=await db.query("INSERT INTO sb78.billing_ledger(id,event_type,subject_type,created_at,payload) VALUES($1,'robokassa_test_invoice','premium',$2,$3::jsonb) ON CONFLICT(id) DO NOTHING RETURNING id",[invoiceKey(candidate),new Date(now()),JSON.stringify({test:true,orderId:id})]);
     if(v.rowCount){invoice=candidate;break;}
    }
    if(!invoice)throw fail('ROBO_INVOICE_COLLISION',503);
    const value={test:true,invoice,orderId:id,plan,rubles:quote.rubles,days:quote.days,pricingRevision:prices.revision};
    await db.query("INSERT INTO sb78.billing_ledger(id,event_type,subject_type,created_at,payload) VALUES($1,'robokassa_test_order','premium',$2,$3::jsonb)",[orderKey(id),new Date(now()),JSON.stringify(value)]);
    return value;
   });
   const status=await statusOf(pool,id);
   return {...status,...(status.status==='awaiting_test_result'?{checkout:provider.createForm(order)}:{checkout:null})};
  },
  async result(form){
   const f=provider.verifyResult(form);
   if(f.test!==true)throw fail('ROBO_TEST_SIGNATURE_REQUIRED',403);
   return tx(pool,async db=>{
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[orderKey(f.orderId)]);
    const r=await orderById(db,f.orderId);if(!r)throw fail('ROBO_ORDER_NOT_FOUND',404);
    const x=snapshot(r);
    const {rows:[mapping]}=await db.query("SELECT payload FROM sb78.billing_ledger WHERE id=$1 AND event_type='robokassa_test_invoice'",[invoiceKey(f.invoice)]);
    if(x.invoice!==f.invoice||x.rubles*100!==f.amountKopecks||mapping?.payload.test!==true||mapping.payload.orderId!==f.orderId)throw fail('ROBO_ORDER_CONFLICT',409);
    await db.query("INSERT INTO sb78.billing_ledger(id,event_type,subject_type,created_at,payload) VALUES($1,'robokassa_test_confirmed','premium',$2,$3::jsonb) ON CONFLICT(id) DO NOTHING",[confirmationKey(f.invoice),new Date(now()),JSON.stringify({test:true,orderId:f.orderId,invoice:f.invoice,amountKopecks:f.amountKopecks})]);
    return 'OK'+f.invoice;
   });
  },
  async status(id){if(!hex(id))throw fail('ROBO_INPUT_INVALID');return statusOf(pool,id);}
 });
}
