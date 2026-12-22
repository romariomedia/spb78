import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {request} from 'node:http';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {appendVerifiedNpdFact,appendVerifiedNpdFactInTransaction,createRussianNpdAdmin} from '../../server/russian-npd-admin.js';
import {createRussianAdminStageApp} from '../../server/russian-admin-stage-app.js';
import {createRussianAdminUiGateway} from '../../server/russian-admin-ui-gateway.js';

if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),token='a'.repeat(64),stageKey='b'.repeat(64),email='npd-fixture@example.test';
const requireAdmin=async t=>t===token?{authorized:true,email}:null;
const npd=createRussianNpdAdmin({pool,requireAdmin});
const append=input=>appendVerifiedNpdFact({pool},input);
const at=new Date().toISOString();
const payment={test:false,kind:'payment',provider:'yookassa',product:'premium',buyer:'individual',operationId:randomUUID(),amountKopecks:79000,occurredAt:at};
const servers=[];
async function listen(app){const s=app.listen(0,'127.0.0.1');servers.push(s);await new Promise(r=>s.once('listening',r));return s.address().port;}
try{
 const db=await pool.connect();try{
  await db.query('BEGIN');
  const rollbackFact=await appendVerifiedNpdFactInTransaction(db,{...payment,operationId:randomUUID()});
  await db.query('ROLLBACK');
  assert.equal((await pool.query('SELECT 1 FROM sb78.billing_ledger WHERE id=$1',['npd:fact:'+rollbackFact.id])).rowCount,0);
 }finally{db.release();}
 // Even an event with the same shape is invisible when explicitly test-mode.
 await pool.query("INSERT INTO sb78.billing_ledger(id,event_type,subject_type,amount_rub,currency,created_at,payload) VALUES($1,'npd_payment_confirmed','premium',790,'RUB',now(),$2::jsonb)",['npd:fact:'+'f'.repeat(64),JSON.stringify({source:'provider_verified',test:true,provider:'yookassa',kind:'payment',operationId:'fixture-test-payment',buyer:'individual',parentFactId:null})]);
 await assert.rejects(append({...payment,test:true}),{code:'NPD_FACT_INVALID'});
 await assert.rejects(append({...payment,product:'business',buyer:'business'}),{code:'NPD_FACT_INVALID'});
 await assert.rejects(append({...payment,provider:'robokassa',product:'business',buyer:'business'}),{code:'NPD_FACT_INVALID'});
 await assert.rejects(npd.list('user'),{code:'ADMIN_ACCESS_DENIED'});
 const first=await Promise.all([append(payment),append(payment)]);
 assert.equal(first.filter(x=>x.created).length,1);const id=first[0].id;
 assert.equal(first[1].id,id);
 await assert.rejects(append({...payment,amountKopecks:1}),{code:'NPD_FACT_CONFLICT'});
 const refund={...payment,kind:'refund',parentFactId:id,amountKopecks:40000,operationId:randomUUID()};
 const refunds=await Promise.allSettled([append(refund),append({...refund,operationId:randomUUID()})]);
 assert.equal(refunds.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(refunds.find(r=>r.status==='rejected').reason.code,'NPD_REFUND_INVALID');
 const refundId=refunds.find(r=>r.status==='fulfilled').value.id;
 const second=await append({...payment,operationId:randomUUID()});
 const api=await listen(createRussianAdminStageApp({auth:{requireAdmin},verification:{},npd,stageKey}));
 const ui=await listen(createRussianAdminUiGateway({stageKey,fetchImpl:(url,init)=>fetch(url.replace('http://127.0.0.1:3012','http://127.0.0.1:'+api),init)}));
 const send=(path,body,{authorized=true}={})=>new Promise((resolve,reject)=>{
  const req=request({hostname:'127.0.0.1',port:ui,path:'/admin-stage-api/finance/npd/'+path,method:'POST',headers:{Host:'127.0.0.1:3014','Content-Type':'application/json','X-SB78-Admin-UI':'1',...(authorized?{Authorization:'Bearer '+token}:{})}},res=>{let b='';res.on('data',v=>b+=v);res.on('end',()=>resolve({status:res.statusCode,data:JSON.parse(b)}));});req.on('error',reject);req.end(JSON.stringify(body));
 });
 assert.equal((await send('list',{}, {authorized:false})).status,401);
 let list=await send('list',{});assert.equal(list.status,200);assert.equal(list.data.items.length,3);assert.ok(list.data.items.every(r=>r.receipt===null));
 assert.equal(list.data.items.find(r=>r.id===refundId).parentFactId,id);
 const evidence={id,revision:0,reference:'receipt-fixture-1',delivered:false,confirmed:true};
 assert.equal((await send('record',{...evidence,confirmed:false})).status,400);
 const saved=await send('record',evidence);assert.equal(saved.status,200);assert.equal(saved.data.receipt.revision,1);assert.equal(saved.data.receipt.delivered,false);
 assert.deepEqual((await send('record',evidence)).data,saved.data);
 assert.equal((await send('record',{...evidence,id:second.id})).status,409);
 assert.equal((await send('record',{...evidence,revision:1,delivered:true})).status,200);
 assert.equal((await send('record',{...evidence,revision:2})).status,409);
 list=await send('list',{filter:'recorded'});assert.deepEqual(list.data.items.map(x=>x.id),[id]);
 list=await send('list',{filter:'attention'});assert.deepEqual(new Set(list.data.items.map(x=>x.id)),new Set([second.id,refundId]));
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM sb78.admin_audit WHERE action='npd.receipt.record' AND admin_email=$1",[email])).rows[0].n,2);
 await assert.rejects(pool.query("DELETE FROM sb78.billing_ledger WHERE id=$1",['npd:fact:'+id]),{code:'42501'});
 console.log('NPD registry: authenticated gateway, separated test/live, idempotency, concurrent refund cap, duplicate receipt prevention, audit and append-only evidence passed.');
}finally{for(const s of servers)await new Promise(r=>s.close(r));await pool.end();}
