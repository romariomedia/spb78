import {useEffect,useRef,useState,type ReactNode} from 'react';
import {BadgeCheck,ChevronLeft,ChevronRight,MapPin,Trophy,UserRound,Zap} from 'lucide-react';
import './trainerPortraitCarousel.css';

export function TrainerPortraitCarousel({children,count,resetKey}:{children:ReactNode;count:number;resetKey:string}){
 const track=useRef<HTMLDivElement>(null);
 const [edges,setEdges]=useState({start:true,end:true});
 useEffect(()=>{
  const el=track.current;if(!el)return;
  const sync=()=>setEdges({start:el.scrollLeft<=2,end:el.scrollLeft+el.clientWidth>=el.scrollWidth-2});
  sync();el.addEventListener('scroll',sync,{passive:true});
  const ro=typeof ResizeObserver==='undefined'?null:new ResizeObserver(sync);ro?.observe(el);
  window.addEventListener('resize',sync);
  return()=>{el.removeEventListener('scroll',sync);ro?.disconnect();window.removeEventListener('resize',sync);};
 },[count]);
 useEffect(()=>{track.current?.scrollTo({left:0,behavior:'instant'});},[resetKey]);
 function move(direction:number){
  const el=track.current,first=el?.firstElementChild;if(!el||!first)return;
  const gap=parseFloat(getComputedStyle(el).columnGap)||0;
  el.scrollBy({left:direction*(first.getBoundingClientRect().width+gap),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }
 return <div className="sb-trainer-carousel">
  <div className="sb-trainer-carousel-head"><span>ВЫБЕРИТЕ ТРЕНЕРА<small>{count} в подборке · листайте вправо</small></span><div className="sb-trainer-carousel-nav"><button type="button" disabled={edges.start} aria-label="Предыдущий тренер" onClick={()=>move(-1)}><ChevronLeft size={20}/></button><button type="button" disabled={edges.end} aria-label="Следующий тренер" onClick={()=>move(1)}><ChevronRight size={20}/></button></div></div>
  <div className="sb-trainer-carousel-track" role="region" aria-label="Карусель тренеров" tabIndex={0} ref={track}>{children}</div>
 </div>;
}
export function TrainerPortraitCard({name,sports,location,level,promoted,hourlyRate,cover,onOpen,disabled,booking}:{name:string;sports:string[];location?:string;level?:string|null;promoted?:boolean;hourlyRate?:number|null;cover?:ReactNode;onOpen:()=>void;disabled?:boolean;booking?:{onClick:()=>void;disabled:boolean}}){
 const Pro=level==='pro',Icon=Pro?Trophy:Zap;
 return <article className="sb-trainer-portrait" data-level={Pro?'pro':'start'}>
  <div className="sb-trainer-portrait-media">
   <div className="sb-trainer-portrait-placeholder" aria-hidden="true"><span>SB78 / COACH</span><UserRound size={74} strokeWidth={1}/></div>{cover}
  </div>
  <div className="sb-trainer-portrait-shade" aria-hidden="true"/>
  <div className="sb-trainer-portrait-top"><span className="sb-trainer-portrait-level"><Icon size={15}/>{Pro?'PRO · II':level==='start'?'START · I':'ТРЕНЕР'}</span><span className="sb-trainer-portrait-check" title="Квалификация проверена"><BadgeCheck size={19}/><span className="sb-trainer-sr-only">Квалификация проверена</span></span></div>
  <div className="sb-trainer-portrait-info">
   {promoted&&<span className="sb-trainer-portrait-promotion">Приоритетное размещение</span>}
   <h3 title={name}>{name}</h3>
   <p className="sb-trainer-portrait-sports" title={sports.join(' · ')}>{sports.join(' · ')}</p>
   {location&&<p className="sb-trainer-portrait-location" title={location}><MapPin size={13}/><span>{location}</span></p>}
   <p className="sb-trainer-portrait-price">{hourlyRate? <><strong>{hourlyRate.toLocaleString('ru-RU')} ₽</strong><small> / 60 мин</small></>:<small>Цена по запросу</small>}</p>
   <button type="button" className="sb-trainer-portrait-open" disabled={disabled} onClick={onOpen}>Карточка тренера <ChevronRight size={16}/></button>
   {booking&&<button type="button" className="sb-trainer-portrait-book" disabled={booking.disabled} onClick={booking.onClick}>Записаться</button>}
  </div>
 </article>;
}
