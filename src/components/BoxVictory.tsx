import {useEffect,useState} from 'react';
import {useReducedMotion} from 'framer-motion';
import {Award,ChevronRight,ShieldCheck,Trophy} from 'lucide-react';
import {RewardArtwork} from './EliteProfile';
import type {RewardItem,PromoCode} from '../lib/types';
import './BoxVictory.css';

const art=(item:RewardItem)=>item.category==='ticket'?'tickets':item.category==='gear'?'gear':item.category==='premium'?'premium':item.category==='certificate'?'certificate':'discount';
const category=(item:RewardItem)=>({ticket:'Спортивный билет',gear:'Экипировка',premium:'Дни Premium',coupon:'Партнёрская скидка',certificate:'Сертификат'}[item.category]);

/** Presentation only: render exclusively after the server has committed the reward.
 * No prize choice, random outcomes, network requests or charge are made here. */
export function BoxVictory({item,workouts,promo}:{item:RewardItem;workouts:number;promo?:PromoCode}){
 const reduced=useReducedMotion();
 const [phase,setPhase]=useState(0);
 const revealed=phase>=3||!!reduced;
 useEffect(()=>{
  if(reduced){setPhase(3);return;}
  const timers=[setTimeout(()=>setPhase(old=>Math.max(old,1)),1050),setTimeout(()=>setPhase(old=>Math.max(old,2)),2550),setTimeout(()=>setPhase(old=>Math.max(old,3)),4200)];
  return()=>timers.forEach(clearTimeout);
 },[reduced]);
 const tier=workouts===7?'01':workouts===14?'02':'03';
 return <div className="sb-box-victory" data-phase={revealed?'reveal':phase===0?'milestone':phase===1?'podium':'opening'}>
  <div className="sb-victory-stage" aria-hidden="true">
   <div className="sb-victory-stadium"/><div className="sb-victory-track"/><div className="sb-victory-rays"/>
   <div className="sb-victory-brand"><img src="/elite/s78-original.png" alt=""/><span>SPORTBUDDY<span>78</span></span></div>
   {revealed?<div className="sb-victory-reveal"><Trophy size={30}/><RewardArtwork kind={art(item)} branded={item.category==='gear'}/><strong>НАГРАДА ЗАСЛУЖЕНА</strong><small className="sb-victory-art-note">Иллюстрация категории</small></div>:phase===0?<div className="sb-victory-milestone"><Award size={38}/><strong>{workouts}</strong><span>ПОДТВЕРЖДЁННЫХ ТРЕНИРОВОК</span><b>РУБЕЖ ПРОЙДЕН</b></div>:<div className={'sb-victory-podium'+(phase===2?' is-opening':'')}><div className="sb-victory-orbit"/><RewardArtwork kind="box" branded/><div className="sb-victory-plinth"/><strong>BOX {tier}</strong><span>{phase===1?'ТВОЯ РАБОТА. ТВОЙ РЕЗУЛЬТАТ.':'ЗАСЛУЖЕННАЯ НАГРАДА'}</span></div>}
   <div className="sb-victory-brand-bottom">КЛУБНАЯ ПРОГРАММА PREMIUM</div>
  </div>
  {!revealed?<div className="sb-victory-controls"><p role="status">Награда подтверждена сервером. Идёт церемония открытия.</p><button className="sb-profile-outline" type="button" onClick={()=>setPhase(3)}>Пропустить анимацию <ChevronRight size={17}/></button></div>:<section className="sb-victory-result" aria-live="polite">
   <span className="sb-victory-category">{category(item)}</span><h2>{item.title}</h2><p>{item.description}</p>
   <div className="sb-victory-terms">{item.provider&&<p><strong>Предоставляет:</strong> {item.provider}</p>}<p><strong>Место получения:</strong> {item.location}</p>{item.redemptionInstructions&&<p><strong>Как получить:</strong> {item.redemptionInstructions}</p>}{item.validUntil&&<p><strong>Получить до:</strong> {new Date(item.validUntil).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} МСК</p>}</div>
   {item.code&&<div className="sb-victory-code"><small>Внутренний код получения BOX</small><strong>{item.code}</strong></div>}
   {promo&&<div className="sb-victory-code"><small>Промокод на {promo.days} дней Premium</small><strong>{promo.code}</strong></div>}
   <p className="sb-victory-saved"><ShieldCheck size={18}/> Награда сохранена в разделе «Мои награды».</p>
  </section>}
 </div>;
}
