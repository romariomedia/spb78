import {Flag,Medal,ChevronDown,Check,LockKeyhole,Mountain} from 'lucide-react';
import type {CSSProperties} from 'react';
import {PROFILE_LEVEL_BANDS,MEDALS_PER_LEVEL,profileActivityProgress,cycleRewards} from '../lib/eliteProfile';
import {MEDAL_TIERS,type MedalProgress} from '../lib/medals';
import {isBetaActive} from '../lib/release';
import landscape from './ascent.webp?url';

/** The route is an illustration of the real medal-level formula, not a GPS/XP track. */
const points=[{x:12,y:88,level:1},{x:27,y:73,level:6},{x:41,y:57,level:11},{x:54,y:42,level:16},{x:68,y:27,level:21},{x:82,y:14,level:26},{x:89,y:7,level:30}];
const routeAspect=300/340;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
function lineStyle(a:typeof points[number],b:typeof points[number],portion=1):CSSProperties{
 const dx=b.x-a.x,dy=(b.y-a.y)/routeAspect;
 return {left:a.x+'%',top:a.y+'%',width:Math.hypot(dx,dy)*portion+'%',transform:`rotate(${Math.atan2(dy,dx)}rad)`};
}
export function StageAscent({progress,showRoadmap,onToggleRoadmap}:{progress:MedalProgress;showRoadmap:boolean;onToggleRoadmap:()=>void}){
 const p=profileActivityProgress(progress),position=Math.min(30,1+p.total/MEDALS_PER_LEVEL),tier=MEDAL_TIERS[progress.tier];
 const next=points.findIndex(q=>q.level>position),i=next<0?points.length-2:Math.max(0,next-1);
 const a=points[i]!,b=points[i+1]!,fraction=clamp((position-a.level)/(b.level-a.level));
 const marker={left:(a.x+(b.x-a.x)*fraction)+'%',top:(a.y+(b.y-a.y)*fraction)+'%'};
 return <section className="stage-ascent" aria-label="Спортивный прогресс">
  <div className="stage-ascent-heading"><div><h2 className="sb-elite-heading">ПУТЬ К ВЕРШИНЕ</h2><p>Твой спортивный прогресс</p></div><Mountain size={26} aria-hidden/></div>
  <div className="stage-ascent-level"><div><small>Уровень</small><strong>{String(p.level).padStart(2,'0')}</strong></div><div><h3>{p.band.name}</h3><span>{p.total.toLocaleString('ru-RU')} медалей за вход</span><small>{p.level>=30?'Маршрут пройден · путь продолжается':'До вершины — уровень 30'}</small></div></div>
  <div className="stage-ascent-map" role="img" aria-label={`Маршрут к вершине, уровень ${p.level}, ${p.band.name}. ${p.level>=30?'Вершина достигнута.':`До 30 уровня ${Math.max(0,29*MEDALS_PER_LEVEL-p.total)} медалей.`}`}>
   <img src={landscape} alt="" width={800} height={1067} loading="lazy" decoding="async"/>
   <div className="stage-ascent-map-shade" aria-hidden/>
   <div className="stage-ascent-route" aria-hidden>
    {points.slice(0,-1).map((q,j)=>{const end=points[j+1]!,passed=clamp((position-q.level)/(end.level-q.level));return <div key={q.level}><span className="stage-ascent-line" style={lineStyle(q,end)}/><span className="stage-ascent-line stage-ascent-line-done" style={lineStyle(q,end,passed)}/></div>;})}
    {PROFILE_LEVEL_BANDS.map((band,j)=>{const q=points[j]!,active=p.band.name===band.name;return <div className="stage-ascent-stop" data-side={j<4?'right':'left'} data-state={active?'current':p.level>band.to?'earned':'future'} key={band.name} style={{left:q.x+'%',top:q.y+'%'}}><span className="stage-ascent-node">{p.level>band.to?<Check size={11}/>:null}</span><span className="stage-ascent-label"><strong>{band.name}</strong><small>{band.from}–{band.to}</small></span></div>;})}
    <span className="stage-ascent-summit" data-reached={p.level>=30} style={{left:points[6]!.x+'%',top:points[6]!.y+'%'}}><Flag size={19}/></span>
    <span className="stage-ascent-marker" style={marker} data-level={p.level}/>
   </div>
  </div>
  <div className="stage-ascent-next"><div><strong>До уровня {p.level+1}</strong><span>Ещё {p.remaining} мед.</span></div><progress aria-label="Медали до следующего уровня" value={p.earned} max={MEDALS_PER_LEVEL}/><small>{p.earned} / {MEDALS_PER_LEVEL} медалей · каждые 7 медалей повышают уровень</small></div>
  <button type="button" className="stage-ascent-more" onClick={onToggleRoadmap} aria-expanded={showRoadmap} aria-controls="stage-ascent-levels">{showRoadmap?'Свернуть маршрут':'Все 30 уровней'}<ChevronDown size={18}/></button>
  {showRoadmap&&<div className="stage-ascent-road" id="stage-ascent-levels">{[...p.levels].reverse().map(band=><div key={band.name} className="stage-ascent-road-band" data-state={p.band.name===band.name?'current':p.level>band.to?'earned':'future'}><h3>{band.name}<small>{band.from}–{band.to}</small></h3><div className="stage-ascent-road-levels">{[...band.items].reverse().map(l=><div key={l.value} className="stage-ascent-road-level" data-state={l.state} aria-label={`Уровень ${l.value}, ${l.medals} медалей`}><span className="stage-ascent-road-dot">{l.state==='earned'?<Check size={13}/>:l.state==='future'?<LockKeyhole size={12}/>:<span/>}</span><strong>Уровень {l.value}</strong><small>{l.medals} мед.</small>{l.state==='current'&&<span className="stage-ascent-here">Сейчас</span>}</div>)}</div></div>)}{p.level>30&&<p>Ваш уровень {p.level}. После 30-го уровень продолжает расти.</p>}</div>}
  <section className="stage-ascent-cycle" aria-label={progress.tier==='gold'?'Золотой цикл':progress.tier==='silver'?'Серебряный цикл':'Бронзовый цикл'}>
   <div className="stage-ascent-cycle-head"><Medal className={'sb-medal-tone-'+tier.id} size={29}/><div><small>Текущий медальный цикл</small><h3>{tier.name}</h3></div><strong>+{tier.rewardDays}<small>дней Premium</small></strong></div>
   <div className="stage-ascent-cycle-track"><p>Дни входа: {Math.min(progress.cycleDays,tier.daysRequired)} / {tier.daysRequired}</p><progress aria-label="Дни входа" value={Math.min(progress.cycleDays,tier.daysRequired)} max={tier.daysRequired}/></div>
   {tier.workoutsRequired>0&&<div className="stage-ascent-cycle-track"><p>Подтверждённые тренировки: {Math.min(progress.cycleWorkouts,tier.workoutsRequired)} / {tier.workoutsRequired}</p><progress aria-label="Подтверждённые тренировки" value={Math.min(progress.cycleWorkouts,tier.workoutsRequired)} max={tier.workoutsRequired}/></div>}
   <p>{tier.windowDays?`За последние ${tier.windowDays} календарных дней (МСК). Допустимо пропустить до ${tier.windowDays-tier.daysRequired} дней.`:`${tier.daysRequired} дней подряд (МСК).`} После награды начинается новый цикл.</p>
  </section>
  <div className="stage-ascent-rewards"><h3>Подарочные дни Premium</h3>{cycleRewards.map(c=><div className="stage-ascent-reward" key={c.tier}><Medal size={22} className={'sb-medal-tone-'+c.tier}/><div><strong>{c.name}</strong><small>{c.windowDays?`${c.daysRequired} из ${c.windowDays} дней`:`${c.daysRequired} дней подряд`}{c.workoutsRequired?' + '+c.workoutsRequired+' трен.':''}</small></div><strong>+{c.rewardDays} дн.</strong></div>)}<p>Награды за завершённые медальные циклы, а не за номер уровня.</p>{isBetaActive()&&<p>Коды сохраняются; активация с 1 января 2027.</p>}</div>
 </section>;
}
