import {StageGuide} from './StageGuide';
import {useEffect,useState} from 'react';
import {Gift,Lock,ShieldCheck} from 'lucide-react';
import {BoxExamples,RewardArtwork} from '../components/EliteProfile';
import type {RussianModules} from '../services/russianModules';
import {useStageTrainerTask} from './useStageTrainerTask';
type Snapshot=Awaited<ReturnType<RussianModules['economy']['snapshot']>>;
type Promo=Awaited<ReturnType<RussianModules['economy']['loadCodes']>>[number];
const money=(n:number)=>n.toLocaleString('ru-RU')+' ₽';
const date=(v?:string)=>v?new Date(v).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'}):'—';
export function StageEconomy({modules,onBack,onBusiness}:{modules:RussianModules;onBack:()=>void;onBusiness:()=>void}){
 const {busy,error,notice,setNotice,act}=useStageTrainerTask(modules);
 const [data,setData]=useState<Snapshot|null>(null),[promos,setPromos]=useState<Promo[]>([]),[code,setCode]=useState('');
 async function load(s:AbortSignal){const [d,p]=await Promise.all([modules.economy.snapshot(s),modules.economy.loadCodes(s)]);if(!s.aborted){setData(d);setPromos(p);}}
 useEffect(()=>{void act(load);},[modules]);
 const p=data?.premium,b=data?.box;
 function redeem(value:string){void act(async s=>{const r=await modules.economy.redeemOwn(value,s);if(!s.aborted){setCode('');setNotice('Начислено '+r.days+' дней Premium.');await load(s);}});}
 function open(index:number){void act(async s=>{const r=await modules.economy.openOwn(index,s);if(!s.aborted){setNotice('Получена награда: '+r.wonItem.title);await load(s);}});}
 return <section className="panel space-y-3"><button disabled={busy} onClick={onBack}>К профилю</button><button disabled={busy} onClick={onBusiness}>Кабинет партнёра</button><button disabled={busy} onClick={()=>void act(load)}>Обновить</button>{error&&<p role="alert">{error} При неопределённом результате обновите данные.</p>}{notice&&<p role="status">{notice}</p>}
 {p&&b&&<><section className="sb-elite-card p-4 space-y-3"><p className="sb-elite-muted">SPORTBUDDY78 / CLUB</p><h2 className="sb-elite-heading">PREMIUM</h2><StageGuide id="premium"/><strong>{p.beta?'Бесплатный доступ в бета-версии':p.active?'Подписка активна':'Подписка не активна'}</strong><p>{p.beta?'До 31 декабря 2026 включительно · Москва':'Действует до '+date(p.effectiveUntil)}</p><p className="muted">Условия и цены получены с сервера. Оплата на закрытом стенде отключена.</p><div className="grid grid-cols-2 gap-3"><article className="post"><small>30 дней</small><h3>{money(p.monthlyRub)}</h3><button disabled>Оплата недоступна</button></article><article className="post"><small>365 дней</small><h3>{money(p.yearlyRub)}</h3><button disabled>Оплата недоступна</button></article></div></section>
 <section className="sb-elite-card sb-box-hero"><div className="sb-box-hero-copy"><span>КЛУБНАЯ ПРОГРАММА</span><h2 className="sb-elite-heading">SPORTBUDDY<span>78</span><small>BOX</small></h2><p>Тренировки, прогресс и награды.</p><b>{p.beta?'С 1 января 2027':b.boxEnabled?'Награды за тренировки':'Временно недоступно'}</b></div><RewardArtwork branded kind="box"/></section>
 <section className="sb-elite-card p-4 space-y-3"><h3>Подтверждённые тренировки: {b.totalWorkouts}</h3><StageGuide id="box"/>{p.beta&&<p className="sb-box-note">До запуска BOX не выдаются. Прогресс сохраняется.</p>}<div className="sb-box-tiers">{[7,14,28].map((n,i)=>{const claimed=b.claimedBoxTiers.includes(n),ready=b.boxEnabled&&!p.beta&&b.premium&&!claimed&&b.totalWorkouts>=n;return <article key={n} className={claimed?'is-obtained':''}><span className="sb-box-tier-num">BOX 0{i+1}</span><strong>{n}</strong><small>тренировок</small><small>{claimed?'Получено':b.totalWorkouts>=n?'Порог достигнут':'Осталось '+(n-b.totalWorkouts)}</small><button disabled={busy||!ready} onClick={()=>open(i)}>{ready?<Gift size={16}/>:<Lock size={13}/>} {claimed?'Получено':'Открыть'}</button></article>;})}</div><p className="sb-box-note"><ShieldCheck size={16}/> Только подтверждённые сервером тренировки.</p></section><BoxExamples/>
 <section className="sb-elite-card p-4 space-y-2"><h3>Мои награды</h3>{!b.rewardItems.length&&<p>Пока нет полученных наград.</p>}{b.rewardItems.map(r=><details key={r.id} className="post"><summary>{r.title}</summary><p>{r.description}</p><p>{r.location}</p><small>Код получения</small><strong className="break-all">{r.code}</strong></details>)}</section>
 <section className="sb-elite-card p-4 space-y-3"><h3>Промокоды и подарочные дни</h3>{p.beta&&<p>Активация заработанных промокодов с 1 января 2027 года.</p>}{promos.map(r=><article key={r.code} className="post"><strong>+{r.days} дней Premium</strong><p>{r.title}</p><small className="break-all">{r.code}</small><button disabled={busy||p.beta||!!r.usedAt} onClick={()=>redeem(r.code)}>{r.usedAt?'Активирован':'Активировать'}</button></article>)}<label>Ввести промокод<input disabled={busy||p.beta} value={code} maxLength={40} onChange={e=>setCode(e.target.value)}/></label><button disabled={busy||p.beta||!code.trim()} onClick={()=>redeem(code)}>Активировать промокод</button></section></>}
 </section>;
}
