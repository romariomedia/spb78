import test from 'node:test';
import assert from 'node:assert/strict';
import {ambassadorCommission,ambassadorRefund,ambassadorCommissionWindow,eligibleAmbassadorPayment} from '../shared/ambassador-commission-policy.js';
test('commission is exact integer kopecks, with separate B2C and B2B rates',()=>{
 assert.equal(ambassadorCommission(79000,2500),19750);
 assert.equal(ambassadorCommission(100000,3000),30000);
 assert.equal(ambassadorCommission(7,2500),1);
 assert.throws(()=>ambassadorCommission(1.5,2500));
 assert.throws(()=>ambassadorCommission(79000,10001));
});
test('partial refund reversals telescope to original amount and cannot overdraw',()=>{
 const gross=79999,rate=2500,first=ambassadorRefund(gross,0,12345,rate),second=ambassadorRefund(gross,12345,gross-12345,rate);
 assert.equal(first+second,ambassadorCommission(gross,rate));
 assert.equal(ambassadorRefund(7,0,1,2500),0);
 assert.throws(()=>ambassadorRefund(100,50,51,2500));
});
test('first payment window is exclusive, calendar clamped, test payment never qualifies',()=>{
 const first=Date.parse('2027-01-31T12:15:00+03:00'),end=Date.parse('2027-02-28T12:15:00+03:00');
 assert.equal(ambassadorCommissionWindow(first,1),end);
 const good={verifiedProduction:true,testMode:false,direct:true,qualified:true,ambassadorActive:true,purpose:'premium',grossKopecks:79000,activatedAt:first-1,firstPaymentAt:first,paidAt:first,months:1};
 assert.equal(eligibleAmbassadorPayment(good),true);
 assert.equal(eligibleAmbassadorPayment({...good,paidAt:end-1}),true);
 for(const patch of [{testMode:true},{verifiedProduction:false},{verifiedProduction:undefined},{direct:false},{qualified:false},{ambassadorActive:false},{purpose:'promotion'},{grossKopecks:0},{paidAt:end},{activatedAt:first+1}])assert.equal(eligibleAmbassadorPayment({...good,...patch}),false);
});
