import { isBetaActive, BETA_END } from '../lib/release';
import { useCallback,useEffect,useRef,useState } from 'react';
import { Check, X, ArrowRight, CalendarDays, ShieldCheck } from 'lucide-react';
import type { UserProfile } from '../lib/types';
import { premiumDaysLeft, isPremiumActive } from '../services/promo';
import { triggerHapticImpact } from '../services/native';
import {createPremiumPayment,redirectToPayment,loadPremiumPricing} from '../services/payments';
import {PremiumBrand} from './EliteProfile';
import {quotePremiumPrice,validPremiumPrices,type PremiumPrices,type PremiumPlan} from '../../shared/premium-pricing.js';

const DETAILS={monthly:{days:30,label:'Месяц'},yearly:{days:365,label:'Год'}} as const;
const defaultPayment=async(plan:PremiumPlan,expectedPriceRub:number)=>{
 const payment=await createPremiumPayment(plan,expectedPriceRub);
 redirectToPayment(payment.confirmationUrl);
};
interface Props{user:UserProfile;boxEnabled?:boolean;startPayment?:typeof defaultPayment;loadPrices?:typeof loadPremiumPricing}
const FEATURES=[{label:'Поиск напарников и карта СПб',free:true},{label:'Запись на тренировки',free:true},{label:'Ежедневные медали за вход',free:true},{label:'Создание тренировок',free:false},{label:'Переписка после совпадения, дружба и групповые чаты',free:false},{label:'Публикации после подтверждения профиля',free:false},{label:'Дополнительные темы оформления',free:false}];
const rub=(amount:number)=>amount.toLocaleString('ru-RU')+' ₽';
export function PricingSection({user,boxEnabled=true,startPayment=defaultPayment,loadPrices=loadPremiumPricing}:Props){
 const [plan,setPlan]=useState<PremiumPlan>('yearly'),[processing,setProcessing]=useState(false),[error,setError]=useState('');
 const [prices,setPrices]=useState<PremiumPrices|null>(null),[priceLoading,setPriceLoading]=useState(true),[priceError,setPriceError]=useState('');
 const busy=useRef(false),priceGeneration=useRef(0);
 const reload=useCallback(async()=>{
  const generation=++priceGeneration.current;setPriceLoading(true);
  try{const result=await loadPrices();if(!validPremiumPrices(result))throw Error('Недоступны актуальные тарифы.');
   if(generation===priceGeneration.current){setPrices(result);setPriceError('');}
  }catch{if(generation===priceGeneration.current){setPrices(null);setPriceError('Не удалось загрузить актуальные цены. Оплата недоступна.');}}
  finally{if(generation===priceGeneration.current)setPriceLoading(false);}
 },[loadPrices]);
 useEffect(()=>{
  void reload();
  const focus=()=>{if(!document.hidden)void reload();};
  const timer=window.setInterval(focus,30000);window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);
  return()=>{priceGeneration.current++;window.clearInterval(timer);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);};
 },[reload]);
 const beta=isBetaActive(),active=isPremiumActive(user),days=beta?Math.max(0,Math.ceil((BETA_END-Date.now())/86400000)):premiumDaysLeft(user);
 const selected=quotePremiumPrice(prices,plan),saving=prices?prices.monthlyRub*12-prices.yearlyRub:0;
 const features=[...FEATURES,...(boxEnabled?[{label:'SportBuddy BOX после запуска и выполнения условий',free:false}]:[])];
 const subscribe=async()=>{
  if(busy.current||isBetaActive()||selected===null||priceLoading)return;
  busy.current=true;setProcessing(true);setError('');triggerHapticImpact('medium');
  try{await startPayment(plan,selected);}
  catch(e){
   setError(e instanceof Error?e.message:'Не удалось начать оплату.');
   if((e as {code?:string})?.code==='PRICE_CHANGED'||(e as {status?:number})?.status===409)void reload();
   busy.current=false;setProcessing(false);
  }
 };
 return <div className="sb-premium-page">
  <PremiumBrand beta={beta} active={active} days={days}/>
  {beta&&<div className="sb-elite-card sb-premium-beta"><CalendarDays size={24}/><div><h3>ОТКРЫТЫЙ СЕЗОН 2026</h3><p>Текущий доступ бесплатный. Подарочные промокоды сохраняются и активируются с 1 января 2027 года. BOX во время тестирования не выдаются.</p></div></div>}
  <section className="sb-elite-card sb-premium-plans">
   <h3 className="sb-elite-heading">{beta?'ТАРИФЫ С 1 ЯНВАРЯ':'ВЫБРАТЬ ТАРИФ'}</h3>
   <p>{beta?'Плановые обычные тарифы. Сейчас платежи не принимаются.':'Оплата только после подтверждения выбранного тарифа.'}</p>
   <div className="sb-premium-plan-grid">{(['monthly','yearly'] as const).map(id=>{
    const p=DETAILS[id],price=quotePremiumPrice(prices,id);
    return <button key={id} type="button" aria-pressed={plan===id} disabled={processing} onClick={()=>{triggerHapticImpact('light');setPlan(id);setError('');}}>
     <span>{p.label}</span><strong>{price===null?'—':rub(price)}</strong><small>{p.days} дней{id==='yearly'&&price!==null?' · ≈ '+rub(Math.round(price/12))+'/мес':''}</small>
    </button>
   })}</div>
   {plan==='yearly'&&prices&&saving>0&&<p className="sb-premium-saving">Экономия за год: {rub(saving)} по сравнению с 12 месячными оплатами.</p>}
   {priceLoading&&<p role="status" className="sb-elite-muted text-sm">Проверяем актуальные тарифы…</p>}
   {!!priceError&&<p role="alert" className="sb-premium-error">{priceError} <button type="button" onClick={()=>void reload()} disabled={priceLoading} className="underline font-bold">Повторить</button></p>}
   {beta?<p className="sb-premium-payment-note"><ShieldCheck size={19}/> Premium уже открыт. Без оплаты и автоматического продления.</p>:<>
    <button type="button" className="sb-elite-action sb-premium-cta" onClick={()=>void subscribe()} disabled={processing||priceLoading||selected===null}>
     {processing?'Переход к ЮKassa…':selected===null?'Цена недоступна':(active?'Продлить':'Оформить')+' за '+rub(selected)}<ArrowRight size={18}/>
    </button>
    <p className="sb-premium-payment-note"><ShieldCheck size={19}/> Оплата через ЮKassa. Активация только после подтверждения платежа сервером.</p>
   </>}
   {error&&<p role="alert" className="sb-premium-error">{error}</p>}
  </section>
  <section className="sb-elite-card sb-premium-compare"><h3 className="sb-elite-heading">ВОЗМОЖНОСТИ</h3><p>{beta?'Обычные тарифы после открытого сезона':'Сравнение тарифов'}</p><div className="sb-premium-table"><div><span>Функция</span><span>Free</span><span>Premium</span></div>{features.map(f=><div key={f.label}><span>{f.label}</span><span aria-label={f.free?'Доступно':'Недоступно'}>{f.free?<Check size={16}/>:<X size={16} className="is-no"/>}</span><span aria-label="Доступно"><Check size={16}/></span></div>)}</div></section>
 </div>;
}
