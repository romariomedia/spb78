import {useState} from 'react';
import {Flag,Medal,ChevronDown,Check,LockKeyhole,Mountain,Dumbbell,Gift,Package,ArrowLeft,ArrowRight} from 'lucide-react';
import type {CSSProperties} from 'react';
import {PROFILE_LEVEL_BANDS,cycleRewards} from '../lib/eliteProfile';
import {MEDAL_TIERS,type MedalProgress} from '../lib/medals';
import {ASCENT_TARGET,ASCENT_PREMIUM_DAYS,ASCENT_MAX_LEVEL,ASCENT_LEVELS,ascentRequirement} from '../../shared/ascent-policy.js';
import type {AscentState} from '../services/russianSportId';
import {Modal} from '../components/Modal';
import {isBetaActive} from '../lib/release';
import landscape from './ascent.webp?url';
import './StageAscent.css';

/** Illustration of the server-confirmed lifetime level; no client-issued XP or reward. */
const points=[{x:12,y:88,level:1},{x:27,y:73,level:6},{x:41,y:57,level:11},{x:54,y:42,level:16},{x:68,y:27,level:21},{x:82,y:14,level:26},{x:89,y:7,level:30}];
const routeAspect=300/340;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
function lineStyle(a:typeof points[number],b:typeof points[number],portion=1):CSSProperties{
 const dx=b.x-a.x,dy=(b.y-a.y)/routeAspect;
 return {left:a.x+'%',top:a.y+'%',width:Math.hypot(dx,dy)*portion+'%',transform:`rotate(${Math.atan2(dy,dx)}rad)`};
}
const bandFor=(value:number)=>PROFILE_LEVEL_BANDS.find(b=>value>=b.from&&value<=b.to)!;
function track(value:number,from:number,to:number){return {value:Math.max(0,Math.min(to-from,value-from)),max:to-from,remaining:Math.max(0,to-value)};}
const merchLabels={pending:'Ожидает подготовки',ready:'Готов к выдаче',fulfilled:'Выдан'} as const;
export function StageAscent({progress,ascent,showRoadmap,onToggleRoadmap,onClaim,busy=false}:{progress:MedalProgress;ascent:AscentState|null;showRoadmap:boolean;onToggleRoadmap:()=>void;onClaim:()=>void;busy?:boolean}){
 const [selected,setSelected]=useState<number|null>(null);
 const tier=MEDAL_TIERS[progress.tier];
 const level=ascent?.level??1,band=bandFor(level),current=ascentRequirement(level),nextLevel=level<ASCENT_MAX_LEVEL?ascentRequirement(level+1):null;
 const medalTrack=nextLevel&&ascent?track(ascent.medals,current.medals,nextLevel.medals):null;
 const trainingTrack=nextLevel&&ascent?track(ascent.workouts,current.workouts,nextLevel.workouts):null;
 const position=level+(medalTrack&&trainingTrack?Math.min(medalTrack.value/medalTrack.max,trainingTrack.value/trainingTrack.max):0);
 const next=points.findIndex(q=>q.level>position),i=next<0?points.length-2:Math.max(0,next-1);
 const a=points[i]!,b=points[i+1]!,fraction=clamp((position-a.level)/(b.level-a.level));
 const marker={left:(a.x+(b.x-a.x)*fraction)+'%',top:(a.y+(b.y-a.y)*fraction)+'%'};
 const goal=selected===null?null:ascentRequirement(selected);
 return <section className="stage-ascent" aria-label="Спортивный прогресс">
  <div className="stage-ascent-heading"><div><h2 className="sb-elite-heading">ПУТЬ К ВЕРШИНЕ</h2><p>Медали + подтверждённые тренировки</p></div><Mountain size={26} aria-hidden/></div>
  {!ascent?<p role="status" className="stage-ascent-unavailable">Подтверждённый прогресс временно недоступен. Обновите профиль.</p>:<>
  <div className="stage-ascent-level"><div><small>Уровень</small><strong>{String(level).padStart(2,'0')}</strong></div><div><h3>{band.name}</h3><span>{ascent.medals.toLocaleString('ru-RU')} медалей · {ascent.workouts.toLocaleString('ru-RU')} трен.</span><small>{level===ASCENT_MAX_LEVEL?'Вершина достигнута!':'До вершины — уровень 30'}</small></div></div>
  <div className="stage-ascent-map" role="group" aria-label={`Маршрут к вершине, уровень ${level}, ${band.name}. ${ascent.medals} медалей, ${ascent.workouts} тренировок. ${level>=30?'Вершина достигнута.':`До вершины ${Math.max(0,ASCENT_TARGET.medals-ascent.medals)} медалей и ${Math.max(0,ASCENT_TARGET.workouts-ascent.workouts)} тренировок.`}`}>
   <img src={landscape} alt="" width={800} height={1067} loading="lazy" decoding="async"/>
   <div className="stage-ascent-map-shade" aria-hidden/>
   <div className="stage-ascent-route">
    {points.slice(0,-1).map((q,j)=>{const end=points[j+1]!,passed=clamp((position-q.level)/(end.level-q.level));return <div key={q.level}><span className="stage-ascent-line" style={lineStyle(q,end)}/><span className="stage-ascent-line stage-ascent-line-done" style={lineStyle(q,end,passed)}/></div>;})}
    {PROFILE_LEVEL_BANDS.map((group,j)=>{const q=points[j]!,active=band.name===group.name;return <div className="stage-ascent-stop" data-side={j<4?'right':'left'} data-state={active?'current':level>group.to?'earned':'future'} key={group.name} style={{left:q.x+'%',top:q.y+'%'}}><span className="stage-ascent-node">{level>group.to?<Check size={11}/>:null}</span><button type="button" className="stage-ascent-label" aria-haspopup="dialog" onClick={()=>setSelected(group.from)}><strong>{group.name}</strong><small>{group.from}–{group.to}</small></button></div>;})}
    <button type="button" aria-label="Вершина, уровень 30" aria-haspopup="dialog" onClick={()=>setSelected(ASCENT_MAX_LEVEL)} className="stage-ascent-summit" data-reached={level>=30} style={{left:points[6]!.x+'%',top:points[6]!.y+'%'}}><Flag size={19}/></button>
    <span className="stage-ascent-marker" style={marker} data-level={level}/>
   </div>
  </div>
  {nextLevel&&medalTrack&&trainingTrack?<div className="stage-ascent-next"><div><strong>До уровня {level+1}</strong><span>Нужны оба условия</span></div><section className="stage-ascent-dual-track"><div><Medal size={17}/> Медали <strong>{ascent.medals} / {nextLevel.medals}</strong></div><progress aria-label="Медали до следующего уровня" value={medalTrack.value} max={medalTrack.max}/><small>{medalTrack.remaining?`Ещё ${medalTrack.remaining} мед.`:'Условие выполнено'}</small></section><section className="stage-ascent-dual-track"><div><Dumbbell size={17}/> Тренировки <strong>{ascent.workouts} / {nextLevel.workouts}</strong></div><progress aria-label="Тренировки до следующего уровня" value={trainingTrack.value} max={trainingTrack.max}/><small>{trainingTrack.remaining?`Ещё ${trainingTrack.remaining} трен.`:'Условие выполнено'}</small></section></div>:<p className="stage-ascent-success"><Check size={18}/> Все 30 уровней пройдены.</p>}
  <button type="button" className="stage-ascent-more" onClick={onToggleRoadmap} aria-expanded={showRoadmap} aria-controls="stage-ascent-levels">{showRoadmap?'Свернуть маршрут':'Все 30 уровней'}<ChevronDown size={18}/></button>
  {showRoadmap&&<div className="stage-ascent-road" id="stage-ascent-levels">{[...PROFILE_LEVEL_BANDS].reverse().map(group=><div key={group.name} className="stage-ascent-road-band" data-state={band.name===group.name?'current':level>group.to?'earned':'future'}><h3>{group.name}<small>{group.from}–{group.to}</small></h3><div className="stage-ascent-road-levels">{ASCENT_LEVELS.filter(l=>l.level>=group.from&&l.level<=group.to).reverse().map(l=>{const state=l.level===level?'current':l.level<level?'earned':'future';return <button type="button" key={l.level} onClick={()=>setSelected(l.level)} aria-haspopup="dialog" className="stage-ascent-road-level" data-state={state} aria-label={`Уровень ${l.level}, ${l.medals} медалей, ${l.workouts} тренировок`}><span className="stage-ascent-road-dot">{state==='earned'?<Check size={13}/>:state==='future'?<LockKeyhole size={12}/>:<span/>}</span><strong>Уровень {l.level}</strong><small>{l.medals} мед. · {l.workouts} трен.</small>{state==='current'&&<span className="stage-ascent-here">Сейчас</span>}</button>;})}</div></div>)}</div>}
  <div className="stage-ascent-summit-reward"><div className="stage-ascent-summit-kicker"><Flag size={20}/> НАГРАДА ВЕРШИНЫ · 30 УРОВЕНЬ</div><div className="stage-ascent-summit-prizes"><div><Gift size={26}/><strong>{ASCENT_PREMIUM_DAYS} дней</strong><small>Premium бесплатно</small></div><div><Package size={26}/><strong>Мерч SB78</strong><small>Фирменная награда</small></div></div><p>{ASCENT_TARGET.medals} медалей за вход + {ASCENT_TARGET.workouts} подтверждённых тренировок. Награда один раз на аккаунт. Подарочные дни не дают право на BOX.</p>
  {ascent.reward?<><p role="status" className="stage-ascent-success"><Check size={18}/> {ASCENT_PREMIUM_DAYS} дней начислено. Premium до {new Date(ascent.reward.premiumUntil).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'})}.</p><p><strong>Мерч: {merchLabels[ascent.reward.merchStatus]}.</strong> {ascent.reward.merchStatus!=='fulfilled'?'По выдаче свяжитесь с поддержкой SportBuddy78.':''}</p></>:!ascent.rewardEnabled?<p role="status">Выдача награды пока не активирована. Прогресс сохраняется.</p>:ascent.eligible?<button type="button" className="sb-elite-action" disabled={busy} onClick={onClaim}>{busy?'Проверяем…':'Получить награду вершины'}</button>:level===ASCENT_MAX_LEVEL?<p role="status">Для этого аккаунта награда недоступна.</p>:<p>До вершины: {Math.max(0,ASCENT_TARGET.medals-ascent.medals)} мед. · {Math.max(0,ASCENT_TARGET.workouts-ascent.workouts)} трен.</p>}</div>
  <Modal variant="elite" isOpen={selected!==null} title={selected!==null?`${bandFor(selected).name} · Уровень ${selected}`:'Уровень'} onClose={()=>setSelected(null)} footer={<div className="stage-ascent-detail-actions"><button type="button" aria-label="Предыдущий уровень" disabled={selected===null||selected<=1} onClick={()=>setSelected(v=>Math.max(1,(v??1)-1))}><ArrowLeft size={18}/></button><button type="button" aria-label="Следующий уровень" disabled={selected===null||selected>=ASCENT_MAX_LEVEL} onClick={()=>setSelected(v=>Math.min(ASCENT_MAX_LEVEL,(v??1)+1))}><ArrowRight size={18}/></button></div>}>
   {goal&&selected!==null&&<div className="stage-ascent-detail"><p>{selected===1?'Стартовый уровень доступен сразу.':'Выполни оба накопительных условия.'}</p><div><Medal size={22}/><span><span>Медалей за вход для уровня · {goal.medals}</span><strong>{ascent.medals} / {goal.medals} · {ascent.medals>=goal.medals?'Выполнено':`Осталось ${goal.medals-ascent.medals} мед.`}</strong></span></div><div><Dumbbell size={22}/><span><span>Подтверждённых тренировок · {goal.workouts}</span><strong>{ascent.workouts} / {goal.workouts} · {ascent.workouts>=goal.workouts?'Выполнено':`Осталось ${goal.workouts-ascent.workouts} трен.`}</strong></span></div><p>{level>=selected?'Уровень достигнут.':'Уровень откроется после выполнения обоих условий.'}</p>{selected===ASCENT_MAX_LEVEL&&<p><strong>Награда: {ASCENT_PREMIUM_DAYS} дней Premium и фирменный мерч SB78.</strong> Выдача однократная при активированной программе.</p>}</div>}
  </Modal>
  </>}
  <section className="stage-ascent-cycle" aria-label={progress.tier==='gold'?'Золотой цикл':progress.tier==='silver'?'Серебряный цикл':'Бронзовый цикл'}>
   <div className="stage-ascent-cycle-head"><Medal className={'sb-medal-tone-'+tier.id} size={29}/><div><small>Текущий медальный цикл</small><h3>{tier.name}</h3></div><strong>+{tier.rewardDays}<small>дней Premium</small></strong></div>
   <div className="stage-ascent-cycle-track"><p>Дни входа: {Math.min(progress.cycleDays,tier.daysRequired)} / {tier.daysRequired}</p><progress aria-label="Дни входа" value={Math.min(progress.cycleDays,tier.daysRequired)} max={tier.daysRequired}/></div>
   {tier.workoutsRequired>0&&<div className="stage-ascent-cycle-track"><p>Подтверждённые тренировки: {Math.min(progress.cycleWorkouts,tier.workoutsRequired)} / {tier.workoutsRequired}</p><progress aria-label="Подтверждённые тренировки" value={Math.min(progress.cycleWorkouts,tier.workoutsRequired)} max={tier.workoutsRequired}/></div>}
   <p>{tier.windowDays?`За последние ${tier.windowDays} календарных дней (МСК). Допустимо пропустить до ${tier.windowDays-tier.daysRequired} дней.`:`${tier.daysRequired} дней подряд (МСК).`} После награды начинается новый цикл; накопительный путь к вершине не сбрасывается.</p>
  </section>
  <div className="stage-ascent-rewards"><h3>Подарочные дни Premium</h3>{cycleRewards.map(c=><div className="stage-ascent-reward" key={c.tier}><Medal size={22} className={'sb-medal-tone-'+c.tier}/><div><strong>{c.name}</strong><small>{c.windowDays?`${c.daysRequired} из ${c.windowDays} дней`:`${c.daysRequired} дней подряд`}{c.workoutsRequired?' + '+c.workoutsRequired+' трен.':''}</small></div><strong>+{c.rewardDays} дн.</strong></div>)}<p>Одна медаль за вход в сутки по Москве. За завершённый цикл получаешь все возможности Premium, кроме призовых BOX.</p>{isBetaActive()&&<p>Коды сохраняются; активация с 1 января 2027.</p>}</div>
 </section>;
}
