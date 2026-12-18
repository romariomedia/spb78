import {benefitLabel} from '../lib/boxReview';
import {useEffect,useRef,useState} from 'react';
import {useReducedMotion} from 'framer-motion';
import {Award,ChevronRight,ShieldCheck,Trophy,Volume2,VolumeX} from 'lucide-react';
import {RewardArtwork} from './EliteProfile';
import {BOX_CEREMONY,createBoxCeremonySound,type BoxCeremonySound} from '../lib/boxCeremonyAudio';
import type {RewardItem,PromoCode} from '../lib/types';
import './BoxVictory.css';

const art=(item:RewardItem)=>item.category==='ticket'?'tickets':item.category==='gear'?'gear':item.category==='premium'?'premium':item.category==='certificate'?'certificate':'discount';
const category=(item:RewardItem)=>({ticket:'Спортивный билет',gear:'Экипировка',premium:'Дни Premium',coupon:'Партнёрская скидка',certificate:'Сертификат'}[item.category]);

function CeremonialBox({opening}:{opening:boolean}){
 return <div className={'sb-cinema-box-scene'+(opening?' is-opening':'')} aria-hidden="true">
  <div className="sb-cinema-orbit"/><div className="sb-cinema-plinth"/><div className="sb-cinema-shadow"/>
  <div className="sb-cinema-box">
   <div className="sb-cinema-interior"/>
   <div className="sb-cinema-face sb-cinema-front"><img src="/elite/s78-original.png" alt=""/><span>SPORTBUDDY<span>78</span></span></div>
   <div className="sb-cinema-face sb-cinema-side"/><div className="sb-cinema-face sb-cinema-back"/>
   <div className="sb-cinema-lid"><div className="sb-cinema-lid-top"/><div className="sb-cinema-lid-front"/><div className="sb-cinema-lid-side"/></div>
   <div className="sb-cinema-core"/>
  </div>
  <div className="sb-cinema-sparkles">{Array.from({length:8},(_,index)=><i key={index}/>)}</div>
 </div>;
}

/** Presentation only: render exclusively after the server has committed the reward.
 * No prize choice, random outcomes, network requests or charge are made here. */
export function BoxVictory({item,workouts,promo}:{item:RewardItem;workouts:number;promo?:PromoCode}){
 const reduced=useReducedMotion();
 const [phase,setPhase]=useState(0),[sound,setSound]=useState<'off'|'starting'|'on'|'unavailable'>('off');
 const started=useRef(0),audio=useRef<BoxCeremonySound|null>(null);
 const revealed=phase>=3||!!reduced;
 function stopSound(){audio.current?.stop();audio.current=null;setSound('off');}
 function skip(){stopSound();setPhase(3);}
 async function toggleSound(){
  if(audio.current){stopSound();return;}
  if(revealed||reduced)return;
  const playback=createBoxCeremonySound(()=>performance.now()-started.current);
  if(!playback){setSound('unavailable');return;}
  audio.current=playback;setSound('starting');
  const ready=await playback.ready;
  if(audio.current!==playback)return;
  if(ready){setSound('on');}
  else{audio.current=null;setSound('unavailable');}
 }
 useEffect(()=>{
  started.current=performance.now();
  if(reduced){audio.current?.stop();audio.current=null;setPhase(3);setSound('off');return;}
  const timers=[
   setTimeout(()=>setPhase(old=>Math.max(old,1)),BOX_CEREMONY.podium),
   setTimeout(()=>setPhase(old=>Math.max(old,2)),BOX_CEREMONY.opening),
   setTimeout(()=>setPhase(old=>Math.max(old,3)),BOX_CEREMONY.reveal),
   setTimeout(()=>{audio.current?.stop();audio.current=null;setSound('off');},BOX_CEREMONY.end)
  ];
  const onVisibility=()=>{if(document.hidden){audio.current?.stop();audio.current=null;setSound('off');setPhase(3);}};
  document.addEventListener('visibilitychange',onVisibility);
  return()=>{timers.forEach(clearTimeout);document.removeEventListener('visibilitychange',onVisibility);audio.current?.stop();audio.current=null;};
 },[reduced]);
 const tier=workouts===7?'01':workouts===14?'02':'03';
 return <div className="sb-box-victory" data-phase={revealed?'reveal':phase===0?'milestone':phase===1?'podium':'opening'}>
  <div className="sb-victory-stage" aria-hidden="true">
   <div className="sb-victory-stadium"/><div className="sb-victory-track"/><div className="sb-victory-rays"/><div className="sb-cinema-arena-lights"/><div className="sb-cinema-vignette"/>
   <div className="sb-victory-brand"><img src="/elite/s78-original.png" alt=""/><span>SPORTBUDDY<span>78</span></span></div>
   {revealed?<div className="sb-victory-reveal"><Trophy size={30}/><RewardArtwork kind={art(item)} branded={item.category==='gear'}/><strong>НАГРАДА ЗАСЛУЖЕНА</strong><small className="sb-victory-art-note">Иллюстрация категории</small></div>:phase===0?<div className="sb-victory-milestone"><Award size={38}/><strong>{workouts}</strong><span>ПОДТВЕРЖДЁННЫХ ТРЕНИРОВОК</span><b>РУБЕЖ ПРОЙДЕН</b></div>:<div className={'sb-victory-podium'+(phase===2?' is-opening':'')}><CeremonialBox opening={phase===2}/><strong>BOX {tier}</strong><span>{phase===1?'ТВОЯ РАБОТА. ТВОЙ РЕЗУЛЬТАТ.':'ЗАСЛУЖЕННАЯ НАГРАДА'}</span></div>}
   <div className="sb-victory-brand-bottom">КЛУБНАЯ ПРОГРАММА PREMIUM</div>
  </div>
  {!revealed&&<div className="sb-victory-controls"><p role="status">Награда подтверждена сервером. Идёт церемония открытия.</p><div className="sb-cinema-controls"><button className="sb-profile-outline" type="button" aria-pressed={sound==='on'||sound==='starting'} disabled={sound==='unavailable'} onClick={()=>void toggleSound()}>{sound==='on'||sound==='starting'?<Volume2 size={17}/>:<VolumeX size={17}/>}<span>{sound==='on'||sound==='starting'?'Выключить звук':sound==='unavailable'?'Звук недоступен':'Включить звук'}</span></button><button className="sb-profile-outline" type="button" onClick={skip}>Пропустить анимацию <ChevronRight size={17}/></button></div></div>}
  {revealed&&(sound==='on'||sound==='starting')&&<button className="sb-profile-outline sb-cinema-mute-result" type="button" aria-label="Выключить звук" title="Выключить звук" onClick={stopSound}><Volume2 size={19}/></button>}
  {revealed&&<section className="sb-victory-result" aria-live="polite">
   <span className="sb-victory-category">{category(item)}</span><h2>{item.title}</h2><p>{item.description}</p>{item.benefit&&<div className="sb-elite-card p-3 space-y-1"><strong>Ваша выгода{benefitLabel(item.benefit)?' · '+benefitLabel(item.benefit):''}</strong><p className="text-sm">{item.benefit.summary}</p></div>}
   <div className="sb-victory-terms">{item.provider&&<p><strong>Предоставляет:</strong> {item.provider}</p>}<p><strong>Место получения:</strong> {item.location}</p>{item.redemptionInstructions&&<p><strong>Как получить:</strong> {item.redemptionInstructions}</p>}{item.validUntil&&<p><strong>Получить до:</strong> {new Date(item.validUntil).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} МСК</p>}</div>
   {item.code&&<div className="sb-victory-code"><small>Внутренний код получения BOX</small><strong>{item.code}</strong></div>}
   {promo&&<div className="sb-victory-code"><small>Промокод на {promo.days} дней Premium</small><strong>{promo.code}</strong></div>}
   <p className="sb-victory-saved"><ShieldCheck size={18}/> Награда сохранена в разделе «Мои награды».</p>
  </section>}
 </div>;
}
