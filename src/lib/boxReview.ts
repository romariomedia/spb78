import type {RewardItem} from './types';
type Category=RewardItem['category'];
export type BoxBenefit={summary:string;discountKind:'percent'|'rubles'|null;discountValue:number|null};
export type BoxReviewInput={benefitSummary:string;evidenceReference:string;discountKind:BoxBenefit['discountKind'];discountValue:number|null};
export type BoxStockReview=BoxReviewInput&{revision:number;reviewedAt:string;reviewUntil:string};
export type BoxReviewDraft={summary:string;evidence:string;kind:'percent'|'rubles';value:string};
export const emptyBoxReview=():BoxReviewDraft=>({summary:'',evidence:'',kind:'percent',value:''});
const bad=()=>Error('Некорректные данные проверки приза.');
const obj=(v:unknown)=>{if(!v||typeof v!=='object'||Array.isArray(v))throw bad();return v as Record<string,unknown>;};
const clean=(v:unknown,min:number,max:number)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)throw bad();return v.trim();};
export function parseBoxBenefit(v:unknown,category:Category):BoxBenefit{
 const o=obj(v),summary=clean(o.summary,10,300),k=o.discountKind,n=o.discountValue;
 if(category==='premium')throw bad();
 if(category==='coupon'){
  if(k!=='percent'&&k!=='rubles'||typeof n!=='number'||!Number.isSafeInteger(n)||n<1||n>(k==='percent'?100:1000000))throw bad();
  return {summary,discountKind:k,discountValue:n};
 }
 if(k!==null||n!==null)throw bad();
 return {summary,discountKind:null,discountValue:null};
}
export function normalizeBoxReview(v:unknown,category:Category):BoxReviewInput{
 const o=obj(v),b=parseBoxBenefit({summary:o.benefitSummary,discountKind:o.discountKind,discountValue:o.discountValue},category);
 return {benefitSummary:b.summary,evidenceReference:clean(o.evidenceReference,5,200),discountKind:b.discountKind,discountValue:b.discountValue};
}
export function parseBoxReview(v:unknown,category:Category):BoxStockReview{
 const o=obj(v),r=normalizeBoxReview(v,category),revision=o.revision,reviewedAt=o.reviewedAt,reviewUntil=o.reviewUntil;
 const iso=(s:unknown):s is string=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
 if(typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<1||revision>2147483647||!iso(reviewedAt)||!iso(reviewUntil)||Date.parse(reviewUntil)<=Date.parse(reviewedAt)||Date.parse(reviewUntil)-Date.parse(reviewedAt)>14*86400000)throw bad();
 return {...r,revision,reviewedAt,reviewUntil};
}
export function draftBoxReview(d:BoxReviewDraft,category:Category):BoxReviewInput|null{
 try{return normalizeBoxReview({benefitSummary:d.summary,evidenceReference:d.evidence,discountKind:category==='coupon'?d.kind:null,discountValue:category==='coupon'?Number(d.value):null},category);}catch{return null;}
}
export const benefitLabel=(b:BoxBenefit)=>b.discountKind==='percent'?b.discountValue+'% скидки':b.discountKind==='rubles'?b.discountValue?.toLocaleString('ru-RU')+' ₽ скидки':null;
