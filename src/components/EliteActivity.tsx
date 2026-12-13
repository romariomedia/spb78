import { Activity, Bike, ArrowRight, CalendarDays, CalendarPlus, Check, ChevronRight, Dumbbell, Flag, Footprints, Lock, MapPin, Medal, Route, Users } from 'lucide-react';
import type { Training, UserProfile } from '../lib/types';
import type { ActivityScope, ActivitySection, ActivitySource } from '../lib/eliteActivity';
import { getCredits } from '../services/workoutLog';
import { getRunSummary } from '../lib/runTracking';
import { activityDateText, activityIllustration, activityLevelLabel, trainingStatus } from '../lib/eliteActivity';
import { trainingGenderLabel } from '../lib/trainingEligibility';
import { districtLabel } from '../../shared/districts.js';

export function EliteActivityHeader({section,onChange,onRun,onRoutes,onBike,onCreate,onPlaces,isPremium}:{
 section:ActivitySection;onChange:(value:ActivitySection)=>void;onRun:()=>void;onRoutes:()=>void;onBike?:()=>void;onCreate:()=>void;onPlaces:()=>void;isPremium:boolean;
}){
 return <header className="sb-activity-header">
   <div className="sb-activity-kicker"><span/> SPORTBUDDY<span>78</span> / PERFORMANCE</div>
   <h1 className="sb-elite-heading">АКТИВНОСТЬ</h1><p>Тренируйся. Двигайся вперёд.</p>
   <nav aria-label="Раздел Активность" className="sb-elite-segments sb-activity-segments">
     {([['catalog','Тренировки'],['personal','Моя активность'],['ranking','Рейтинг']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={section===id} onClick={()=>onChange(id)}>{label}</button>)}
   </nav>
   {section!=='ranking'&&<>
   <div className="sb-activity-run">
     <img src="/elite/running-card.webp" alt="" width={600} height={400} decoding="async"/>
     <div className="sb-activity-run-shade"/>
     <div className="sb-activity-run-copy"><span className="sb-activity-run-label">ТВОЙ БЕГ. ТВОЙ ТЕМП.</span><h2 className="sb-elite-heading">SB<span>78</span> RUN</h2><p>Свободная пробежка и личные маршруты</p></div>
   </div>
   <div className="sb-activity-run-actions">
     <button type="button" className="sb-elite-action" onClick={onRun}><Footprints size={20}/>Начать пробежку<ChevronRight size={17}/></button>
     <button type="button" className="sb-elite-card" onClick={onRoutes}><Route size={20}/>Маршруты<ChevronRight size={17}/></button>
     {onBike&&<button type="button" className="sb-elite-card sb-activity-bike-action" onClick={onBike}><Bike size={21}/><span><strong>SB78 BIKE</strong><small>Начать велопрогулку</small></span><ChevronRight size={17}/></button>}
   </div>
   <div className="sb-activity-secondary">
     <button type="button" className="sb-elite-card" onClick={onCreate}>{isPremium?<CalendarPlus size={19}/>:<Lock size={19}/>}<span>Создать тренировку{!isPremium&&<small>Premium</small>}</span><ChevronRight size={15}/></button>
     <button type="button" className="sb-elite-card" onClick={onPlaces}><MapPin size={19}/><span>Площадки</span><ChevronRight size={15}/></button>
   </div>
   </>}
 </header>;
}

export function EliteActivityStats({user,runRevision,onProfile,expanded=false,creditsStatus='ready'}: {user:UserProfile;runRevision:number;onProfile:()=>void;expanded?:boolean;creditsStatus?:'loading'|'ready'|'stale'}){
 void runRevision;
 const now=Date.now(),since=now-7*86400000;
 const cachedCredits=getCredits(user.id);
 const credits=cachedCredits.filter(credit=>credit.timestamp>=since&&credit.timestamp<=now);
 const verifiedValue=creditsStatus==='ready'||cachedCredits.length?String(credits.length):creditsStatus==='loading'?'…':'—';
 const runs=getRunSummary(user.id,since),bikes=getRunSummary(user.id,since,'bike');
 const stats=[{label:'Подтверждённые тренировки',value:verifiedValue,unit:'',Icon:Dumbbell},{label:'Дистанция SB78 RUN',value:runs.km.toLocaleString('ru-RU',{maximumFractionDigits:1}),unit:'км',Icon:Footprints},{label:'Личные пробежки',value:String(runs.count),unit:'',Icon:Activity}];
 return <section className="sb-elite-card sb-activity-stats" aria-label="Моя спортивная статистика">
   <div className="sb-activity-section-head"><div><h2 className="sb-elite-heading">МОЯ АКТИВНОСТЬ</h2><p>За последние 7 дней</p></div><button type="button" onClick={onProfile} aria-label="Открыть профиль и достижения">Профиль <ChevronRight size={17}/></button></div>
   <div className="sb-activity-metric-grid">{stats.map(({label,value,unit,Icon})=><div key={label} className="sb-activity-metric"><Icon size={20} aria-hidden/><strong>{value} {unit&&<small>{unit}</small>}</strong><span>{label}</span></div>)}</div>
   <div className="sb-activity-bike-summary"><Bike size={20}/><span><strong>{bikes.km.toLocaleString('ru-RU',{maximumFractionDigits:1})} км</strong><small>Дистанция SB78 BIKE</small></span><span><strong>{bikes.count}</strong><small>Велопрогулки</small></span></div>
   <p className="sb-activity-data-note">SB78 RUN и BIKE: раздельная личная история с устройства и аккаунта. Подтверждённые тренировки учитываются отдельно. {creditsStatus==='loading'?'Обновляем подтверждения…':creditsStatus==='stale'?'Не удалось обновить подтверждения.':''}</p>
   {expanded&&<div className="sb-activity-achievements"><div><Medal size={22}/><span><strong>{Number.isFinite(user.totalDailyMedals)?user.totalDailyMedals:'—'}</strong><small>Медали</small></span></div><div><Flag size={22}/><span><strong>{Number.isFinite(user.totalWorkouts)?user.totalWorkouts:'—'}</strong><small>Тренировок всего</small></span></div><button type="button" onClick={onProfile}>Мои достижения <ArrowRight size={16}/></button></div>}
 </section>;
}

export function EliteActivityScope({scope,onChange,source,onSource}: {scope:ActivityScope;onChange:(value:ActivityScope)=>void;source?:ActivitySource;onSource?:(value:ActivitySource)=>void}){
 return <div className="sb-activity-scope">
   <div className="sb-elite-segments sb-activity-segments" aria-label="Период тренировок">
     {([['all','Все'],['upcoming','Предстоящие'],['history','Завершённые']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={scope===id} onClick={()=>onChange(id)}>{label}</button>)}
   </div>
   {source&&onSource&&<div className="sb-activity-chips" aria-label="Организатор тренировок">
     {([['all','Все организаторы'],['official','Официальные SB78'],['community','Сообщество']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={source===id} onClick={()=>onSource(id)}>{label}</button>)}
   </div>}
 </div>;
}

export function EliteActivityEmpty({title,description,onReset}: {title:string;description:string;onReset?:()=>void}){
 return <div className="sb-elite-card sb-activity-empty"><CalendarDays size={32}/><h3 className="sb-elite-heading">{title}</h3><p>{description}</p>{onReset&&<button type="button" className="sb-elite-action" onClick={onReset}>Сбросить фильтры</button>}</div>;
}

export function EliteTrainingIntro({training}: {training:Training}){
 const status=trainingStatus(training);
 return <section className="sb-activity-detail-intro">
   <div className="sb-activity-detail-photo"><img src={activityIllustration(training.sport)} alt="" width={600} height={400}/><div/><span>{training.isOfficial?'ОФИЦИАЛЬНАЯ SB78':'ТРЕНИРОВКА СООБЩЕСТВА'}</span></div>
   <div className="sb-activity-detail-title"><div><span className="sb-activity-sport">{training.sport}</span> <span className="sb-activity-muted">{activityLevelLabel(training.level)}</span></div><h2 className="sb-elite-heading">{training.title}</h2>
   <span className="sb-activity-muted">{trainingGenderLabel(training.participantGender)}{status==='completed'?' · Завершена':status==='cancelled'?' · Отменена':''}</span></div>
   <div className="sb-elite-card sb-activity-detail-meta">
     <p><CalendarDays size={19}/><span><strong>{activityDateText(training)}</strong><small>{training.time}</small></span></p>
     <p><MapPin size={19}/><span><strong>{training.locationName}</strong><small>{training.address}{districtLabel(training.districtId)?' · '+districtLabel(training.districtId):''}</small></span></p>
     <p><Users size={19}/><span><strong>{training.participantIds.length} / {training.participantsMax}</strong><small>Участники тренировки</small></span></p>
     {training.venueName&&<p><Check size={19}/><span><strong>{training.venueName}</strong><small>{training.venueRentalConfirmed?'Условия площадки подтверждены организатором':'Площадка из каталога'}</small></span></p>}
   </div>
 </section>;
}
