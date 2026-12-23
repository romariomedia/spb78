import {checkoutRequest,checkoutHandoff} from '../../shared/checkout-handoff.js';
import {parseBoxGoals} from './boxGoals';
import {parseBoxBenefit} from '../lib/boxReview';
import type {UserProfile,PromoCode,RewardItem,BoxFulfillmentReason} from '../lib/types';
import {parseBoxFulfillment,isFulfillmentReason,parseBoxUsage} from '../lib/boxFulfillment';
import type {RedeemResult} from './promo';
import {createRussianSessionTransport,RussianClientError,type RussianClientSession,type RussianTransport} from './russianSessionTransport';
import {isPremiumPriceRub,premiumAmountString} from '../../shared/premium-pricing.js';
export type PremiumState={beta:boolean;active:boolean;premiumUntil?:string;effectiveUntil?:string;betaEndsAt:string;monthlyRub:number;yearlyRub:number;pricingRevision:number;checkoutAvailable:boolean};
export type BoxState={boxGoals:number[];boxTrialDays:number;boxClockOffsetMs?:number;boxEligibleUntil?:string;boxWelcomeUntil?:string;claimedBoxTiers:number[];rewardItems:RewardItem[];totalWorkouts:number;boxEnabled:boolean;premium:boolean;launchAt:string;availableBoxTiers?:number[]};
const invalid=()=>Error('Некорректный ответ сервера.');
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();return v as Record<string,unknown>;};
const text=(v:unknown,max=600):string=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw invalid();return v;};
const date=(v:unknown):string=>{const s=text(v,64);if(!Number.isFinite(Date.parse(s)))throw invalid();return s;};
const optionalDate=(v:unknown)=>v==null?undefined:date(v);
const bool=(v:unknown):boolean=>{if(typeof v!=='boolean')throw invalid();return v;};
const integer=(v:unknown,min:number,max:number):number=>{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)throw invalid();return v;};
const tiers=[7,14,28];
const code=(v:unknown)=>{const s=text(v,40);if(!/^(?:SB-[A-F0-9]{16}|(?:BOX|SPB)-[A-F0-9]{24})$/.test(s))throw invalid();return s;};
function parsePromo(v:unknown,uid:string):PromoCode{
 const p=obj(v),source=p.source;
 if(source!=='box'&&source!=='partner'&&source!=='streak')throw invalid();
 return {code:code(p.code),days:integer(p.days,1,365),source,title:text(p.title,160),createdAt:date(p.createdAt),usedAt:optionalDate(p.usedAt),ownerId:uid};
}
function reward(v:unknown):RewardItem{
 const r=obj(v),category=r.category;
 if(category!=='ticket'&&category!=='gear'&&category!=='coupon'&&category!=='premium'&&category!=='certificate')throw invalid();
 const fulfillment=r.fulfillment!==undefined?parseBoxFulfillment(r.fulfillment):undefined,usage=r.usage!==undefined?parseBoxUsage(r.usage):undefined;
 if(usage&&(category==='premium'||!fulfillment||fulfillment.status!=='received'&&usage.revision!==0))throw invalid();
 return {id:text(r.id,180),title:text(r.title,160),category,description:text(r.description),location:text(r.location,160),code:text(r.code,80),icon:'gift',dateEarned:date(r.dateEarned),...(fulfillment?{fulfillment}:{}),...(usage?{usage}:{}),...(r.benefit!==undefined?{benefit:parseBoxBenefit(r.benefit,category)}:{}),...(r.provider!=null?{provider:text(r.provider,160),redemptionInstructions:text(r.redemptionInstructions),validUntil:optionalDate(r.validUntil)}:{})};
}
function inventory(v:Record<string,unknown>){
 if(!Array.isArray(v.claimedBoxTiers)||!Array.isArray(v.rewardItems)||v.claimedBoxTiers.length>3||v.rewardItems.length!==v.claimedBoxTiers.length)throw invalid();
 const claimedBoxTiers=v.claimedBoxTiers.map(x=>integer(x,7,28)),rewardItems=v.rewardItems.map(reward);
 if(claimedBoxTiers.some(x=>!tiers.includes(x))||new Set(claimedBoxTiers).size!==claimedBoxTiers.length||new Set(rewardItems.map(x=>x.id)).size!==rewardItems.length)throw invalid();
 return {claimedBoxTiers,rewardItems};
}
const errors:Record<string,string>={
 SOCIAL_REWARD_NOT_AVAILABLE:'Активация с 1 января 2027 года.',
 SOCIAL_REWARD_NOT_FOUND:'Промокод не найден для вашего аккаунта.',
 SOCIAL_REWARD_ALREADY_REDEEMED:'Промокод уже использован. Обновите профиль.',
 SOCIAL_BOX_NOT_AVAILABLE:'BOX временно недоступен.',
 SOCIAL_BOX_ALREADY_CLAIMED:'BOX уже получен. Обновите инвентарь.',
 SOCIAL_BOX_OUT_OF_STOCK:'Награды закончились. Право на BOX сохраняется.',
 SOCIAL_BOX_FULFILLMENT_CONFLICT:'Статус награды изменился. Обновите список наград.',
 SOCIAL_BOX_PROGRESS_REQUIRED:'Недостаточно подтверждённых тренировок.',
 SOCIAL_PREMIUM_REQUIRED:'Для BOX нужен стартовый или оплаченный Premium.'
};
const message=(e:unknown)=>e instanceof RussianClientError&&Object.prototype.hasOwnProperty.call(errors,e.code)?errors[e.code]!:e instanceof Error?e.message:'Не удалось выполнить операцию.';
export function createRussianEconomyClient({uid,sessionId,session,request}:{uid:string;sessionId:string;session:()=>Promise<RussianClientSession|null>;request:RussianTransport}){
 const api=createRussianSessionTransport({session,request});
 const get=async(path:string,signal?:AbortSignal)=>obj(await api.get(uid,sessionId,path,signal));
 const post=async(path:string,body:Record<string,unknown>,signal?:AbortSignal)=>obj(await api.post(uid,sessionId,path,body,signal));
 const checkUser=async(user:UserProfile)=>{if(user.id!==uid)throw Error('Аккаунт изменился.');await api.requireSession(uid,sessionId);};
 async function premium(signal?:AbortSignal):Promise<PremiumState>{
  const r=await get('/premium/state',signal);
  if(!Array.isArray(r.plans)||r.plans.length!==2)throw invalid();
  const plans=r.plans.map(obj),m=plans.find(p=>p.plan==='monthly'),y=plans.find(p=>p.plan==='yearly');
  if(!m||!y||m.days!==30||y.days!==365||m.currency!=='RUB'||y.currency!=='RUB'||!isPremiumPriceRub(m.rubles)||!isPremiumPriceRub(y.rubles)||m.amount!==premiumAmountString(m.rubles)||y.amount!==premiumAmountString(y.rubles))throw invalid();
  const active=bool(r.active),beta=bool(r.betaFree),checkoutAvailable=bool(r.checkoutAvailable);
  if(r.subscriptionPlan!==(active?'premium':'free')||beta&&(!active||checkoutAvailable))throw invalid();
  return {active,beta,premiumUntil:optionalDate(r.premiumUntil),effectiveUntil:optionalDate(r.effectiveUntil),betaEndsAt:date(r.betaEndsAt),monthlyRub:m.rubles as number,yearlyRub:y.rubles as number,pricingRevision:integer(r.pricingRevision,1,Number.MAX_SAFE_INTEGER),checkoutAvailable};
 }
 async function box(signal?:AbortSignal):Promise<BoxState>{
  const r=await get('/rewards/state',signal);
  const raw=r.availableBoxTiers;
  if(raw!==undefined&&(!Array.isArray(raw)||raw.length>3||raw.some(x=>typeof x!=='number'||!tiers.includes(x))||new Set(raw).size!==raw.length))throw invalid();
  const boxEligibleUntil=optionalDate(r.boxEligibleUntil===undefined?r.boxPaidUntil:r.boxEligibleUntil),boxWelcomeUntil=optionalDate(r.boxWelcomeUntil),count=integer(r.totalWorkouts,0,Number.MAX_SAFE_INTEGER);
  const asOf=optionalDate(r.boxAsOf);
  if(asOf&&[boxEligibleUntil,boxWelcomeUntil].some(end=>end&&Date.parse(end)<=Date.parse(asOf)))throw invalid();
  const plan=r.boxGoals===undefined&&r.boxTrialDays===undefined?{goals:tiers,trialDays:30}:parseBoxGoals(r.boxTrialDays,r.boxGoals);
  return {...inventory(r),boxGoals:plan.goals,boxTrialDays:plan.trialDays,boxClockOffsetMs:asOf?Date.parse(asOf)-Date.now():undefined,boxEligibleUntil,boxWelcomeUntil,totalWorkouts:boxEligibleUntil?count:0,boxEnabled:bool(r.boxEnabled),premium:bool(r.premium),launchAt:date(r.launchAt),...(Array.isArray(raw)?{availableBoxTiers:raw as number[]}:{})};
 }
 async function loadCodes(signal?:AbortSignal):Promise<PromoCode[]>{
  const r=await get('/rewards/promos',signal);
  if(!Array.isArray(r.promos)||r.promos.length>10000)throw invalid();
  const result=r.promos.map(p=>parsePromo(p,uid));
  if(new Set(result.map(p=>p.code)).size!==result.length)throw invalid();return result;
 }
 return {
  scopeKey:'supabase:'+uid+':'+sessionId,premium,box,loadCodes,
  async prepareCheckout(plan:'monthly'|'yearly',amountRub:number,pricingRevision:number,requestId:string,signal?:AbortSignal){
   const input=checkoutRequest({product:'premium',plan,amountRub,pricingRevision,requestId}),p=await premium(signal);
   if(!p.checkoutAvailable||p.beta)throw Error('Оплата пока недоступна.');
   if(p.pricingRevision!==pricingRevision||(plan==='monthly'?p.monthlyRub:p.yearlyRub)!==amountRub)throw Error('Тариф изменился. Обновите данные.');
   const result=checkoutHandoff(await post('/checkout/start',input,signal),input);
   await api.requireSession(uid,sessionId);if(signal?.aborted)throw new DOMException('Запрос отменён','AbortError');return result;
  },
  async snapshot(signal?:AbortSignal){
   const [p,b]=await Promise.all([premium(signal),box(signal)]);
   await api.requireSession(uid,sessionId);
   if(signal?.aborted)throw new DOMException('Запрос отменён','AbortError');
   if(p.active!==b.premium||p.beta&&b.boxEnabled||p.betaEndsAt!==b.launchAt)throw Error('Статус изменился. Обновите профиль.');
   return {premium:p,box:b};
  },
  async updateFulfillment(input:{id:string;revision:number;action:'reported'|'received';reason?:BoxFulfillmentReason},signal?:AbortSignal){
   try{
    if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(input.id)||!['received','reported'].includes(input.action)||input.action==='reported'&&!isFulfillmentReason(input.reason)||input.action==='received'&&input.reason!==undefined)throw invalid();
    const r=await post('/rewards/fulfillment',{id:input.id,revision:integer(input.revision,0,2147483646),action:input.action,...(input.reason?{reason:input.reason}:{})},signal);
    if(r.id!==input.id)throw invalid();
    const fulfillment=parseBoxFulfillment(r.fulfillment);
    if(fulfillment.revision!==input.revision+1||fulfillment.actor!=='owner'||fulfillment.status!==(input.action==='reported'?'needs_help':'received')||fulfillment.reason!==(input.reason??null))throw invalid();
    return {id:input.id,fulfillment,changed:bool(r.changed)};
   }catch(e){throw Error(message(e));}
  },
  async updateUsage(input:{id:string;fulfillmentRevision:number;revision:number;confirmed:boolean},signal?:AbortSignal){
   try{
    if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(input.id)||typeof input.confirmed!=='boolean')throw invalid();
    const r=await post('/rewards/usage',{id:input.id,fulfillmentRevision:integer(input.fulfillmentRevision,1,2147483646),revision:integer(input.revision,0,2147483646),confirmed:input.confirmed},signal);
    const usage=parseBoxUsage(r.usage);
    if(r.id!==input.id||r.fulfillmentRevision!==input.fulfillmentRevision||usage.revision!==input.revision+1||usage.confirmed!==input.confirmed)throw invalid();
    return {id:input.id,usage,changed:bool(r.changed)};
   }catch(e){throw Error(message(e));}
  },
  async redeemOwn(rawCode:string,signal?:AbortSignal){
   try{
    const normalized=code(rawCode.trim().toUpperCase()),p=await premium(signal);
    if(p.beta)throw Error(errors.SOCIAL_REWARD_NOT_AVAILABLE);
    const r=await post('/rewards/redeem',{code:normalized},signal);
    if(r.code!==normalized)throw invalid();
    return {code:normalized,premiumUntil:date(r.premiumUntil),days:integer(r.days,1,365),title:text(r.title,160)};
   }catch(e){throw Error(message(e));}
  },
  async openOwn(tierIndex:number,signal?:AbortSignal){
   try{
    const tier=tiers[tierIndex];if(!Number.isInteger(tierIndex)||!tier)throw invalid();
    const b=await box(signal);
    if(!b.boxEnabled||!b.boxEligibleUntil||!b.premium||b.claimedBoxTiers.includes(tier)||b.totalWorkouts<b.boxGoals[tierIndex]!)throw Error('BOX недоступен. Обновите профиль.');
    const r=await post('/rewards/box',{tierIndex},signal),inv=inventory(r),wonItem=reward(r.reward);
    if(!inv.claimedBoxTiers.includes(tier)||!inv.rewardItems.some(x=>x.id===wonItem.id)||r.alreadyClaimed!==false)throw invalid();
    const promo=r.promo==null?undefined:parsePromo(r.promo,uid);
    if((wonItem.category==='premium')!==!!promo||promo&&promo.source!=='box')throw invalid();
    return {...inv,wonItem,promo,workouts:b.boxGoals[tierIndex]!};
   }catch(e){throw Error(message(e));}
  },
  async redeem(user:UserProfile,rawCode:string):Promise<RedeemResult>{
   try{
    await checkUser(user);const normalized=rawCode.trim().toUpperCase();
    if(!normalized)return {ok:false,error:'Введите промокод'};
    const p=await premium();if(p.beta)return {ok:false,error:errors.SOCIAL_REWARD_NOT_AVAILABLE};
    const r=await post('/rewards/redeem',{code:code(normalized)});
    if(r.code!==normalized)throw invalid();
    const until=date(r.premiumUntil),days=integer(r.days,1,365),title=text(r.title,160);
    await checkUser(user);
    return {ok:true,days,title,user:{...user,subscriptionPlan:'premium',premiumUntil:until,rewardPremiumEndsAt:until,redeemedPromoCodes:[...new Set([...(user.redeemedPromoCodes||[]),normalized])]}};
   }catch(e){return {ok:false,error:message(e)};}
  },
  async openReward(user:UserProfile,tierIndex:number):Promise<{updatedUser:UserProfile;wonItem:RewardItem;error?:string;promo?:PromoCode}>{
   try{
    await checkUser(user);const tier=tiers[tierIndex];
    if(!Number.isInteger(tierIndex)||!tier)throw invalid();
    const b=await box();if(!b.boxEnabled||!b.boxEligibleUntil||!b.premium||b.claimedBoxTiers.includes(tier)||b.totalWorkouts<b.boxGoals[tierIndex]!)throw Error('BOX недоступен. Обновите профиль.');
    const r=await post('/rewards/box',{tierIndex}),inv=inventory(r),wonItem=reward(r.reward);
    if(!inv.claimedBoxTiers.includes(tier)||!inv.rewardItems.some(x=>x.id===wonItem.id)||r.alreadyClaimed!==false)throw invalid();
    const promo=r.promo==null?undefined:parsePromo(r.promo,uid);
    if((wonItem.category==='premium')!==!!promo||promo&&promo.source!=='box')throw invalid();
    await checkUser(user);
    return {updatedUser:{...user,...inv,totalWorkouts:b.totalWorkouts},wonItem,promo};
   }catch(e){return {updatedUser:user,wonItem:{} as RewardItem,error:message(e)};}
  }
 };
}
export type RussianEconomyClient=ReturnType<typeof createRussianEconomyClient>;
