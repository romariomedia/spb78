import {Activity,Bike,CalendarDays,ChevronRight,Dumbbell,Footprints,MapPin,Mountain,Users} from 'lucide-react';
import type {RussianModules} from '../services/russianModules';
import {CITIES,trainingStart} from '../../shared/cities.js';

type Training=Awaited<ReturnType<RussianModules['trainings']['list']>>[number];

const sportKeys:Record<string,string>={
 'Бег':'run','Фитнес-зал':'fitness','Футбол':'football','Теннис':'tennis','Баскетбол':'basketball','Волейбол':'volleyball','Падел':'padel','Настольный теннис':'table-tennis','Хоккей':'hockey','Велопрогулка':'bike','Походы':'hike','Активный отдых':'leisure','Воркаут':'workout'
};

function SportGlyph({kind}:{kind:string}){
 const Icon=kind==='run'?Footprints:kind==='bike'?Bike:kind==='hike'||kind==='leisure'?Mountain:kind==='fitness'||kind==='workout'?Dumbbell:null;
 if(Icon)return <Icon size={34} strokeWidth={1.7} aria-hidden="true"/>;
 if(kind==='other')return <Activity size={34} strokeWidth={1.7} aria-hidden="true"/>;
 return <svg width="36" height="36" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
 {kind==='football'?<><circle cx="16" cy="16" r="13"/><path d="m16 10 5.7 4.1-2.2 6.7h-7l-2.2-6.7L16 10Zm0 0V3m5.7 11.1 6.7-2.2m-8.9 8.9 4.2 5.7m-11.2-5.7-4.2 5.7m2-12.4-6.7-2.2"/></>:
 kind==='basketball'?<><circle cx="16" cy="16" r="13"/><path d="M3 16h26M16 3v26M7 6.6c12 5 12 13.8 0 18.8m18-18.8c-12 5-12 13.8 0 18.8"/></>:
 kind==='tennis'?<><circle cx="16" cy="16" r="13"/><path d="M7 6.6c10 2.5 10 16.3 0 18.8m18-18.8c-10 2.5-10 16.3 0 18.8"/></>:
 kind==='volleyball'?<><circle cx="16" cy="16" r="13"/><path d="M16 16C11 12 11 7 15 3m1 13c6-1 10 2 12 7m-12-7c-1 6-5 9-11 9M6 8c0 6 4 11 8 13m7-17c-3 4-2 9 2 13M19 28c3-4 3-8 1-12"/></>:
 kind==='table-tennis'?<><path d="M5 24 11 18M5 24c-2 2-1 5 1 5 1 0 2-1 3-2l6-6"/><path d="M11 18C4 10 13 1 21 5c8 4 9 14 2 17-3 1-7 0-8-1Z"/><circle cx="27" cy="4" r="2"/></>:
 kind==='hockey'?<><path d="M6 3h4l12 20 7-1v6H19L6 3Z"/><ellipse cx="9" cy="26.5" rx="5" ry="2.5"/></>:
 <><ellipse cx="19" cy="12" rx="8" ry="11" transform="rotate(40 19 12)"/><path d="m12 20-8 9-2-2 8-9M15 7l7 6m-10-2 7 6m0-14 7 6m-5-3-7 9m11-6-7 9"/></>}
 </svg>;
}

export function TrainingSportHeader({sport,title,official,preview=false}:{sport:string;title:string;official?:boolean;preview?:boolean}){
 const kind=(Object.prototype.hasOwnProperty.call(sportKeys,sport)?sportKeys[sport]:undefined)??'other';
 return <span className="stage-training-sport-head" data-sport={kind}>
  <span className="stage-training-sport-copy">
   <span className="stage-training-sport-label">{sport||'Тренировка'}</span>
   <span className="stage-training-title">{title}</span>
   {!preview&&<span className="stage-training-source" data-official={official?'yes':'no'}>{official?'Официальная SB78':'Сообщество'}</span>}
  </span>
  <span className="stage-training-sport-icon"><SportGlyph kind={kind}/></span>
 </span>;
}

const dayFormat=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
function dateLabel(dateKey:string){
 const date=new Date(dateKey+'T00:00:00Z');
 return Number.isNaN(date.getTime())?dateKey:dayFormat.format(date).replace(/\s*г\.$/,'');
}
const clean=(s:string)=>s.trim().replace(/\s+/g,' ');
function same(a:string,b:string){return clean(a).toLocaleLowerCase('ru-RU')===clean(b).toLocaleLowerCase('ru-RU');}
function removeCityPrefix(address:string,city:string){
 const value=clean(address);
 if(same(value,city))return '';
 if(value.toLocaleLowerCase('ru-RU').startsWith(city.toLocaleLowerCase('ru-RU'))){
  const rest=value.slice(city.length);
  if(/^\s*[,·;–—]\s*/.test(rest))return rest.replace(/^\s*[,·;–—]\s*/,'').trim();
 }
 return value;
}

export function TrainingFacts({training:t,full=false}:{training:Training;full?:boolean}){
 const city=CITIES[t.cityId==='khb'?'khb':'spb'].name;
 const address=removeCityPrefix(t.address,city);
 const place=clean(t.venueName)||(!same(t.locationName,city)&&!same(t.locationName,address)&&!same(t.locationName,t.address)?clean(t.locationName):'');
 const secondary=address&&!same(address,place)?address:'';
 return <span className={'stage-training-facts'+(full?' stage-training-facts-full':'')}>
  <span className="stage-training-fact"><CalendarDays size={19} aria-hidden="true"/><span className="stage-training-fact-copy"><span className="stage-training-fact-main stage-training-time"><span>{dateLabel(t.dateKey)}</span><span className="stage-training-time-hour">{t.time}</span></span>{full&&<span className="stage-training-fact-note">Местное время города</span>}</span></span>
  <span className="stage-training-fact"><MapPin size={19} aria-hidden="true"/><span className="stage-training-fact-copy"><span className="stage-training-fact-main">{place||city}</span>{full&&place&&<span className="stage-training-fact-note">{city}</span>}{secondary&&<span className="stage-training-address">{secondary}</span>}</span></span>
  {t.isOfficial&&t.officialOrganizer&&<span className="stage-training-fact-note">Организатор: {t.officialOrganizer}</span>}
 </span>;
}

export function TrainingCapacity({training:t,uid}:{training:Training;uid:string}){
 const count=t.participantIds.length,free=Math.max(0,t.participantsMax-count),active=t.status==='active',joinable=active&&trainingStart(t)>Date.now()&&free>0;
 const own=t.createdBy===uid&&!t.isOfficial,joined=t.participantIds.includes(uid);
 const state=t.status==='completed'?'Завершена':t.status==='cancelled'?'Отменена':own?'Вы организатор':joined?'Вы записаны':joinable?'Открыта':free===0?'Мест нет':'Запись закрыта';
 const tone=t.status==='cancelled'?'cancelled':!active||!own&&!joined&&!joinable?'muted':own||joined?'member':'open';
 const freeLabel=free===0?'Мест нет':free+' '+(free%100>=11&&free%100<=14?'свободных мест':free%10===1?'свободное место':free%10>=2&&free%10<=4?'свободных места':'свободных мест');
 return <span className="stage-training-capacity">
  <span className="stage-training-capacity-top"><span className="stage-training-count"><Users size={17} aria-hidden="true"/><span><strong>{count} / {t.participantsMax}</strong> участников</span></span>{active&&<span className="stage-training-free">{trainingStart(t)<=Date.now()?'Запись закрыта':freeLabel}</span>}</span>
  <progress className="stage-training-progress" max={t.participantsMax} value={count} aria-label="Заполненность тренировки">{count} / {t.participantsMax}</progress>
  <span className="stage-training-status" data-status={tone}>{state}</span>
 </span>;
}

export function StageTrainingCard({training:t,uid,onOpen,disabled}:{training:Training;uid:string;onOpen:()=>void;disabled:boolean}){
 return <article className="stage-training-card"><button type="button" className="stage-training-card-button" aria-label={'Открыть тренировку '+t.title} disabled={disabled} onClick={onOpen}>
  <TrainingSportHeader sport={t.sport} title={t.title} official={t.isOfficial}/>
  <span className="stage-training-card-body"><TrainingFacts training={t}/><TrainingCapacity training={t} uid={uid}/><span className="stage-training-open">Подробнее <ChevronRight size={17} aria-hidden="true"/></span></span>
 </button></article>;
}
