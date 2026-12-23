import {BUSINESS_FREE_UNTIL} from '../shared/business-pilot.js';
export const BUSINESS_SUBJECT_TYPES = Object.freeze(['trainer','venue','massage']);
export const COMMERCIAL_LAUNCH_AT = BUSINESS_FREE_UNTIL;

export const DEFAULT_BILLING_CONFIG = Object.freeze({
  enabled: false,
  commercialLaunchAt: COMMERCIAL_LAUNCH_AT,
  plans: {
    trainer: { label:'Персональный тренер', monthlyRub:500, yearlyRub:5000 },
    venue: { label:'Спортивная площадка / студия', monthlyRub:1000, yearlyRub:10000 },
    massage: { label:'Массаж / wellness', monthlyRub:1500, yearlyRub:15000 }
  },
  promotions: {
    trainer: { label:'Продвижение тренера', days:7, priceRub:299 },
    venue: { label:'Продвижение площадки', days:7, priceRub:599 },
    massage: { label:'Продвижение wellness', days:7, priceRub:799 }
  }
});

const clean = (value,max=300) => typeof value === 'string' ? value.trim().slice(0,max) : '';
const integer = (value,min,max,fallback) => {
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : fallback;
};
const millis = value => {
  const raw = value?.toDate ? value.toDate().getTime() : Date.parse(String(value || ''));
  return Number.isFinite(raw) ? raw : 0;
};
const iso = value => {
  const raw = millis(value);
  return raw ? new Date(raw).toISOString() : '';
};

export function validBusinessSubjectType(value){
  return typeof value === 'string' && BUSINESS_SUBJECT_TYPES.includes(value);
}
export function validBusinessSubjectId(value){
  return typeof value === 'string' && /^[a-zA-Z0-9_:-]{1,180}$/.test(value) && !value.includes('/');
}
export function businessSubscriptionId(subjectType,subjectId){
  if(!validBusinessSubjectType(subjectType) || !validBusinessSubjectId(subjectId)) throw Object.assign(new Error('Некорректная коммерческая услуга.'),{status:400});
  return `${subjectType}:${subjectId}`;
}
export function sanitizeBillingConfig(input={},previous=DEFAULT_BILLING_CONFIG){
  const sourcePlans=input.plans||{};
  const sourcePromotions=input.promotions||{};
  const nextPlans={},nextPromotions={};
  for(const type of BUSINESS_SUBJECT_TYPES){
    const base=previous.plans?.[type]||DEFAULT_BILLING_CONFIG.plans[type];
    const source=sourcePlans[type]||{};
    nextPlans[type]={
      label:DEFAULT_BILLING_CONFIG.plans[type].label,
      monthlyRub:integer(source.monthlyRub,0,1_000_000,base.monthlyRub),
      yearlyRub:integer(source.yearlyRub,0,10_000_000,base.yearlyRub)
    };
    const promotionBase=previous.promotions?.[type]||DEFAULT_BILLING_CONFIG.promotions[type];
    const promotionSource=sourcePromotions[type]||{};
    nextPromotions[type]={
      label:DEFAULT_BILLING_CONFIG.promotions[type].label,
      days:7,
      priceRub:integer(promotionSource.priceRub,0,1_000_000,promotionBase.priceRub)
    };
  }
  return {
    enabled:input.enabled===true,
    // Commercial charging is intentionally pinned to the 2027 launch.
    commercialLaunchAt:COMMERCIAL_LAUNCH_AT,
    plans:nextPlans,
    promotions:nextPromotions
  };
}
export async function getBillingConfig(db){
  const snap=await db.collection('billingConfig').doc('main').get();
  return sanitizeBillingConfig(snap.exists?snap.data():DEFAULT_BILLING_CONFIG,DEFAULT_BILLING_CONFIG);
}
export function billingIsOpen(config,now=Date.now()){
  return config?.enabled===true && now>=Date.parse(COMMERCIAL_LAUNCH_AT);
}
export function planFor(config,subjectType,interval){
  if(!validBusinessSubjectType(subjectType))return null;
  const plan=config?.plans?.[subjectType];
  if(!plan)return null;
  if(interval==='monthly')return {interval,months:1,amountRub:plan.monthlyRub,label:plan.label};
  if(interval==='yearly')return {interval,months:12,amountRub:plan.yearlyRub,label:plan.label};
  return null;
}
export function promotionFor(config,subjectType){
  if(!validBusinessSubjectType(subjectType))return null;
  const promotion=config?.promotions?.[subjectType];
  if(!promotion)return null;
  return {days:7,amountRub:promotion.priceRub,label:promotion.label};
}
export function addCalendarMonths(value,months){
  const date=new Date(value);
  const day=date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth()+months);
  const lastDay=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
  date.setUTCDate(Math.min(day,lastDay));
  return date;
}
export function effectiveBusinessUntil(subscription={},extraUntil=''){
  return Math.max(millis(subscription.activeUntil),millis(extraUntil));
}
export function publicBusinessSubscription(subscription={},extraUntil='',now=Date.now()){
  const effective=effectiveBusinessUntil(subscription,extraUntil);
  const adminPaused=subscription.adminPaused===true;
  return {
    subjectType:clean(subscription.subjectType,30),
    subjectId:clean(subscription.subjectId,180),
    subjectLabel:clean(subscription.subjectLabel,180),
    ownerUserId:clean(subscription.ownerUserId,180),
    activeUntil:effective?new Date(effective).toISOString():'',
    paidUntil:iso(subscription.paidUntil),
    complimentaryUntil:iso(subscription.complimentaryUntil),
    promotedUntil:iso(subscription.promotedUntil),
    isPromoted:!adminPaused&&millis(subscription.promotedUntil)>now,
    adminPaused,
    adminPausedAt:iso(subscription.adminPausedAt),
    adminPausedReason:clean(subscription.adminPausedReason,300),
    status:adminPaused?'paused':effective>now?'active':'inactive',
    lastPaymentAt:iso(subscription.lastPaymentAt),
    lastGrantedAt:iso(subscription.lastGrantedAt),
    lastPromotionPaymentAt:iso(subscription.lastPromotionPaymentAt)
  };
}
export async function resolveBusinessSubject(db,subjectType,subjectId){
  businessSubscriptionId(subjectType,subjectId);
  if(subjectType==='trainer'){
    const snap=await db.collection('users').doc(subjectId).get();
    if(!snap.exists)throw Object.assign(new Error('Профиль тренера не найден.'),{status:404});
    const data=snap.data()||{};
    if(data.personalTrainer?.enabled!==true)throw Object.assign(new Error('Сначала включите профиль персонального тренера.'),{status:409});
    return {subjectType,subjectId,label:clean(data.name,120)||'Персональный тренер',defaultOwnerUserId:subjectId,eligibleForPaidListing:data.personalTrainer?.status==='verified'};
  }
  const collection=subjectType==='venue'?'venues':'massageServices';
  const snap=await db.collection(collection).doc(subjectId).get();
  if(!snap.exists)throw Object.assign(new Error(subjectType==='venue'?'Площадка не найдена.':'Объявление массажа не найдено.'),{status:404});
  const data=snap.data()||{};
  if(data.archived===true)throw Object.assign(new Error('Объект архивирован.'),{status:409});
  return {subjectType,subjectId,label:clean(data.name,160)||DEFAULT_BILLING_CONFIG.plans[subjectType].label,defaultOwnerUserId:''};
}
export async function foundingCoachUntil(db,subjectType,subjectId){
  if(subjectType!=='trainer')return '';
  const snap=await db.collection('userAdmin').doc(subjectId).get();
  if(!snap.exists||snap.data()?.foundingCoach!==true)return '';
  return iso(snap.data()?.foundingCoachFreeUntil);
}
export async function businessListingStates(db,subjectType,subjectIds,config=null,now=Date.now()){
  const effectiveConfig=config||await getBillingConfig(db);
  const ids=[...new Set((subjectIds||[]).filter(validBusinessSubjectId))];
  const result=new Map();
  if(ids.length===0)return result;
  const commercialOpen=billingIsOpen(effectiveConfig,now);
  const subscriptions=await db.collection('businessSubscriptions').where('subjectType','==',subjectType).limit(1000).get();
  const byId=new Map(subscriptions.docs.map(doc=>[String(doc.data()?.subjectId||''),doc.data()||{}]));
  const founding=new Map();
  if(subjectType==='trainer'&&commercialOpen){
    const admins=await db.collection('userAdmin').where('foundingCoach','==',true).limit(1000).get();
    for(const doc of admins.docs)founding.set(doc.id,iso(doc.data()?.foundingCoachFreeUntil));
  }
  for(const id of ids){
    const subscription=byId.get(id);
    const freeUntil=founding.get(id)||'';
    const paused=subscription?.adminPaused===true;
    let allowed;
    if(paused)allowed=false;
    else if(!commercialOpen)allowed=true;
    else if(!subscription)allowed=subjectType!=='trainer'||millis(freeUntil)>now;
    else if(subjectType!=='trainer'&&!clean(subscription.ownerUserId,180))allowed=true;
    else allowed=effectiveBusinessUntil(subscription,freeUntil)>now;
    const promotedUntil=subscription?iso(subscription.promotedUntil):'';
    result.set(id,{allowed,isPromoted:allowed&&millis(promotedUntil)>now,promotedUntil});
  }
  return result;
}
export async function hasBusinessAccess(db,subjectType,subjectId,config=null,now=Date.now()){
  const states=await businessListingStates(db,subjectType,[subjectId],config,now);
  return states.get(subjectId)?.allowed===true;
}
export function businessPaymentMatches(remote,expected,paymentId){
  return remote?.id===paymentId && remote?.status==='succeeded' && remote?.paid===true
    && (remote?.test!==true || process.env.YOOKASSA_ALLOW_TEST_PAYMENTS==='true')
    && expected?.product==='business_subscription'
    && remote?.metadata?.product==='sportbuddy78_business_subscription'
    && remote?.metadata?.userId===expected.ownerUserId
    && remote?.metadata?.subjectType===expected.subjectType
    && remote?.metadata?.subjectId===expected.subjectId
    && remote?.metadata?.interval===expected.interval
    && String(remote?.metadata?.months)===String(expected.months)
    && Number.isInteger(expected.months) && expected.months>0 && expected.months<=12
    && String(remote?.amount?.value)===String(expected.amount)
    && remote?.amount?.currency==='RUB' && expected.currency==='RUB';
}


export function businessPromotionPaymentMatches(remote,expected,paymentId){
  return remote?.id===paymentId && remote?.status==='succeeded' && remote?.paid===true
    && (remote?.test!==true || process.env.YOOKASSA_ALLOW_TEST_PAYMENTS==='true')
    && expected?.product==='business_promotion'
    && remote?.metadata?.product==='sportbuddy78_business_promotion'
    && remote?.metadata?.userId===expected.ownerUserId
    && remote?.metadata?.subjectType===expected.subjectType
    && remote?.metadata?.subjectId===expected.subjectId
    && String(remote?.metadata?.days)===String(expected.days)
    && Number.isInteger(expected.days) && expected.days===7
    && String(remote?.amount?.value)===String(expected.amount)
    && remote?.amount?.currency==='RUB' && expected.currency==='RUB';
}
