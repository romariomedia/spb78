import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRobokassaTestProvider} from '../server/russian-robokassa-test.js';
const digest=s=>createHash('sha256').update(s).digest('hex');
const config={merchantLogin:'sb78-fixture',testPassword1:'test-password-1',testPassword2:'test-password-2'};
const orderId='a'.repeat(64),invoice='123456789012345';
const provider=createRobokassaTestProvider(config);
const signed=(out='790.000000',pass=config.testPassword2,mode='test')=>new URLSearchParams({OutSum:out,InvId:invoice,Shp_order:orderId,Shp_mode:mode,SignatureValue:digest([out,invoice,pass,'Shp_mode='+mode,'Shp_order='+orderId].join(':')).toUpperCase()});
test('Robokassa test form signs exact receipt, order, invoice, amount; no live option',()=>{
 const u=new URL(provider.createForm({invoice,orderId,plan:'monthly',rubles:790}).url),p=u.searchParams;
 assert.equal(u.origin,'https://auth.robokassa.ru');assert.equal(p.get('IsTest'),'1');assert.equal(p.get('OutSum'),'790.00');
 const receipt=JSON.parse(decodeURIComponent(p.get('Receipt')));
 assert.equal(receipt.items[0].sum,790);assert.equal(receipt.items[0].tax,'none');assert.equal(receipt.sno,undefined);
 assert.equal(p.get('SignatureValue'),digest([config.merchantLogin,'790.00',invoice,p.get('Receipt'),config.testPassword1,'Shp_mode=test','Shp_order='+orderId].join(':')));
 assert.ok(!u.href.includes(config.testPassword1)&&!u.href.includes(config.testPassword2));
 assert.throws(()=>createRobokassaTestProvider({...config,testPassword2:config.testPassword1}),{code:'ROBO_TEST_CONFIG_REQUIRED'});
});
test('ResultURL accepts provider-signed test values and rejects tampering, duplicate and unrecognized signed fields',()=>{
 for(const sum of ['790','790.00','790.000000'])assert.equal(provider.verifyResult(signed(sum)).amountKopecks,79000);
 for(const sum of ['790.000001','-790','7.9e2','0'])assert.throws(()=>provider.verifyResult(signed(sum)),{code:'ROBO_AMOUNT_INVALID'});
 assert.throws(()=>provider.verifyResult(signed('790.00','incorrect-password')),{code:'ROBO_SIGNATURE_INVALID'});
 assert.throws(()=>provider.verifyResult(signed('790.00',config.testPassword2,'live')),{code:'ROBO_SIGNATURE_INVALID'});
 const p=signed();p.set('OutSum','1.00');assert.throws(()=>provider.verifyResult(p),{code:'ROBO_SIGNATURE_INVALID'});
 const q=signed();q.append('InvId',invoice);assert.throws(()=>provider.verifyResult(q),{code:'ROBO_INPUT_INVALID'});
 const x=signed();x.set('shp_extra','x');assert.throws(()=>provider.verifyResult(x),{code:'ROBO_INPUT_INVALID'});
});
