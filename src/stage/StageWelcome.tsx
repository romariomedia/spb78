import type {CityId} from '../../shared/cities.js';
import {CITIES} from '../../shared/cities.js';
import {cityPresentationImage} from '../services/cityPresentation';
import {CityArtworkCredit} from '../components/CityArtworkCredit';
import {useCityPresentation,imageFor} from './StagePresentation';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,CalendarPlus,ChevronLeft,Footprints,History,Users,MapPin,Gift,Route,Activity} from 'lucide-react';
import {Modal} from '../components/Modal';
import {isBetaActive} from '../../shared/access-policy.js';
import run from './welcome/run.webp?url';
import team from './welcome/team.webp?url';
import bike from './welcome/bike.webp?url';
import box from './welcome/box.webp?url';

const chapters=[
 {image:run,id:'tour.activity'},
 {image:team,id:'tour.training',action:'create',label:'Создать тренировку'},
 {image:bike,id:'tour.run',action:'run',label:'Выбрать бег или велосипед'},
 {image:'/elite/entry-auth-team.webp',id:'tour.people',action:'people',label:'Посмотреть анкеты'},
 {image:'/elite/city-places.webp',id:'tour.city',action:'city',label:'Открыть город'},
 {image:box,id:'tour.box',action:'economy',label:'Посмотреть награды'}
] as const;
export type WelcomeAction='history'|'run'|'create'|'people'|'city'|'economy';
const key=(uid:string)=>'sb78:tour:v1:'+uid;
export function shouldShowWelcome(uid:string){
 try{return localStorage.getItem(key(uid))!=='seen';}catch{return true;}
}
export function rememberWelcome(uid:string){
 try{localStorage.setItem(key(uid),'seen');}catch{/* optional per-device preference */}
}
export function StageWelcome({onClose,go,city}:{onClose:()=>void;go:(action:WelcomeAction)=>void;city:CityId}){
 const [index,setIndex]=useState(0),chapter=chapters[index]!,last=index===chapters.length-1;
 const part={...chapter,...useCityPresentation(chapter.id,city)},cityImage=cityPresentationImage(chapter.id,city),fallback=cityImage||chapter.image,src=imageFor(part,fallback),Icon=[Activity,CalendarPlus,Route,Users,MapPin,Gift][index]!;
 const root=useRef<HTMLDivElement>(null),touch=useRef<{x:number;y:number}|null>(null);
 function move(delta:number){setIndex(i=>Math.max(0,Math.min(chapters.length-1,i+delta)));}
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
   <span>{index+1} / {chapters.length}</span>
   <button className="sb-elite-action" type="button" onClick={()=>last?onClose():move(1)}>{last?'Готово':'Далее'}<ArrowRight size={17}/></button>
  </div>}>
  <div data-no-back-swipe className="sb-tour" ref={root} onTouchStart={e=>{const t=e.touches[0];touch.current=e.touches.length===1&&t?{x:t.clientX,y:t.clientY}:null;}}
   onTouchCancel={()=>{touch.current=null;}} onTouchEnd={e=>{const t=e.changedTouches[0],s=touch.current;touch.current=null;if(!t||!s)return;const dx=t.clientX-s.x;if(Math.abs(dx)>55&&Math.abs(dx)>2*Math.abs(t.clientY-s.y))move(dx<0?1:-1);}}>
   <div className="sb-tour-steps" aria-hidden>{chapters.map((c,i)=><i key={c.id} data-filled={i<=index}/>)}</div>
   <div className="sb-tour-city-art" data-city={city}><img key={src} src={src} onError={e=>{if(e.currentTarget.getAttribute('src')!==chapter.image)e.currentTarget.src=chapter.image;}} alt="" decoding="async" draggable={false}/><div className="sb-tour-city-scrim"/><div className="sb-tour-city-tag"><Icon aria-hidden size={24}/><span>SPORTBUDDY78 <small>{CITIES[city].name}</small></span></div></div>
   {!part.photoId&&<CityArtworkCredit path={fallback}/>}
   <div aria-live="polite" aria-atomic="true"><small>{part.tag}</small><h2>{part.title}</h2><p>{part.body}</p>
   {last&&isBetaActive()&&<p>Зачёт BOX начнётся 1 января 2027 года. Тренировки во время беты не учитываются.</p>}</div>
   {'action' in part?<button type="button" className="sb-tour-link" onClick={()=>go(part.action)}>{part.label}<ArrowRight size={16}/></button>:
    <div className="sb-tour-dock">
     <button type="button" onClick={()=>go('history')}><History/>Моя история</button>
     <button type="button" onClick={()=>go('run')}><Footprints/>RUN</button>
     <button type="button" onClick={()=>go('create')}><CalendarPlus/>Создать тренировку</button>
    </div>}
  </div>
 </Modal>;
}
