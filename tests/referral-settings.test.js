import test from 'node:test';
import assert from 'node:assert/strict';
import {validReferralSettings,validReferralTerms,formatReferralRate,parseReferralRate,referralSettingsDraft,parseReferralSettingsDraft} from '../shared/referral-settings.js';
const settings={enabled:true,revision:7,bonusDays:7,inviterCapDays:28,qualificationDays:3,windowDays:14,minPortfolio:2,milestoneCount:10,milestoneDays:365,b2cBps:2500,b2bBps:3000,commissionMonths:12};
test('percent fields preserve integer basis points exactly with decimal comma or point',()=>{
 for(let bps=0;bps<=10000;bps++){assert.equal(parseReferralRate(formatReferralRate(bps)),bps);}
 assert.equal(parseReferralRate('25.05'),2505);assert.equal(parseReferralRate('26,25'),2625);assert.equal(parseReferralRate('100,00'),10000);
 for(const bad of ['',null,25,'1e2','-1','100,01','25,001','2,','2.3.4','NaN','+25','25%','  '])assert.equal(parseReferralRate(bad),null,String(bad));
});
test('draft accepts actual percentages, rejects empty and out-of-range controls, never maps blanks to zero',()=>{
 const d=referralSettingsDraft(settings);assert.deepEqual(parseReferralSettingsDraft(d),{settings,errors:{}});
 d.values.b2cBps='26,25';d.values.b2bBps='30.05';assert.equal(parseReferralSettingsDraft(d).settings.b2cBps,2625);assert.equal(parseReferralSettingsDraft(d).settings.b2bBps,3005);
 d.values.b2cBps='';d.values.bonusDays='';d.values.windowDays='3';d.values.qualificationDays='4';
 const invalid=parseReferralSettingsDraft(d);assert.equal(invalid.settings,null);assert.deepEqual(Object.keys(invalid.errors).sort(),['b2cBps','bonusDays','windowDays']);
 d.values.b2cBps='0';d.values.bonusDays='7';d.values.qualificationDays='3';assert.equal(parseReferralSettingsDraft(d).settings.b2cBps,0);
});
test('server rejects invalid terms, unknown settings keys, invalid revision and inverted window',()=>{
 assert.equal(validReferralSettings(settings),true);
 assert.equal(validReferralTerms(settings),true);
 for(const bad of [null,[],{...settings,b2cBps:2500.5},{...settings,b2cBps:10001},{...settings,enabled:'yes'},{...settings,revision:0},{...settings,windowDays:3,qualificationDays:4},{...settings,payoutsAvailable:true},{...settings,minPortfolio:1}]){
  assert.equal(validReferralSettings(bad),false);
 }
});
