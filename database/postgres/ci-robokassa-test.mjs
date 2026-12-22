import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {request} from 'node:http';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRobokassaTestProvider,createRobokassaTestOrders} from '../../server/russian-robokassa-test.js';
import {createRobokassaTestApp} from '../../server/russian-robokassa-test-app.js';

if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable only');
const pool=createRussianPostgresPool(),operatorKey='f'.repeat(64),pw2='fixture-test-password-2';
const provider=createRobokassaTestProvider({merchantLogin:'sb78-fixture',testPassword1:'fixture-test-password-1',testPassword2:pw2});
const invoices=['111111111111111','111111111111111','122222222222222','133333333333333'];
const orders=createRobokassaTestOrders({pool,provider,newInvoice:()=>invoices.shift()});
const app=createRobokassaTestApp({orders,operatorKey}),server=app.listen(0,'127.0.0.1');
await new Promise(r=>server.once('listening',r));
const send=(path,input,{key=operatorKey,type='application/json',method='POST',host='127.0.0.1:3025'}={})=>new Promise((resolve,reject)=>{
 const req=request({hostname:'127.0.0.1',port:server.address().port,path,method,headers:{Host:host,'Content-Type':type,...(key?{Authorization:'Bearer '+key}:{})}},res=>{let b='';res.on('data',x=>b+=x);res.on('end',()=>resolve({status:res.statusCode,data:b}));});req.on('error',reject);req.end(type==='application/json'?JSON.stringify(input):input);
});
const signed=(r,out='790.00',pass=pw2)=>new URLSearchParams({InvId:r.invoice,OutSum:out,Shp_order:r.orderId,Shp_mode:'test',SignatureValue:createHash('sha256').update([out,r.invoice,pass,'Shp_mode=test','Shp_order='+r.orderId].join(':')).digest('hex')}).toString();
const callback=(form,options={})=>send('/result',form,{key:null,type:'application/x-www-form-urlencoded',...options});
try{
 const before=(await pool.query("SELECT count(*)::int AS n FROM sb78.users WHERE premium_until IS NOT NULL")).rows[0].n;
 const {rows:[p]}=await pool.query("SELECT monthly_rub,yearly_rub FROM sb78.premium_settings WHERE id='main'");
 const input={plan:'monthly',expectedPriceRub:p.monthly_rub,requestId:randomUUID()};
 assert.equal((await send('/operator/checkout',input,{key:null})).status,404);
 assert.equal((await send('/operator/checkout',input,{host:'sportbuddy78.pro'})).status,404);
 assert.equal((await send('/operator/checkout',{...input,expectedPriceRub:input.expectedPriceRub+1})).status,409);
 const pair=await Promise.all([send('/operator/checkout',input),send('/operator/checkout',input)]);
 assert.ok(pair.every(x=>x.status===200));const first=JSON.parse(pair[0].data),same=JSON.parse(pair[1].data);
 assert.equal(first.orderId,same.orderId);assert.equal(first.invoice,same.invoice);
 const second=JSON.parse((await send('/operator/checkout',{...input,requestId:randomUUID()})).data);
 assert.notEqual(first.invoice,second.invoice);assert.equal(second.invoice,'122222222222222');
 assert.equal((await send('/operator/checkout',{...input,plan:'yearly',expectedPriceRub:p.yearly_rub})).status,409);
 const gross=p.monthly_rub+'.00';
 assert.equal((await callback(signed(first,gross,'different-password'))).status,403);
 assert.equal((await callback(signed(first,'1.00'))).status,409);
 assert.equal((await callback(signed({...first,invoice:second.invoice},gross))).status,409);
 assert.equal((await callback(signed(first,gross),{method:'GET'})).status,404);
 assert.equal((await send('/result?x=1',signed(first,gross),{type:'application/x-www-form-urlencoded'})).status,404);
 const ok=await Promise.all([callback(signed(first,gross)),callback(signed(first,gross))]);
 assert.ok(ok.every(x=>x.status===200&&x.data==='OK'+first.invoice));
 const status=JSON.parse((await send('/operator/status',{orderId:first.orderId})).data);
 assert.equal(status.status,'test_confirmed');assert.equal(status.premiumGranted,false);assert.equal(status.npdReceiptIssued,false);
 assert.equal(JSON.parse((await send('/operator/checkout',input)).data).checkout,null);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM sb78.billing_ledger WHERE event_type='robokassa_test_confirmed' AND payload->>'orderId'=$1",[first.orderId])).rows[0].n,1);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM sb78.users WHERE premium_until IS NOT NULL")).rows[0].n,before);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM sb78.billing_ledger WHERE event_type LIKE 'npd_%' AND payload->>'orderId'=$1",[first.orderId])).rows[0].n,0);
 console.log('Robokassa test: operator-only checkout, signed ResultURL, immutable price, idempotency, collision recovery, no actual Premium or NPD receipt passed.');
}finally{await new Promise(r=>server.close(r));await pool.end();}
