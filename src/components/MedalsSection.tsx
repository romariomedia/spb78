import { isBetaActive } from '../lib/release';
import React, { useRef,useState } from 'react';
import { EliteProfileProgress } from './EliteProfile';
import { Award, Check, Gift, Info } from 'lucide-react';
import { UserProfile } from '../lib/types';
import { MEDAL_TIERS, TIER_ORDER, MedalTier } from '../lib/medals';
import { profileMedals, claimDailyMedal, medalDayKey, totalMedals, syncProfileMedals } from '../services/medals';

function Medal({tier, large=false}: {tier:MedalTier;large?:boolean}) {
  return <div className={`sb-medal sb-medal-${tier} ${large?'sb-medal-large':''}`} aria-label={`Медаль: ${MEDAL_TIERS[tier].name}`} role="img">
    <div className="sb-medal-ribbon"/><div className="sb-medal-face"><Award aria-hidden="true"/><span>SPORTBUDDY · 78</span></div>
  </div>;
}
interface Props {user:UserProfile;onUpdateUser:(user:UserProfile)=>void;onOpenModal:(title:string,subtitle:string,content:React.ReactNode)=>void;claimMedal?:typeof claimDailyMedal}
export function MedalsSection({user,onUpdateUser,onOpenModal,claimMedal=claimDailyMedal}:Props) {
  const [busy,setBusy]=useState(false);
  const claimBusy=useRef(false);
  const [notice,setNotice]=useState('');
  const [rules,setRules]=useState(false);
  const [roadmap,setRoadmap]=useState(false);
  const p=profileMedals(user),cfg=MEDAL_TIERS[p.tier],total=totalMedals(p);
  const claimed=p.lastClaimDayKey===medalDayKey();
  const claim=async()=>{
    if(claimBusy.current||claimed)return;claimBusy.current=true;setBusy(true);
    try {
      const result=await claimMedal(user);setNotice(result.message);
      if(!result.ok)return;
      onUpdateUser(syncProfileMedals({...user,medalProgress:result.progress}));
      if(result.rewardGiven)onOpenModal('Твой ритм. Твоя награда.',result.message,
        <div className="text-center py-5 space-y-5"><Medal tier={result.tierEarned || p.tier} large/>
          {result.promoted&&result.newTier&&<p className="text-lime-300">Открыт уровень «{MEDAL_TIERS[result.newTier].name}»</p>}
          {result.promo&&<div className="rounded-2xl bg-slate-950 p-4"><p>{result.promo.days} дней Premium</p><p className="font-mono break-all mt-2">{result.promo.code}</p><p className="text-xs text-slate-400 mt-2">{isBetaActive() ? 'Код сохранён. Активация — с 1 января 2027 года.' : 'Активируйте код в разделе наград профиля.'}</p></div>}
        </div>);
    } finally {claimBusy.current=false;setBusy(false);}
  };
  return <div className="sb-profile-medal-stack"><EliteProfileProgress progress={p} showRoadmap={roadmap} onToggleRoadmap={()=>setRoadmap(value=>!value)}/><section className="sb-medal-showcase sb-elite-card" aria-label="Коллекция медалей">
    <div className="flex justify-between items-start gap-3"><div><p className="text-[10px] tracking-[.2em] text-slate-400 uppercase">Твой личный рекорд</p><h3 className="sb-elite-heading text-xl font-bold text-white mt-1">КОЛЛЕКЦИЯ МЕДАЛЕЙ</h3></div><button aria-label="Правила наград" aria-expanded={rules} onClick={()=>setRules(!rules)} className="p-3 rounded-xl bg-white/5"><Info size={18}/></button></div>
    <div className="sb-medal-hero"><Medal tier={p.tier} large/><div><p className="text-sm text-slate-400">Текущий медальный ранг</p><p className="sb-elite-heading text-3xl font-extrabold text-white mt-1">{cfg.name}</p><p className="text-xs text-slate-300 mt-2">В коллекции: {total}</p></div></div>
    <div className="grid grid-cols-3 gap-2">{TIER_ORDER.map(t=><div key={t} className={`sb-medal-shelf ${p.tier===t?'sb-medal-current':''}`}><Medal tier={t}/><p className="text-xs font-semibold mt-2">{MEDAL_TIERS[t].name}</p><p className="text-lg font-bold">{p.totals[t]}</p></div>)}</div>
    <div className="rounded-2xl bg-slate-950/60 border border-white/10 p-4 space-y-3"><div className="flex justify-between text-xs"><span>Цикл «{cfg.name}»</span><span>{Math.min(p.cycleDays,cfg.daysRequired)} / {cfg.daysRequired} дней{cfg.windowDays?' за '+cfg.windowDays+' дней':''}</span></div><div className="grid grid-cols-7 gap-1.5">{Array.from({length:cfg.daysRequired},(_,i)=><div key={i} className={`sb-medal-day ${i<p.cycleDays?'sb-medal-day-done':''}`}>{i<p.cycleDays?<Check size={15}/>:i+1}</div>)}</div>{cfg.workoutsRequired>0&&<p className="text-xs text-slate-300">Подтверждённые тренировки: {Math.min(p.cycleWorkouts,cfg.workoutsRequired)} / {cfg.workoutsRequired}</p>}<p className="text-xs text-slate-300 flex gap-2"><Gift size={16} className="shrink-0 text-lime-300"/>{cfg.rewardDays} дней Premium за завершённый цикл</p></div>
    {rules&&<div className="text-xs leading-relaxed text-slate-300 space-y-2 rounded-2xl bg-white/5 p-4"><p>День считается с 00:00 до 23:59 по Москве. Медаль начисляется автоматически при входе с подключением к серверу.</p><p>Уровень активности растёт от общего числа медалей и не снижается. Пропуск календарного дня сбрасывает только серию Бронзы и Серебра, но сохраняет коллекцию и открытый ранг.</p><p>Бронза: 7 дней подряд → 5 дней Premium. Для перехода в Серебро нужна хотя бы одна подтверждённая тренировка.</p><p>Серебро: 7 дней подряд и 3 тренировки в цикле → 7 дней Premium и Золото. Золото: не менее 25 разных дней входа и 14 подтверждённых тренировок за последние 30 календарных дней → 30 дней Premium. Допустимо пропустить до 5 дней; старые дни и тренировки выходят из периода. После награды учитывается только новая активность.</p><p>После завершения цикла начинается новый. Промокоды доступны в разделе наград. Тренировки и их подтверждение учитывает сервер.</p></div>}
    <button onClick={claim} disabled={busy||claimed} className="sb-elite-action w-full rounded-2xl py-3.5 px-4 font-bold text-sm disabled:bg-white/5 disabled:text-slate-300">{busy?'Получаем награду…':claimed?'✓ Сегодняшняя медаль в коллекции':'Получить ежедневную медаль'}</button>
    <p role="status" className="text-xs text-center text-slate-400">{notice||`Всего ${total} медалей · Культ спорта и здоровых отношений`}</p>
  </section></div>;
}
