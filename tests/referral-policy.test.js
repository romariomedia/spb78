import test from 'node:test';
import assert from 'node:assert/strict';
import {BETA_END} from '../shared/access-policy.js';
import {normalizeReferralCode,referralProfileReady,remainingReferralBonus,yearReferralTopUp,referralPremiumUntil,REFERRAL_DAY} from '../shared/referral-policy.js';
test('only canonical direct invite codes accepted',()=>{
 assert.equal(normalizeReferralCode(' sb78r-0123456789abcdefabcd '),'SB78R-0123456789ABCDEFABCD');
 for(const x of ['invalid','SB78R-123',{},'SB78R-0123456789abcdefabcg'])assert.equal(normalizeReferralCode(x),false);
 assert.equal(normalizeReferralCode(''),null);
});
test('empty profiles and suspended accounts are not qualifying',()=>{
 const u={status:'active',email_normalized:'fixture@example.test',display_name:'Тестовый участник',bio:'Люблю спорт и бег',raw_profile:{adultConfirmed:true,genderSet:true,cityId:'spb',sports:['Бег']}};
 assert.equal(referralProfileReady(u),true);
 for(const p of [{sports:[]},{cityId:'unknown'},{adultConfirmed:false},{genderSet:false},{isSuspended:true},{isDemo:true}])assert.equal(referralProfileReady({...u,raw_profile:{...u.raw_profile,...p}}),false);
 assert.equal(referralProfileReady({...u,bio:''}),false);
});
test('monthly cap, one year top-up and no consumption during free beta',()=>{
 assert.equal(remainingReferralBonus(28,21,7),7);assert.equal(remainingReferralBonus(28,28,7),0);
 assert.equal(remainingReferralBonus(28,25,7),3);
 assert.equal(yearReferralTopUp(365,28),337);assert.equal(yearReferralTopUp(365,400),0);
 assert.equal(referralPremiumUntil(null,BETA_END-REFERRAL_DAY,7).getTime(),BETA_END+7*REFERRAL_DAY);
 assert.equal(referralPremiumUntil(new Date(BETA_END+30*REFERRAL_DAY),BETA_END-REFERRAL_DAY,7).getTime(),BETA_END+37*REFERRAL_DAY);
});
