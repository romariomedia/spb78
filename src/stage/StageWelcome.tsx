import type {CityId} from '../../shared/cities.js';
import {CITIES} from '../../shared/cities.js';
import {cityPresentationImage} from '../services/cityPresentation';
import {CityArtworkCredit} from '../components/CityArtworkCredit';
import {useCityPresentation,imageFor} from './StagePresentation';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,CalendarPlus,ChevronLeft,Footprints,History,Users,MapPin,Gift,Route,Activity,Medal,Mountain,Flag} from 'lucide-react';
import {Modal} from '../components/Modal';
import {MeetingSafetyNotice} from '../components/MeetingSafetyNotice';
import {isBetaActive} from '../../shared/access-policy.js';
import run from './welcome/run.webp?url';
import team from './welcome/team.webp?url';
import bike from './welcome/bike.webp?url';
import box from './welcome/box.webp?url';
import summit from './ascent.webp?url';
import {MEDAL_POLICY} from '../../shared/medal-policy.js';
import {ASCENT_MEDALS_PER_LEVEL,ASCENT_TARGET,ASCENT_PREMIUM_DAYS} from '../../shared/ascent-policy.js';
import './StageWelcome.css';

const chapters=[
 {image:run,id:'tour.activity'},
 {image:team,id:'tour.training',action:'create',label:'Создать тренировку'},
 {image:bike,id:'tour.run',action:'run',label:'Выбрать бег или велосипед'},
 {image:'/elite/entry-auth-team.webp',id:'tour.people',action:'people',label:'Посмотреть анкеты'},
 {image:'/elite/city-places.webp',id:'tour.city',action:'city',label:'Открыть город'},
 {image:box,id:'tour.box',action:'economy',label:'Посмотреть награды'}
] as const;
const extraChapters=[{image:summit,id:'medals',tag:'МЕДАЛИ И PREMIUM',title:'Заслужи подарок за активность',body:'Одна медаль за вход в день по московскому времени.'},{image:summit,id:'summit',tag:'ПУТЬ К ВЕРШИНЕ',title:'Твоя вершина · уровень 30',body:'30 ступеней: медали и реальные тренировки.'}] as const;
const totalChapters=chapters.length+extraChapters.length;
export type WelcomeAction='history'|'run'|'create'|'people'|'city'|'economy';
const key=(uid:string)=>'sb78:tour:v2:'+uid;
export function shouldShowWelcome(uid:string){
 try{return localStorage.getItem(key(uid))!=='seen';}catch{return true;}
}
export function rememberWelcome(uid:string){
 try{localStorage.setItem(key(uid),'seen');}catch{/* optional per-device preference */}
}
export function StageWelcome({onClose,go,city}:{onClose:()=>void;go:(action:WelcomeAction)=>void;city:CityId}){
 const [index,setIndex]=useState(0),chapter=chapters[Math.min(index,chapters.length-1)]!,last=index===totalChapters-1,extra=extraChapters[index-chapters.length];
 const original={...chapter,...useCityPresentation(chapter.id,city)};
 const part=extra?{...extra,photoId:null}:original,cityImage=extra?null:cityPresentationImage(chapter.id,city),fallback=extra?.image||cityImage||chapter.image,src=extra?extra.image:imageFor(original,fallback),Icon=[Activity,CalendarPlus,Route,Users,MapPin,Gift,Medal,Mountain][index]!;
 const root=useRef<HTMLDivElement>(null),touch=useRef<{x:number;y:number}|null>(null);
 function move(delta:number){setIndex(i=>Math.max(0,Math.min(totalChapters-1,i+delta)));}
 useEffect(()=>{
  const dialog=root.current?.closest<HTMLElement>('[role=dialog]');
  const previous=document.activeElement;
  dialog?.querySelector<HTMLButtonElement>('[aria-label="Закрыть"]')?.focus({preventScroll:true});
  return()=>{if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});};
 },[]);
 useEffect(()=>{const body=root.current?.parentElement;if(body)body.scrollTop=0;},[index]);
 return <Modal portal isOpen variant="elite" title="Обзор SportBuddy78" onClose={onClose} footer={
  <div className="sb-tour-controls">
   <button type="button" aria-label="Назад по обзору" disabled={!index} onClick={()=>move(-1)}><ChevronLeft size={19}/></button>
   <span>{index+1} / {totalChapters}</span>
   <button className="sb-elite-action" type="button" onClick={()=>last?onClose():move(1)}>{last?'Готово':'Далее'}<ArrowRight size={17}/></button>
  </div>}>
  <div data-no-back-swipe className="sb-tour" ref={root} onTouchStart={e=>{const t=e.touches[0];touch.current=e.touches.length===1&&t?{x:t.clientX,y:t.clientY}:null;}}
   onTouchCancel={()=>{touch.current=null;}} onTouchEnd={e=>{const t=e.changedTouches[0],s=touch.current;touch.current=null;if(!t||!s)return;const dx=t.clientX-s.x;if(Math.abs(dx)>55&&Math.abs(dx)>2*Math.abs(t.clientY-s.y))move(dx<0?1:-1);}}>
   <div className="sb-tour-steps" aria-hidden>{[...chapters,...extraChapters].map((c,i)=><i key={c.id} data-filled={i<=index}/>)}</div>
   <article className="sb-tour-slide" data-slide={part.id}>
   <div className="sb-tour-city-art" data-city={city}><img key={src} src={src} onError={e=>{const backup=extra?.image||chapter.image;if(e.currentTarget.getAttribute('src')!==backup)e.currentTarget.src=backup;}} alt="" decoding="async" draggable={false}/><div className="sb-tour-city-scrim"/><div className="sb-tour-city-tag"><Icon aria-hidden size={24}/><span>SPORTBUDDY78 <small>{CITIES[city].name}</small></span></div></div>
   {!part.photoId&&<CityArtworkCredit path={fallback}/>}
   <div className="sb-tour-copy" aria-live="polite" aria-atomic="true"><small>{part.tag}</small><h2>{part.title}</h2><p>{part.body}</p>
   {index===chapters.length-1&&isBetaActive()&&<p>Зачёт BOX начнётся 1 января 2027 года. Тренировки во время беты не учитываются.</p>}</div>
   {index===3&&<MeetingSafetyNotice compact minimal/>}
   {extra?.id==='medals'&&<div className="sb-tour-reward-info"><div className="sb-tour-medal-list">{(['bronze','silver','gold'] as const).map((tier,i)=>{const c=MEDAL_POLICY[tier];return <div key={tier} data-tier={tier}><Medal size={23} aria-hidden/><div><strong>{['Бронза','Серебро','Золото'][i]}</strong><span>{c.windowDays?c.loginDays+' из '+c.windowDays+' дней':c.loginDays+' дней подряд'}{c.workouts?' + '+c.workouts+' подтверждённых тренировок':''}</span></div><b>+{c.rewardDays} дн.</b></div>})}</div><p>Завершай циклы и получай подарок Premium. Подарочные дни не засчитываются для BOX.</p>{isBetaActive()&&<p>Коды сохраняются; активировать можно с 1 января 2027 года.</p>}</div>}
   {extra?.id==='summit'&&<div className="sb-tour-reward-info"><p>Каждый уровень: ещё {ASCENT_MEDALS_PER_LEVEL} медалей и новые тренировки. Для вершины нужны оба условия:</p><div className="sb-tour-summit-grid"><div><Medal size={24}/><b>{ASCENT_TARGET.medals}</b><span>медали за вход</span></div><div><Flag size={24}/><b>{ASCENT_TARGET.workouts}</b><span>подтверждённых тренировок</span></div></div><div className="sb-tour-summit-prize"><strong>Однократная награда: {ASCENT_PREMIUM_DAYS} дней Premium и мерч SB78</strong><p>После активации программы и достижения вершины. Мерч выдаётся после подтверждения. Подарочные дни не дают BOX.</p></div></div>}
   {!extra&&('action' in part?<button type="button" className="sb-tour-link" onClick={()=>go(part.action)}>{part.label}<ArrowRight size={16}/></button>:
    <div className="sb-tour-dock">
     <button type="button" onClick={()=>go('history')}><History/>Моя история</button>
     <button type="button" onClick={()=>go('run')}><Footprints/>RUN</button>
     <button type="button" onClick={()=>go('create')}><CalendarPlus/>Создать тренировку</button>
    </div>)}
   </article>
  </div>
 </Modal>;
}
