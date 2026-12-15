import { Award, Camera, ChevronRight, Dumbbell, Gift, Heart, MapPin, Medal, Settings2, ShieldCheck, Star, Trophy, UserRound, Users } from 'lucide-react';
import { AvatarImage } from './AvatarImage';
import { districtLabel } from '../../shared/districts.js';
import type { UserProfile } from '../lib/types';
import { MEDAL_TIERS } from '../lib/medals';
import { PROFILE_LEVEL_BANDS, profileActivityProgress, cycleRewards } from '../lib/eliteProfile';
import type { MedalProgress } from '../lib/medals';
import { TrainerLevelBadge } from './TrainerLevelBadge';
import { isBetaActive } from '../lib/release';

export type ProfileSection='overview'|'edit'|'tariff'|'legal'|'passport';
const value=(v:number|undefined|null)=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.floor(v)).toLocaleString('ru-RU'):'—';
export function EliteProfileNav({section,onChange}:{section:ProfileSection;onChange:(s:ProfileSection)=>void}){
 return <header className="sb-profile-header"><div className="sb-profile-kicker"><span/> SPORTBUDDY<span>78</span> / ATHLETE</div><h1 className="sb-elite-heading">ПРОФИЛЬ</h1><p>Твой спорт. Твои достижения.</p><nav className="sb-elite-segments sb-profile-nav" aria-label="Раздел Профиль">{([['overview','Обзор',UserRound],['edit','Настройки',Settings2],['tariff','Premium',Star],['legal','Право',ShieldCheck]] as const).map(([id,label,Icon])=><button key={id} type="button" aria-pressed={section===id} onClick={()=>onChange(id)}><Icon size={15}/>{label}</button>)}</nav></header>;
}
export type ProfileSummaryData=Pick<UserProfile,'name'|'districtId'|'personalTrainer'> & Partial<Pick<UserProfile,'age'|'locationName'|'totalWorkouts'|'rating'|'totalDailyMedals'|'matchIds'>> & {medalTier?:UserProfile['medalTier']|null};
export function EliteProfileSummary({user,friendsCount,isPremium,avatar,birthday,onUpdateAvatar,matchCount}:{user:ProfileSummaryData;friendsCount:number|null;isPremium:boolean;avatar:string;birthday?:string;onUpdateAvatar:()=>void;matchCount?:number|null}){
 const tier=user.medalTier===null?null:MEDAL_TIERS[user.medalTier||'bronze']||MEDAL_TIERS.bronze;
 const stats=[{label:'Тренировки',v:value(user.totalWorkouts),Icon:Dumbbell},{label:'Рейтинг',v:typeof user.rating==='number'&&Number.isFinite(user.rating)?user.rating.toFixed(1):'—',Icon:Star},{label:'Друзья',v:value(friendsCount),Icon:Users},{label:'Совпадения',v:value(matchCount===undefined?user.matchIds?.length||0:matchCount),Icon:Heart}];
 return <div className="sb-profile-elite-summary"><div className="sb-profile-elite-identity"><div className="sb-profile-elite-avatar"><AvatarImage src={avatar} alt={user.name}/><button type="button" onClick={onUpdateAvatar} aria-label="Обновить фото профиля"><Camera size={17}/></button></div><div className="sb-profile-elite-name">{isPremium&&<span className="sb-profile-elite-badge">PREMIUM</span>}{user.personalTrainer?.enabled&&user.personalTrainer.status==='verified'&&<TrainerLevelBadge level={user.personalTrainer.trainerLevel}/>}<h2 className="sb-elite-heading">{user.name}{typeof user.age==='number'&&Number.isFinite(user.age)&&user.age>0&&<small>, {user.age}</small>}</h2><p><MapPin size={15}/>{districtLabel(user.districtId)||user.locationName||'Район не указан'}</p>{birthday&&<small>{birthday}</small>}</div></div><dl className="sb-profile-elite-stats">{stats.map(({label,v,Icon})=><div key={label}><dt><Icon size={17}/><span>{label}</span></dt><dd>{v}</dd></div>)}</dl><div className="sb-profile-medal-line"><Medal size={24} className={'sb-medal-tone-'+(tier?.id??'unknown')}/><div><small>Медальный ранг</small><strong>{tier?.name??'—'}</strong></div><div><strong>{value(user.totalDailyMedals)}</strong><small>Медали за вход</small></div></div></div>;
}
export type PassportIdentityProps={name:string;avatar?:string;location:string;verified?:boolean;sport:string;rank:string;rankVerified?:boolean;workouts:number|null;wins:number|null;rating:number|null;publicEnabled?:boolean;onOpen?:()=>void;};
export function ElitePassportIdentity({name,avatar,location,verified,sport,rank,rankVerified,workouts,wins,rating,publicEnabled,onOpen}:PassportIdentityProps){
 const content=<><div className="sb-passport-header"><div><span>ЛИЧНАЯ КАРТА АТЛЕТА</span><h2 className="sb-elite-heading">СПОРТИВНЫЙ ID</h2></div><img src="/elite/s78-original.png" width={72} height={72} alt="Оригинальная эмблема S78"/></div><div className="sb-passport-person"><div className="sb-passport-portrait"><AvatarImage src={avatar||'/avatar-placeholder.svg'} alt={name}/>{verified&&<span title="Профиль подтверждён"><ShieldCheck size={17}/></span>}</div><div><h3>{name}</h3><p>{sport||'Вид спорта не указан'}</p><small>{rank||'Уровень не указан'}{rankVerified?' · Подтверждено':' · Заявлено'}</small><small><MapPin size={13}/>{location||'Район не указан'}</small></div></div><div className="sb-passport-metrics">{[{label:'Тренировок',v:value(workouts),Icon:Dumbbell},{label:'Рейтинг',v:typeof rating==='number'&&Number.isFinite(rating)?rating.toFixed(1):'—',Icon:Star},{label:'Побед SB78',v:value(wins),Icon:Trophy}].map(({label,v,Icon})=><div key={label}><Icon size={17}/><strong>{v}</strong><small>{label}</small></div>)}</div>{onOpen&&<div className="sb-passport-open"><span>{publicEnabled?'Публичный ID включён':'Открыть личный ID и QR'}</span><ChevronRight size={20}/></div>}</>;
 return onOpen?<button type="button" className="sb-elite-card sb-elite-passport" onClick={onOpen}>{content}</button>:<section className="sb-elite-card sb-elite-passport" aria-label="Спортивный ID">{content}</section>;
}
export function EliteProfileProgress({progress,showRoadmap,onToggleRoadmap}:{progress:MedalProgress;showRoadmap:boolean;onToggleRoadmap:()=>void}){
 const p=profileActivityProgress(progress);
 return <section className="sb-elite-card sb-profile-progress" aria-label="Спортивный прогресс">
  <div className="sb-profile-section-head"><div><span>ПУТЬ АТЛЕТА</span><h2 className="sb-elite-heading">ПРОГРЕСС</h2></div><Award size={27}/></div>
  <div className="sb-profile-level-hero"><div><span>Текущий уровень</span><strong>{String(p.level).padStart(2,'0')}</strong></div><div><h3>{p.band.name}</h3><p>{p.total} медалей за вход</p><small>До следующего: {p.remaining} мед.</small></div></div>
  <div className="sb-profile-level-meter" role="progressbar" aria-label="Медали до следующего уровня" aria-valuemin={0} aria-valuemax={7} aria-valuenow={p.earned}><span data-earned={p.earned}/></div>
  <div className="sb-profile-level-bands">{PROFILE_LEVEL_BANDS.map(b=><span key={b.name} className={b.name===p.band.name?'is-current':''}>{b.name}<small>{b.from}–{b.to}</small></span>)}</div>
  <button type="button" className="sb-profile-outline" onClick={onToggleRoadmap} aria-expanded={showRoadmap}>{showRoadmap?'Свернуть шкалу':'Все 30 уровней'}<ChevronRight size={17}/></button>
  {showRoadmap&&<div className="sb-profile-roadmap">{p.levels.map(b=><div key={b.name}><h4>{b.name} <small>{b.from}–{b.to}</small></h4><div>{b.items.map(l=><span key={l.value} data-state={l.state} aria-label={`Уровень ${l.value}, ${l.medals} медалей`}><strong>{l.value}</strong><small>{l.medals} мед.</small></span>)}</div></div>)}{p.level>30&&<p>Ваш уровень {p.level}. После 30-го уровень продолжает расти.</p>}<p>Названия ступеней — визуальная шкала активности. Каждые 7 медалей повышают уровень. Отдельной системы XP и наград за номер уровня пока нет.</p></div>}
  <div className="sb-profile-cycle-preview"><h3>ПОДАРОЧНЫЕ ДНИ PREMIUM</h3><p>Награды за завершённые медальные циклы, а не за номер уровня.</p><div>{cycleRewards.map(c=><div key={c.tier}><span className={'sb-medal-tone-'+c.tier}><Medal size={22}/>{c.name}</span><strong>+{c.rewardDays} <small>дней</small></strong><small>{c.daysRequired} дней подряд{c.workoutsRequired?' + '+c.workoutsRequired+' трен.':''}</small></div>)}</div>{isBetaActive()&&<p>Коды сохраняются; активация с 1 января 2027.</p>}</div>
 </section>;
}
export function EliteProfileQuickLinks({onProgress,onPremium,onBox,boxEnabled=true}:{onProgress:()=>void;onPremium:()=>void;onBox:()=>void;boxEnabled?:boolean}){
 return <div className="sb-profile-quick-links"><button type="button" className="sb-elite-card" onClick={onProgress}><Award size={20}/><span>Прогресс</span><ChevronRight size={15}/></button><button type="button" className="sb-elite-card" onClick={onPremium}><Star size={20}/><span>Premium</span><ChevronRight size={15}/></button><button type="button" className="sb-elite-card" onClick={onBox}><Gift size={20}/><span>BOX{!boxEnabled&&<small>Недоступен</small>}</span><ChevronRight size={15}/></button></div>;
}
export function PremiumBrand({beta,active,days}:{beta:boolean;active:boolean;days:number}){
 return <section className="sb-elite-card sb-premium-brand"><span className="sb-premium-kicker">СПОРТ · СООБЩЕСТВО · ВОЗМОЖНОСТИ</span><h2 className="sb-elite-heading">SPORTBUDDY<span>78</span><small>PREMIUM</small></h2><div className="sb-premium-status"><span>{beta?'Открытый сезон':active?'Premium активен':'Бесплатный тариф'}</span>{active&&days>0&&<strong>{days} дней</strong>}</div><p>{beta?'Premium бесплатно до 31 декабря 2026 включительно. Без оплаты и автоматических списаний.':active?'Ваши Premium-возможности доступны.':'Больше возможностей для спортивного сообщества.'}</p></section>;
}
export function RewardArtwork({kind,branded=false}:{kind:'box'|'tickets'|'premium'|'gear'|'discount'|'certificate';branded?:boolean}){
 return <div className={'sb-reward-art sb-reward-art-'+kind} role="img" aria-label="Иллюстрация примера награды">{branded&&(kind==='box'||kind==='gear')&&<img src="/elite/s78-original.png" alt="Оригинальная эмблема S78"/>}</div>;
}
export function BoxExamples(){
 return <section className="sb-box-examples"><div><h3 className="sb-elite-heading">ПРИМЕРЫ НАГРАД</h3><p>Иллюстрации возможных форматов, не подтверждённые предложения партнёров.</p></div><div className="sb-box-example-grid">
 {([{kind:'tickets',label:'Спортивные билеты'},{kind:'premium',label:'Дни Premium',note:'За медальные циклы'},{kind:'gear',label:'Экипировка'},{kind:'discount',label:'Партнёрские скидки'},{kind:'certificate',label:'Сертификаты',note:'Пример формата'}] as const).map(item=><article key={item.kind}><RewardArtwork kind={item.kind} branded={item.kind==='gear'}/><strong>{item.label}</strong>{'note' in item&&<small>{item.note}</small>}</article>)}
 </div></section>;
}
