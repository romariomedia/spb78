import { motion, useMotionValue, useTransform, useReducedMotion } from 'framer-motion';
import { ArrowRight, Check, ChevronRight, Dumbbell, Heart, Info, Lock, Map, MapPin, Radar, RefreshCw, Users, X, Star } from 'lucide-react';
import type {ReactNode} from 'react';
import type { UserProfile } from '../lib/types';
import { AvatarImage } from './AvatarImage';
import { LivePhoto } from './LivePhoto';
import { avatarUrl } from '../services/cloudinary';
import { MATCH_SAFETY_REMINDER } from '../legal/terms';
import { sharedSports, visibleMatches } from '../lib/elitePeople';

export type PeopleSection = 'search' | 'matches' | 'friends';
export type PeopleMode = 'cards' | 'map' | 'nearby';

export function ElitePeopleNav({section, onChange, matchCount, requestCount}: {section:PeopleSection; onChange:(value:PeopleSection)=>void; matchCount:number; requestCount:number}) {
  return <header className="sb-people-header">
    <div className="sb-people-kicker"><span/> SPORTBUDDY<span className="sb-people-kicker-brand">78</span> / COMMUNITY</div>
    <h1 className="sb-elite-heading">ЛЮДИ</h1>
    <p>Найди своих. Тренируйтесь вместе.</p>
    <nav aria-label="Раздел Люди" className="sb-elite-segments sb-people-segments">
      {([['search','Знакомства',0],['matches','Совпадения',matchCount],['friends','Друзья',requestCount]] as const).map(([id,label,count])=><button key={id} type="button" aria-pressed={section===id} onClick={()=>onChange(id)}>{label}{count>0&&<span className="sb-people-count">{count}</span>}</button>)}
    </nav>
  </header>;
}

export function ElitePeopleControls({sports, sport, mode, onSport, onMode,enabledModes=['cards','map','nearby']}: {sports:string[];sport:string;mode:PeopleMode;onSport:(s:string)=>void;onMode:(m:PeopleMode)=>void;enabledModes?:readonly PeopleMode[]}) {
  return <div id="sb-discover-controls" className="sb-elite-card sb-people-controls">
    <div className="sb-elite-segments sb-people-segments" aria-label="Способ поиска">
      {([{id:'cards',label:'Анкеты',Icon:Users},{id:'map',label:'Карта',Icon:Map},{id:'nearby',label:'Рядом',Icon:Radar}] as const).map(({id,label,Icon})=><button key={id} type="button" aria-pressed={mode===id} disabled={!enabledModes.includes(id)} title={!enabledModes.includes(id)?'Пока недоступно':undefined} onClick={()=>onMode(id)}><Icon size={15} aria-hidden/>{label}</button>)}
    </div>
    <div className="sb-people-filter-label"><Dumbbell size={15} aria-hidden/> Вид спорта</div>
    <div className="sb-people-filters" aria-label="Фильтр по виду спорта">
      {sports.map(s=><button type="button" key={s} aria-pressed={sport===s} onClick={()=>onSport(s)}>{s}</button>)}
    </div>
  </div>;
}

export type CandidateCardProfile=Pick<UserProfile,'id'|'name'|'age'|'sports'|'bio'|'rating'|'totalWorkouts'|'isDemo'|'subscriptionPlan'>;
export function EliteCandidateCard({user, image, location, distance, busy=false, onLike, onSkip, onOpen}: {user:CandidateCardProfile;image:string;location:string;distance?:number;busy?:boolean;onLike:()=>void;onSkip:()=>void;onOpen:()=>void}) {
  const x=useMotionValue(0), reduced=useReducedMotion();
  const rotate=useTransform(x,[-200,200],[-8,8]), like=useTransform(x,[20,150],[0,1]), skip=useTransform(x,[-150,-20],[1,0]);
  const rating=Number.isFinite(user.rating)&&user.rating>0?user.rating.toFixed(1):null;
  const workouts=Number.isFinite(user.totalWorkouts)&&user.totalWorkouts>=0?user.totalWorkouts:null;
  return <article className="sb-elite-card sb-people-candidate" aria-label={'Анкета: '+user.name}>
    <div className="sb-people-portrait-frame">
      <motion.div data-no-tab-swipe className="sb-people-portrait" style={{x,rotate:reduced?0:rotate,touchAction:'pan-y'}} drag={busy?false:'x'} dragConstraints={{left:0,right:0}} dragElastic={.65} onDragEnd={(_,info)=>{if(!busy&&info.offset.x>110)onLike();else if(!busy&&info.offset.x< -110)onSkip();x.set(0);}}>
        <LivePhoto src={image} alt={user.name} className="sb-people-photo" showBadge={false}/>
        <div className="sb-people-photo-shade"/>
        <div className="sb-people-photo-label">{user.isDemo?'ПРИМЕР АНКЕТЫ':'СПОРТИВНАЯ АНКЕТА'}</div>
        {user.subscriptionPlan==='premium'&&<span className="sb-people-premium">PREMIUM</span>}
        <motion.div style={{opacity:like}} className="sb-people-stamp" aria-hidden>СИМПАТИЯ</motion.div>
        <motion.div style={{opacity:skip}} className="sb-people-stamp sb-people-stamp-skip" aria-hidden>ПРОПУСТИТЬ</motion.div>
        <div className="sb-people-identity">
          <h2>{user.name}{Number.isFinite(user.age)&&user.age>0&&<span>, {user.age}</span>}</h2>
          {(location||Number.isFinite(distance))&&<p><MapPin size={16} aria-hidden/>{location}{Number.isFinite(distance)&&<span> · ~{distance!.toFixed(1)} км</span>}</p>}
        </div>
      </motion.div>
    </div>
    <div className="sb-people-card-body">
      {user.sports.length>0&&<div className="sb-people-sports">{[...new Set(user.sports)].map(s=><span key={s}>{s}</span>)}</div>}
      {(rating!==null||workouts!==null)&&<div className="sb-people-metrics">
        {rating!==null&&<span><Star size={16} aria-hidden/><strong>{rating}</strong> рейтинг</span>}
        {workouts!==null&&<span><Dumbbell size={16} aria-hidden/><strong>{workouts}</strong> тренировок</span>}
      </div>}
      {user.bio?.trim()&&<p className="sb-people-bio">{user.bio}</p>}
      <div className="sb-people-actions">
        <button type="button" disabled={busy} onClick={onSkip}><X aria-hidden/>Пропустить</button>
        <button type="button" onClick={onOpen}><Info aria-hidden/>Анкета</button>
        <button type="button" disabled={busy} onClick={onLike} className="sb-elite-action"><Heart aria-hidden/>Симпатия</button>
      </div>
    </div>
  </article>;
}

export function ElitePeopleEmpty({title,description,action,onAction,disabled=false}: {title:string;description:string;action:string;onAction:()=>void;disabled?:boolean}) {
  return <div className="sb-elite-card sb-people-empty"><div><Users size={30} aria-hidden/></div><h2 className="sb-elite-heading">{title}</h2><p>{description}</p><button type="button" className="sb-elite-action" disabled={disabled} onClick={onAction}><RefreshCw size={17} aria-hidden/>{action}</button></div>;
}

export function EliteMatches({user,allUsers,loading,onSearch,onOpen,onChat,isPremium}: {user:UserProfile;allUsers:UserProfile[];loading:boolean;onSearch:()=>void;onOpen:(u:UserProfile)=>void;onChat:(u:UserProfile)=>void;isPremium:boolean}) {
  return <EliteMatchesView matches={visibleMatches(user,allUsers)} loading={loading} onSearch={onSearch} onOpen={onOpen} onChat={onChat} isPremium={isPremium} image={m=>avatarUrl(m.avatar,160)}/>;
}
export type PeoplePreview={id:string;name:string;sports:string[];avatar?:string;locationName?:string;totalWorkouts?:number;dailyMedalStreak?:number;subscriptionPlan?:string};
export function EliteMatchesView<T extends PeoplePreview>({matches,loading,onSearch,onOpen,onChat,isPremium,image,busy=false,renderAction}:{matches:T[];loading:boolean;onSearch:()=>void;onOpen:(u:T)=>void;onChat:(u:T)=>void;isPremium:boolean;image:(u:T)=>string|undefined;busy?:boolean;renderAction?:(u:T)=>ReactNode}){
  return <section className="sb-people-matches">
    <div className="sb-elite-card sb-people-match-intro"><Heart size={24} aria-hidden/><div><h2 className="sb-elite-heading">Совпадения</h2><p>Взаимные симпатии — повод для совместной тренировки.</p></div></div>
    {!matches.length&&!loading&&<ElitePeopleEmpty title="Пока нет доступных совпадений" description="Продолжи знакомиться со спортсменами своего города." action="Продолжить поиск" onAction={onSearch}/>}
    {loading&&<p role="status" className="sb-people-note">Загружаем анкеты…</p>}
    {matches.map(m=><article key={m.id} className="sb-elite-card sb-people-match-row">
      <button className="sb-people-person" type="button" disabled={busy} onClick={()=>onOpen(m)}><AvatarImage src={image(m)} alt="" className="sb-people-avatar"/><span><strong>{m.name}</strong><small>{m.sports.slice(0,3).join(' · ')||'Спортсмен'}</small></span><ChevronRight size={18} aria-hidden/></button>
      {renderAction?renderAction(m):<button type="button" className="sb-elite-action" disabled={busy} onClick={()=>onChat(m)}>{isPremium?<ArrowRight size={16} aria-hidden/>:<Lock size={16} aria-hidden/>} Начать общение</button>}
    </article>)}
  </section>;
}

export function EliteMatchContent({user,match,isPremium}: {user:UserProfile|null;match:UserProfile;isPremium:boolean}) {
  return <EliteMatchView user={user?{...user,avatar:avatarUrl(user.avatar,240)}:null} match={{...match,avatar:avatarUrl(match.avatar,240)}} isPremium={isPremium}/>;
}
export function EliteMatchView({user,match,isPremium,invitationFirst=false,freeChat=false}:{user:PeoplePreview|null;match:PeoplePreview;isPremium:boolean;invitationFirst?:boolean;freeChat?:boolean}){
  const sports=sharedSports(user?.sports||[],match.sports);
  return <div className="sb-people-match-content">
    <div className="sb-match-portraits">
      <AvatarImage src={user?.avatar} alt={user?.name||'Ваш профиль'} className="sb-match-portrait"/>
      <div className="sb-match-connection"><Heart size={28} aria-hidden/></div>
      <AvatarImage src={match.avatar} alt={match.name} className="sb-match-portrait"/>
    </div>
    <span className="sb-people-match-badge"><Check size={15} aria-hidden/> ВЗАИМНОЕ СОВПАДЕНИЕ</span>
    <h2>{match.name}</h2>
    {sports.length>0&&<><p>Общие дисциплины</p><div className="sb-people-sports">{sports.map(s=><span key={s}>{s}</span>)}</div></>}
    <div className="sb-elite-card sb-match-safety"><Dumbbell size={22} aria-hidden/><div><strong>{invitationFirst?'Первая встреча в общественном месте':'Знакомства только на тренировках'}</strong><p>{invitationFirst?'Выбирайте открытые спортивные площадки, катки, места отдыха или события. Договаривайтесь только по взаимному согласию.':MATCH_SAFETY_REMINDER}</p></div></div>
    {!isPremium&&!invitationFirst&&!freeChat&&<p className="sb-people-note"><Lock size={15} aria-hidden/> Переписка доступна с Premium.</p>}
  </div>;
}
