import {createRussianSessionTransport} from './russianSessionTransport';
import {object,boolean,count,invalidSocial,type RussianClientOptions} from './russianSocialValues';
const codePattern=/^SB78R-[A-F0-9]{20}$/;
function parse(value:unknown){
 const r=object(value); if(r.enabled===false)return {enabled:false as const};
 if(r.enabled!==true||r.payoutsAvailable!==false||r.code!==null&&(typeof r.code!=='string'||!codePattern.test(r.code)))throw invalidSocial();
 if(r.applicationStatus!==null&&r.applicationStatus!=='pending'&&r.applicationStatus!=='prechecked'&&r.applicationStatus!=='declined')throw invalidSocial();
 if(r.incomingStatus!=='none'&&r.incomingStatus!=='pending'&&r.incomingStatus!=='qualified'&&r.incomingStatus!=='expired')throw invalidSocial();
 if(r.linkMode!==undefined&&r.linkMode!=='none'&&r.linkMode!=='private'&&r.linkMode!=='public')throw invalidSocial();
 const linkMode:'private'|'public'|'none'=r.linkMode==='private'||r.linkMode==='public'?r.linkMode:'none';
 const t=object(r.terms),terms={revision:count(t.revision),bonusDays:count(t.bonusDays),inviterCapDays:count(t.inviterCapDays),qualificationDays:count(t.qualificationDays),windowDays:count(t.windowDays),minPortfolio:count(t.minPortfolio),milestoneCount:count(t.milestoneCount),milestoneDays:count(t.milestoneDays),b2cBps:count(t.b2cBps),b2bBps:count(t.b2bBps),commissionMonths:count(t.commissionMonths)};
 const total=count(r.total),qualified=count(r.qualified),yearGranted=boolean(r.yearGranted),canApply=boolean(r.canApply);
 if(qualified>total||canApply!==yearGranted||terms.milestoneCount<1||terms.minPortfolio<2||terms.minPortfolio>5||terms.b2cBps>10000||terms.b2bBps>10000||terms.windowDays<terms.qualificationDays)throw invalidSocial();
 return {enabled:true as const,code:r.code as string|null,total,qualified,yearGranted,canApply,earnedDays:count(r.earnedDays),applicationStatus:r.applicationStatus as null|'pending'|'prechecked'|'declined',incomingStatus:r.incomingStatus as 'none'|'pending'|'qualified'|'expired',terms,linkMode,payoutsAvailable:false as const};
}
export function createRussianReferralClient(options:RussianClientOptions){
 const {uid,sessionId}=options,api=createRussianSessionTransport(options);
 const post=async(path:string,signal?:AbortSignal)=>parse(await api.post(uid,sessionId,path,{},signal));
 return Object.freeze({state:async(signal?:AbortSignal)=>parse(await api.get(uid,sessionId,'/referrals/state',signal)),issue:(signal?:AbortSignal)=>post('/referrals/code',signal),recheck:(signal?:AbortSignal)=>post('/referrals/recheck',signal),apply:(signal?:AbortSignal)=>post('/referrals/apply',signal)});
}
export type RussianReferralClient=ReturnType<typeof createRussianReferralClient>;
