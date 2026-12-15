import {Activity,Bike,CalendarPlus,ChevronRight,Dumbbell,MapPin,Route,Ticket} from 'lucide-react';
export function StageHome({onRun,onBike,onRoutes,onActivity,onCity,onProfile}:{onRun:()=>void;onBike:()=>void;onRoutes:()=>void;onActivity:()=>void;onCity:()=>void;onProfile:()=>void}){
 return <div className="sb-elite-overview">
 <section className="sb-elite-hero" aria-label="SportBuddy78 — твой город, твой спорт, твои люди"><img className="sb-elite-hero-photo" src="/elite/home-hero.webp" alt="" width={1200} height={800} fetchPriority="high"/><div className="sb-elite-hero-scrim"/><div className="sb-elite-hero-text"><h2 className="sb-elite-heading">ТВОЙ ГОРОД.<br/>ТВОЙ СПОРТ.<br/><span>ТВОИ ЛЮДИ.</span></h2><p>Находи единомышленников, тренируйся и развивайся вместе с городом.</p></div></section>
 <div className="sb-elite-hero-actions"><button className="sb-elite-action sb-elite-cta" onClick={onRun}><Activity/><span>Начать<br/>пробежку</span><ChevronRight className="sb-elite-cta-arrow"/></button><button className="sb-elite-card sb-elite-cta" onClick={onBike}><Bike/><span>Начать<br/>велопрогулку</span><ChevronRight className="sb-elite-cta-arrow"/></button></div>
 <div className="sb-elite-shortcuts">{[{label:'Тренировки',Icon:Dumbbell,action:onActivity},{label:'Маршруты',Icon:Route,action:onRoutes},{label:'Город',Icon:MapPin,action:onCity},{label:'Мой прогресс',Icon:Ticket,action:onProfile}].map(({label,Icon,action})=><button key={label} className="sb-elite-card sb-elite-shortcut" onClick={action}><Icon/><span>{label}</span></button>)}</div>
 <button className="sb-profile-outline" onClick={onActivity}><CalendarPlus size={18}/> Создать тренировку / расписание</button>
 </div>;
}
