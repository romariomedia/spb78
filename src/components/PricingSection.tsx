import { isBetaActive, BETA_END } from '../lib/release';
import { useRef,useState } from 'react';
import { Check, X, ArrowRight, CalendarDays, ShieldCheck } from 'lucide-react';
import type { UserProfile } from '../lib/types';
import { premiumDaysLeft, isPremiumActive } from '../services/promo';
import { triggerHapticImpact } from '../services/native';
import { createPremiumPayment, redirectToPayment } from '../services/payments';
import { PremiumBrand } from './EliteProfile';

/** Regular tariffs from the existing payment policy after open season. */
export const PRICING={monthly:{regular:990,days:30,label:'Месяц'},yearly:{regular:9900,days:365,label:'Год'}};
const defaultPayment=async(plan:'monthly'|'yearly')=>{const payment=await createPremiumPayment(plan);redirectToPayment(payment.confirmationUrl);};
interface Props{user:UserProfile;boxEnabled?:boolean;startPayment?:typeof defaultPayment}
const FEATURES=[{label:'Поиск напарников и карта СПб',free:true},{label:'Запись на тренировки',free:true},{label:'Ежедневные медали за вход',free:true},{label:'Создание тренировок',free:false},{label:'Переписка после совпадения, дружба и групповые чаты',free:false},{label:'Публикации после подтверждения профиля',free:false},{label:'Дополнительные темы оформления',free:false}];
export function PricingSection({user,boxEnabled=true,startPayment=defaultPayment}:Props){
 const [plan,setPlan]=useState<'monthly'|'yearly'>('yearly'),[processing,setProcessing]=useState(false),[error,setError]=useState('');
 const busy=useRef(false);
 const beta=isBetaActive(),active=isPremiumActive(user),days=beta?Math.max(0,Math.ceil((BETA_END-Date.now())/86400000)):premiumDaysLeft(user);
 const selected=PRICING[plan],features=[...FEATURES,...(boxEnabled?[{label:'SportBuddy BOX после запуска и выполнения условий',free:false}]:[])];
 const subscribe=async()=>{
   if(busy.current||isBetaActive())return;
   busy.current=true;setProcessing(true);setError('');triggerHapticImpact('medium');
   try{await startPayment(plan);}
   catch(e){setError(e instanceof Error?e.message:'Не удалось начать оплату.');busy.current=false;setProcessing(false);}
 };
 return <div className="sb-premium-page">
   <PremiumBrand beta={beta} active={active} days={days}/>
   {beta&&<div className="sb-elite-card sb-premium-beta"><CalendarDays size={24}/><div><h3>ОТКРЫТЫЙ СЕЗОН 2026</h3><p>Текущий доступ бесплатный. Подарочные промокоды сохраняются и активируются с 1 января 2027 года. BOX во время тестирования не выдаются.</p></div></div>}
   <section className="sb-elite-card sb-premium-plans"><h3 className="sb-elite-heading">{beta?'ТАРИФЫ С 1 ЯНВАРЯ':'ВЫБРАТЬ ТАРИФ'}</h3><p>{beta?'Плановые обычные тарифы. Сейчас платежи не принимаются.':'Оплата только после подтверждения выбранного тарифа.'}</p><div className="sb-premium-plan-grid">{(['monthly','yearly'] as const).map(id=>{const p=PRICING[id];return <button key={id} type="button" aria-pressed={plan===id} disabled={processing} onClick={()=>{triggerHapticImpact('light');setPlan(id);}}><span>{p.label}</span><strong>{p.regular.toLocaleString('ru-RU')} ₽</strong><small>{p.days} дней{id==='yearly'?' · ≈ '+Math.round(p.regular/12).toLocaleString('ru-RU')+' ₽/мес':''}</small></button>})}</div>{plan==='yearly'&&<p className="sb-premium-saving">Экономия за год: {(PRICING.monthly.regular*12-PRICING.yearly.regular).toLocaleString('ru-RU')} ₽</p>}
    {beta?<p className="sb-premium-payment-note"><ShieldCheck size={19}/> Premium уже открыт. Без оплаты и автоматического продления.</p>:<><button type="button" className="sb-elite-action sb-premium-cta" onClick={()=>void subscribe()} disabled={processing}>{processing?'Переход к ЮKassa…':(active?'Продлить':'Оформить')+' за '+selected.regular.toLocaleString('ru-RU')+' ₽'}<ArrowRight size={18}/></button><p className="sb-premium-payment-note"><ShieldCheck size={19}/> Оплата через ЮKassa. Активация только после подтверждения платежа сервером.</p></>}
    {error&&<p role="alert" className="sb-premium-error">{error}</p>}
   </section>
   <section className="sb-elite-card sb-premium-compare"><h3 className="sb-elite-heading">ВОЗМОЖНОСТИ</h3><p>{beta?'Обычные тарифы после открытого сезона':'Сравнение тарифов'}</p><div className="sb-premium-table"><div><span>Функция</span><span>Free</span><span>Premium</span></div>{features.map(f=><div key={f.label}><span>{f.label}</span><span aria-label={f.free?'Доступно':'Недоступно'}>{f.free?<Check size={16}/>:<X size={16} className="is-no"/>}</span><span aria-label="Доступно"><Check size={16}/></span></div>)}</div></section>
 </div>;
}
