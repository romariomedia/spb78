import {validReferralTerms} from '../../shared/referral-settings.js';
import {createRussianSessionTransport} from './russianSessionTransport';
import {object,boolean,count,invalidSocial,type RussianClientOptions} from './russianSocialValues';
const codePattern=/^SB78R-[A-F0-9]{20}$/;
function parseTerms(value:unknown){
 const t=object(value),terms={revision:count(t.revision),bonusDays:count(t.bonusDays),inviterCapDays:count(t.inviterCapDays),qualificationDays:count(t.qualificationDays),windowDays:count(t.windowDays),minPortfolio:count(t.minPortfolio),milestoneCount:count(t.milestoneCount),milestoneDays:count(t.milestoneDays),b2cBps:count(t.b2cBps),b2bBps:count(t.b2bBps),commissionMonths:count(t.commissionMonths)};
 if(!validReferralTerms(terms))throw invalidSocial();return terms;
}
function parse(value:unknown){
 const r=object(value); if(r.enabled===false){let terms:ReturnType<typeof parseTerms>|undefined;try{if(r.terms!==undefined)terms=parseTerms(r.terms);}catch{/* Disabled state remains closed if preview invalid. */}return {enabled:false as const,...(terms?{terms}:{})};}
 if(r.enabled!==true||r.payoutsAvailable!==false||r.code!==null&&(typeof r.code!=='string'||!codePattern.test(r.code)))throw invalidSocial();
 if(r.applicationStatus!==null&&r.applicationStatus!=='pending'&&r.applicationStatus!=='prechecked'&&r.applicationStatus!=='declined')throw invalidSocial();
 if(r.incomingStatus!=='none'&&r.incomingStatus!=='pending'&&r.incomingStatus!=='qualified'&&r.incomingStatus!=='expired')throw invalidSocial();
 if(r.linkMode!==undefined&&r.linkMode!=='none'&&r.linkMode!=='private'&&r.linkMode!=='public')throw invalidSocial();
 const linkMode:'private'|'public'|'none'=r.linkMode==='private'||r.linkMode==='public'?r.linkMode:'none';
 const terms=parseTerms(r.terms);
 const total=count(r.total),qualified=count(r.qualified),yearGranted=boolean(r.yearGranted),canApply=boolean(r.canApply);
 if(qualified>total||canApply!==yearGranted)throw invalidSocial();
 // Additive fields: an older public API may omit the breakup; never invent pending.
 const pending=r.pending===undefined&&r.expired===undefined?null:count(r.pending),expired=pending===null?null:count(r.expired);
 if(pending!==null&&expired!==null&&pending+expired+qualified!==total)throw invalidSocial();
 const earnedDays=count(r.earnedDays);
 const yearGrant=r.yearGrant===undefined||r.yearGrant===null?null:(()=>{const y=object(r.yearGrant),days=count(y.days),milestoneCount=count(y.milestoneCount);if(days>730||days>earnedDays||milestoneCount<1||milestoneCount>1000)throw invalidSocial();return {days,milestoneCount};})();
 if(r.yearGrant!==undefined&&yearGranted!==!!yearGrant)throw invalidSocial();
 const parseIncoming=(value:unknown)=>{const a=object(value);const revision=count(a.revision),bonusDays=count(a.bonusDays),minPortfolio=count(a.minPortfolio),qualificationDays=count(a.qualificationDays),expiresAt=a.expiresAt;if(revision<1||bonusDays<1||bonusDays>30||minPortfolio<2||minPortfolio>5||qualificationDays<2||qualificationDays>30||typeof expiresAt!=='string'||!Number.isFinite(Date.parse(expiresAt))||new Date(expiresAt).toISOString()!==expiresAt)throw invalidSocial();return {revision,bonusDays,minPortfolio,qualificationDays,expiresAt};};
 const incoming=r.incoming===undefined||r.incoming===null?null:parseIncoming(r.incoming);
 if(r.incoming!==undefined&&(r.incomingStatus==='none')!==(incoming===null))throw invalidSocial();
 return {enabled:true as const,code:r.code as string|null,total,qualified,pending,expired,yearGrant,yearGranted,canApply,earnedDays,applicationStatus:r.applicationStatus as null|'pending'|'prechecked'|'declined',incomingStatus:r.incomingStatus as 'none'|'pending'|'qualified'|'expired',terms,incoming,linkMode,payoutsAvailable:false as const};
}
export function createRussianReferralClient(options:RussianClientOptions){
 const {uid,sessionId}=options,api=createRussianSessionTransport(options);
 const post=async(path:string,signal?:AbortSignal)=>parse(await api.post(uid,sessionId,path,{},signal));
 return Object.freeze({state:async(signal?:AbortSignal)=>parse(await api.get(uid,sessionId,'/referrals/state',signal)),issue:(signal?:AbortSignal)=>post('/referrals/code',signal),recheck:(signal?:AbortSignal)=>post('/referrals/recheck',signal),apply:(signal?:AbortSignal)=>post('/referrals/apply',signal)});
}
export type RussianReferralClient=ReturnType<typeof createRussianReferralClient>;
