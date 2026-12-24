import {BETA_END} from './access-policy.js';
export const REFERRAL_CODE=/^SB78R-[A-F0-9]{20}$/;
export const REFERRAL_DAY=86400000;
export function normalizeReferralCode(value){
 if(value==null||value==='')return null;
 if(typeof value!=='string'||value.length>40)return false;
 const s=value.trim().toUpperCase();
 return !s?null:REFERRAL_CODE.test(s)?s:false;
}
export function referralProfileReady(user){
 const p=user?.raw_profile;
 return user?.status==='active'&&p?.isSuspended!==true&&p?.isDemo!==true&&!!user.email_normalized&&typeof user.display_name==='string'&&user.display_name.trim().length>=2&&p?.adultConfirmed===true&&p?.genderSet===true&&['spb','khb'].includes(p.cityId)&&Array.isArray(p.sports)&&p.sports.some(x=>typeof x==='string'&&x.trim().length>0)&&typeof user.bio==='string'&&user.bio.trim().length>=10;
}
export function remainingReferralBonus(cap,granted,bonus){return Math.max(0,Math.min(bonus,cap-granted));}
export function yearReferralTopUp(target,alreadyEarned){return Math.max(0,target-alreadyEarned);}
export function referralPremiumUntil(previous,at,days){
 const existing=previous==null?0:new Date(previous).getTime();
 if(!Number.isFinite(existing)||!Number.isFinite(at)||!Number.isSafeInteger(days)||days<1)throw Error('INVALID_REFERRAL_GRANT');
 return new Date(Math.max(at,BETA_END,existing)+days*REFERRAL_DAY);
}
