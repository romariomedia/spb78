import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianFinanceAdmin} from '../../server/russian-finance-admin.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),uid=randomUUID(),now=Date.parse('2030-07-20T12:00:00Z'),at=new Date(now),recent=new Date(now-86400000);
let clock=now;
const service=createRussianFinanceAdmin({pool,now:()=>clock,requireAdmin:async token=>token==='fixture'?{authorized:true,email:'finance@example.test'}:{authorized:false}});
const ids=Array.from({length:5},()=>randomUUID());
const intent=()=>randomBytes(32).toString('hex');
const payment=async({id=intent(),state='fulfilled',amount=790,initialRefund=0,reason,priorDate=recent}={})=>{
 const paymentId=randomUUID();
 await pool.query("INSERT INTO sb78.premium_payment_intents(id,owner_user_id,plan,days,amount_rub,pricing_revision,provider_payment_id,state,created_at,processed_at) VALUES($1,$2,'monthly',30,$3,1,$4,$5,$6,$6)",[id,uid,amount,paymentId,state,priorDate]);
 const payload={test:true,intentId:id,...(initialRefund!==null?{refundedKopecks:initialRefund}:{}),...(reason?{reason}:{})};
 if(['fulfilled','manual_review'].includes(state))await pool.query("INSERT INTO sb78.billing_ledger(id,event_type,owner_user_id,subject_type,subject_id,amount_rub,currency,payment_id,created_at,payload) VALUES($1,$2,$3,'premium',$3,$4,'RUB',$5,$6,$7::jsonb)",['fixture:'+paymentId,state==='fulfilled'?'premium_test_payment':'premium_test_manual_review',uid,amount,paymentId,priorDate,JSON.stringify(payload)]);
 return {id,paymentId,amount};
};
try{
 await pool.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic finance','active')",[uid]);
 await assert.rejects(service.dashboard('user'),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(service.listReviews('user'),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(service.listCosts('user'),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(service.recordCost('user',{}),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(service.dashboard('fixture',{days:365}),{code:'ADMIN_INVALID_INPUT'});
 for(let i=0;i<ids.length;i++){
  const category=i===4?'premium':'ticket',consumed=i===3?null:recent;
  await pool.query("INSERT INTO sb78.box_stock(id,tier,category,title,description,location,premium_days,claim_code,created_at,consumed_at) VALUES($1,$2,$3,'Synthetic finance gift','Fixture','Fixture',$4,$5,$6,$7)",[ids[i],[7,14,28,7,28][i],category,i===4?5:null,'CLAIM-'+randomBytes(12).toString('hex').toUpperCase(),recent,consumed]);
 }
 // Two actual claims, one anonymized historical award, one unissued external prize, one Premium award.
 for(const i of [0,1,4])await pool.query('INSERT INTO sb78.box_claims(user_id,tier,stock_id,claimed_at) VALUES($1,$2,$3,$4)',[uid,[7,14,28,7,28][i],ids[i],recent]);
 await pool.query("INSERT INTO sb78.box_fulfillment_events(stock_id,revision,action,actor,reason,created_at) VALUES($1,1,'reported','owner','terms_mismatch',$2)",[ids[0],recent]);
 const input={id:ids[0],revision:0,funding:'platform',costKopecks:125050,reason:'Synthetic invoice 001',confirmed:true};
 await assert.rejects(service.recordCost('fixture',{...input,confirmed:false}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(service.recordCost('fixture',{...input,costKopecks:1.5}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(service.recordCost('fixture',{...input,funding:'partner',costKopecks:5}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(service.recordCost('fixture',{...input,id:ids[4]}),{code:'ADMIN_INVALID_INPUT'});
 const concurrent=await Promise.all([service.recordCost('fixture',input),service.recordCost('fixture',input)]);
 assert.equal(concurrent.filter(x=>x.changed).length,1);assert.equal(concurrent[0].revision,1);
 await assert.rejects(service.recordCost('fixture',{...input,costKopecks:500}),{code:'ADMIN_REWARD_CONFLICT'});
 await service.recordCost('fixture',{...input,revision:1,costKopecks:123400,reason:'Synthetic corrected invoice'});
 await service.recordCost('fixture',{...input,id:ids[1],funding:'partner',costKopecks:0,reason:'Synthetic partner funding'});
 await service.recordCost('fixture',{...input,id:ids[3],costKopecks:500000});
 await assert.rejects(pool.query("UPDATE sb78.box_cost_events SET cost_kopecks=1 WHERE stock_id=$1",[ids[0]]),{code:'42501'});
 await assert.rejects(pool.query("DELETE FROM sb78.box_cost_events WHERE stock_id=$1",[ids[0]]),{code:'42501'});
 const history=await pool.query('SELECT cost_kopecks FROM sb78.box_cost_events WHERE stock_id=$1 ORDER BY revision',[ids[0]]);
 assert.deepEqual(history.rows.map(r=>r.cost_kopecks),[125050,123400]);
 const p=await payment(),q=await payment({state:'manual_review',initialRefund:100,reason:'refund_before_fulfillment'}),u=await payment({amount:100,initialRefund:null});
 await payment({state:'pending'});
 await payment({priorDate:new Date(now-31*86400000)});
 for(const amount of [200,300,300]){
  await pool.query("INSERT INTO sb78.billing_ledger(id,event_type,owner_user_id,subject_type,subject_id,amount_rub,currency,payment_id,created_at,payload) VALUES($1,'premium_test_refund_review',$2,'premium',$2,0,'RUB',$3,$4,$5::jsonb)",[randomUUID(),uid,p.paymentId,at,JSON.stringify({test:true,intentId:p.id,refundedKopecks:amount})]);
 }
 // A different payment/event without trusted test marker is not a refund.
 await pool.query("INSERT INTO sb78.billing_ledger(id,event_type,owner_user_id,subject_type,subject_id,amount_rub,currency,payment_id,created_at,payload) VALUES($1,'premium_test_refund_review',$2,'premium',$2,0,'RUB',$3,$4,$5::jsonb)",[randomUUID(),uid,p.paymentId,at,JSON.stringify({test:false,intentId:p.id,refundedKopecks:999})]);
 const r=await service.dashboard('fixture',{days:30});
 assert.equal(r.realRevenueKopecks,null);assert.equal(r.payments.intents,4);assert.equal(r.payments.pending,1);assert.equal(r.payments.fulfilled,2);assert.equal(r.payments.manualReview,1);
 assert.equal(r.payments.testCapturedKopecks,168000);assert.equal(r.payments.observedRefundKopecks,400);assert.equal(r.payments.refundUnknown,1);
 assert.equal(r.box.externalIssued,3);assert.equal(r.box.knownCostCount,2);assert.equal(r.box.unknownCostCount,1);assert.equal(r.box.knownCostKopecks,123400);assert.equal(r.box.anonymizedIssued,1);assert.equal(r.box.boxPremiumDays,5);
 assert.ok(r.box.openReports>=1);assert.ok(r.box.outstanding>=2);
 let reviews=[],cursor=null;do{const page=await service.listReviews('fixture',{cursor});reviews.push(...page.items);cursor=page.nextCursor;}while(cursor);
 assert.equal(reviews.find(x=>x.intentId===p.id).refundedKopecks,300);assert.equal(reviews.find(x=>x.intentId===q.id).reason,'refund_before_fulfillment');assert.ok(!reviews.some(x=>x.intentId===u.id));
 assert.ok(!JSON.stringify(reviews).includes(p.paymentId));
 let costs=[],costCursor=null;do{const page=await service.listCosts('fixture',{cursor:costCursor,filter:'unknown'});costs.push(...page.items);costCursor=page.nextCursor;}while(costCursor);
 assert.ok(costs.some(x=>x.id===ids[2]&&x.costKopecks===null));assert.ok(!costs.some(x=>x.id===ids[1]||x.id===ids[4]));
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM sb78.admin_audit WHERE action='box.cost.record' AND entity_id=$1",[ids[0]])).rows[0].n,2);
 // A later correction must not appear in an earlier as-of snapshot.
 clock=now+86400000;
 await service.recordCost('fixture',{...input,revision:2,costKopecks:222200,reason:'Synthetic later correction'});
 assert.equal((await service.dashboard('fixture',{days:30})).box.knownCostKopecks,222200);
 clock=now;
 assert.equal((await service.dashboard('fixture',{days:30})).box.knownCostKopecks,123400);
 console.log('Finance admin integration passed: test-only captured amounts, cumulative refunds, cost provenance, correction history, unknown versus zero, authorization and immutable grant separation');
}finally{await pool.end();}
