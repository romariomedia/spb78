import {Fragment} from 'react';
import {homeBlocks,type HomeBlock} from '../../shared/app-home.js';
import { Activity, CalendarPlus, ChevronRight, Dumbbell, Footprints, MapPin, Route, Ticket, Users } from 'lucide-react';
import {trainingDay} from '../../shared/cities.js';
import { AvatarImage } from './AvatarImage';
import type { Training } from '../lib/types';
export type HomeTraining=Pick<Training,'id'|'title'|'sport'|'dateKey'|'dateLabel'|'time'|'locationName'|'participantIds'|'participantsMax'>;
import { formatDayLabel } from '../services/schedule';


function RunningIcon(){return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="17" cy="4" r="2"/><path d="m14 8-4 4 4 3-4 6M10 12l-4 1-3 5M13 9l4 3 4-1M14 8l-6-1-4 4"/></svg>;}
const dateText = (t: HomeTraining) => t.dateKey ? formatDayLabel(t.dateKey,trainingDay(t)) : t.dateLabel;

export type HomeActions<T extends HomeTraining> = {
  onRun:()=>void;onRoutes:()=>void;onCreate:()=>void;onTrainings:()=>void;onPlaces:()=>void;onEvents:()=>void;onProfile:()=>void;onTraining:(t:T)=>void;
};
export function EliteHomeView<T extends HomeTraining>({banner,avatar,upcoming,joinedIds,completed,runKm,trainingState='ready',placesLabel='Площадки',showUpcoming=true,showEventShortcut=true,layout=homeBlocks,credit,...actions}:HomeActions<T>&{banner?:{custom?:boolean;title:string;body:string;image:string};avatar?:string;upcoming:T[];joinedIds:ReadonlySet<string>;completed:number|null;runKm:number|null;placesLabel?:string;showUpcoming?:boolean;showEventShortcut?:boolean;layout?:readonly HomeBlock[];credit?:React.ReactNode;trainingState?:'loading'|'error'|'ready'}){
  const {onRun,onRoutes,onCreate,onTrainings,onPlaces,onEvents,onProfile,onTraining}=actions;
  const shortcuts = [
    {label:'Тренировки', icon:Dumbbell, action:onTrainings},
    {label:'Маршруты', icon:Route, action:onRoutes},
    {label:placesLabel, icon:MapPin, action:onPlaces},
    ...(showEventShortcut?[{label:'События', icon:Ticket, action:onEvents}]:[]),
  ];
  const hero=<section className="sb-elite-hero" data-custom-copy={banner?.custom||undefined} aria-label={banner?.title||'SportBuddy78 — твой город, твой спорт, твои люди'}>
      <img className="sb-elite-hero-photo" src={banner?.image||'/elite/home-hero.webp'} onError={e=>{if(e.currentTarget.getAttribute('src')!=='/elite/home-hero.webp')e.currentTarget.src='/elite/home-hero.webp';}} alt="" width={1200} height={800} fetchPriority="high" decoding="async" />
      <div className="sb-elite-hero-scrim" />
      <div className="sb-elite-hero-text">
        <h2 className="sb-elite-heading">{banner?banner.title.split('\n').map((line,i,lines)=>i===lines.length-1?<span key={i}>{line}</span>:<b key={i} style={{fontWeight:'inherit'}}>{line}<br/></b>):<>ТВОЙ ГОРОД.<br/>ТВОЙ СПОРТ.<br/><span>ТВОИ ЛЮДИ.</span></>}</h2>
        <p>{banner?.body??'Находи единомышленников, тренируйся и развивайся вместе с городом.'}</p>
      </div>
    </section>;
  const blocks:Record<HomeBlock,React.ReactNode>={activity:<button type="button" className="sb-elite-card sb-elite-activity" onClick={onProfile} aria-label="Моя активность — открыть профиль">
      <AvatarImage src={avatar} alt="" className="sb-elite-avatar" />
      <div className="sb-elite-activity-label"><strong>Моя активность <ChevronRight size={13} /></strong><small>за 7 дней</small></div>
      <div className="sb-elite-metric"><Footprints/><strong>{runKm===null?'—':runKm.toLocaleString('ru-RU',{maximumFractionDigits:1})} <small>км</small></strong></div>
      <div className="sb-elite-metric"><Activity/><strong>{completed===null?'—':completed} <small>трен.</small></strong></div>
    </button>,actions:<div className="sb-elite-hero-actions">
      <button type="button" className="sb-elite-action sb-elite-cta" onClick={onRun}><RunningIcon/><span>Начать<br/>пробежку</span><ChevronRight className="sb-elite-cta-arrow"/></button>
      <button type="button" className="sb-elite-card sb-elite-cta" onClick={onCreate}><CalendarPlus aria-hidden/><span>Создать<br/>тренировку</span><ChevronRight className="sb-elite-cta-arrow"/></button>
    </div>,shortcuts:<div className="sb-elite-shortcuts" aria-label="Быстрые разделы">
      {shortcuts.map(({label,icon:Icon,action})=><button key={label} type="button" className="sb-elite-card sb-elite-shortcut" onClick={action}><Icon aria-hidden/><span>{label}</span></button>)}
    </div>,upcoming:showUpcoming?<section aria-labelledby="sb-home-upcoming-title" className="sb-elite-upcoming">
      <div className="sb-elite-section-head"><h2 id="sb-home-upcoming-title">Ближайшие тренировки</h2><button type="button" onClick={onTrainings}>Все <ChevronRight size={16}/></button></div>
      {trainingState!=='ready'?<div className="sb-elite-card sb-elite-empty" role={trainingState==='error'?'alert':'status'}><CalendarPlus size={28}/><div><strong>{trainingState==='loading'?'Загружаем тренировки…':'Не удалось загрузить тренировки'}</strong><p>Откройте каталог тренировок.</p></div><button type="button" onClick={onTrainings}>Каталог <ChevronRight size={16}/></button></div>:upcoming.length ? <div className="sb-elite-training-grid">{upcoming.map(t=><button key={t.id} type="button" className="sb-elite-card sb-elite-training" onClick={()=>onTraining(t)}>
        <img alt="" loading="lazy" decoding="async" src={t.sport==='Бег'?'/elite/running-card.webp':'/elite/training-card.webp'} className="sb-elite-training-photo" title="Иллюстрация спортивной тренировки" />
        <div className="sb-elite-training-copy">
          <div className="sb-elite-training-date">{dateText(t)} · {t.time}</div>
          <h3>{t.title}</h3>
          <p><MapPin size={13}/> {t.locationName}</p>
          <p><Users size={13}/> {t.participantIds.length}/{t.participantsMax} {joinedIds.has(t.id) && <span className="sb-elite-joined">Вы записаны</span>}</p>
        </div><span className="sb-elite-training-arrow"><ChevronRight size={19}/></span>
      </button>)}</div> : <div className="sb-elite-card sb-elite-empty"><CalendarPlus size={28}/><div><strong>Пока нет ближайших тренировок</strong><p>Откройте каталог или организуйте свою.</p></div><button type="button" onClick={onTrainings}>Каталог <ChevronRight size={16}/></button></div>}
    </section>:null};
  return <div className="sb-elite-overview">{hero}{credit}{layout.map(key=><Fragment key={key}>{blocks[key]}</Fragment>)}</div>;
}

