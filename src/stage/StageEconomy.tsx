import {StageReferralPanel} from './StageReferralPanel';
import {benefitLabel} from '../lib/boxReview';
import {StageGuide} from './StageGuide';
import {BoxFulfillmentCard} from '../components/BoxFulfillmentCard';
import {fulfillmentLabels} from '../lib/boxFulfillment';
import {BoxVictory} from '../components/BoxVictory';
import {Modal} from '../components/Modal';
import type {RewardItem,PromoCode,BoxFulfillmentReason} from '../lib/types';
import {useEffect,useRef,useState} from 'react';
import {Gift,Lock,ShieldCheck} from 'lucide-react';
import {PremiumArtwork,PremiumPresentation,PremiumRewardExamples,PremiumToolbar} from './StagePremiumPresentation';
import {rewardCategoryArtwork} from '../lib/rewardArtwork';
import type {RussianModules} from '../services/russianModules';
import {useStageTrainerTask} from './useStageTrainerTask';
type Snapshot=Awaited<ReturnType<RussianModules['economy']['snapshot']>>;
type Promo=Awaited<ReturnType<RussianModules['economy']['loadCodes']>>[number];
export function StageEconomy({modules,onBack,onBusiness,rewardIntent,onBusyChange}:{modules:RussianModules;onBack:()=>void;onBusiness:()=>void;rewardIntent?:{id:string;eventId:string;notificationId?:string}|null;onBusyChange?:(busy:boolean)=>void}){
 const {busy,error,notice,setNotice,act}=useStageTrainerTask(modules);
 const [victory,setVictory]=useState<{item:RewardItem;workouts:number;promo?:PromoCode}|null>(null);
 const [opening,setOpening]=useState<number|null>(null);
 const [data,setData]=useState<Snapshot|null>(null),[promos,setPromos]=useState<Promo[]>([]),[code,setCode]=useState('');
 async function load(s:AbortSignal){const [d,p]=await Promise.all([modules.economy.snapshot(s),modules.economy.loadCodes(s)]);if(!s.aborted){setData(d);setPromos(p);}}
 useEffect(()=>{void act(load);},[modules]);
 const p=data?.premium,b=data?.box;
 // A prepaid renewal can outlast the welcome label. Refresh at both
 // boundaries, relative to the server snapshot, without dropping earned credits.
 useEffect(()=>{
  if(!b?.boxEligibleUntil)return;
  const end=Date.parse(b.boxEligibleUntil);
  const transition=b.boxWelcomeUntil?Math.min(end,Date.parse(b.boxWelcomeUntil)):end;
  let timer:number;
  const refresh=()=>{
   window.clearTimeout(timer);
   const now=Date.now()+(b.boxClockOffsetMs??0);
   if(transition>now){
    timer=window.setTimeout(refresh,Math.min(transition-now+50,2147483647));
    return;
   }
   if(busy||document.hidden)return;
   setData(old=>old?.box===b?{...old,box:{...b,boxWelcomeUntil:undefined,
    ...(now>=end?{boxEligibleUntil:undefined,totalWorkouts:0}:{})}}:old);
   if(b.boxClockOffsetMs!==undefined||now<end)void act(load);
  };
  refresh();
  document.addEventListener('visibilitychange',refresh);
  return()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',refresh);};
 },[b,busy]);
 const focused=useRef<string|null>(null);
 useEffect(()=>{onBusyChange?.(busy);return()=>onBusyChange?.(false);},[busy,onBusyChange]);
 useEffect(()=>{if(!rewardIntent||!b||busy||focused.current===rewardIntent.eventId)return;focused.current=rewardIntent.eventId;const owned=b.rewardItems.some(r=>r.id===rewardIntent.id);if(!owned){setNotice('Награда не найдена в вашем аккаунте.');return;}const target=document.getElementById('box-reward-'+rewardIntent.id);if(target instanceof HTMLDetailsElement){target.open=true;target.scrollIntoView({block:'start'});}
 if(rewardIntent.notificationId){const c=new AbortController();void modules.messaging.readNotification(rewardIntent.notificationId,c.signal).catch(()=>{});return()=>c.abort();}
 },[rewardIntent,b,busy,modules,setNotice]);
 function redeem(value:string){void act(async s=>{const r=await modules.economy.redeemOwn(value,s);if(!s.aborted){setCode('');setNotice('Начислено '+r.days+' дней Premium.');await load(s);}});}
 function updateFulfillment(item:RewardItem,action:'received'|'reported',reason?:BoxFulfillmentReason){
  if(!item.fulfillment)return;const revision=item.fulfillment.revision;
  void act(async s=>{const r=await modules.economy.updateFulfillment({id:item.id,revision,action,reason},s);if(!s.aborted){setData(old=>old?{...old,box:{...old.box,rewardItems:old.box.rewardItems.map(x=>x.id===r.id?{...x,fulfillment:r.fulfillment,...(x.usage?{usage:{confirmed:false,revision:0,updatedAt:null}}:{})}:x)}}:old);setNotice(action==='reported'?'Обращение сохранено. Проверяйте ответ в карточке награды.':'Получение подтверждено.');}});
 }
 function updateUsage(item:RewardItem,confirmed:boolean){
  if(item.fulfillment?.status!=='received'||!item.usage)return;
  const {revision}=item.usage,fulfillmentRevision=item.fulfillment.revision;
  void act(async s=>{const r=await modules.economy.updateUsage({id:item.id,fulfillmentRevision,revision,confirmed},s);if(!s.aborted){setData(old=>old?{...old,box:{...old.box,rewardItems:old.box.rewardItems.map(x=>x.id===r.id&&x.fulfillment?.revision===fulfillmentRevision?{...x,usage:r.usage}:x)}}:old);setNotice(confirmed?'Спасибо! Отметка сохранена.':'Отметка об использовании отменена.');}});
 }
 function open(index:number){void act(async s=>{setOpening(index);try{const r=await modules.economy.openOwn(index,s);if(!s.aborted){setData(old=>old?{...old,box:{...old.box,claimedBoxTiers:r.claimedBoxTiers,rewardItems:r.rewardItems}}:old);if(r.promo)setPromos(old=>[r.promo!,...old.filter(x=>x.code!==r.promo!.code)]);setNotice('Награда сохранена в разделе «Мои награды».');setVictory({item:r.wonItem,workouts:r.workouts,promo:r.promo});try{await load(s);}catch{if(!s.aborted)setNotice('Награда сохранена. Обновите данные для уточнения остатков.');}}}finally{if(!s.aborted)setOpening(null);}});}
 return <section className="stage-premium-root"><PremiumToolbar busy={busy} onBack={onBack} onBusiness={onBusiness} onRefresh={()=>void act(load)}/>{error&&<p role="alert">{error} При неопределённом результате обновите данные.</p>}{notice&&<p role="status">{notice}</p>}
 {p&&b&&<><PremiumPresentation p={p} goals={b.boxGoals} days={b.boxTrialDays} busy={busy} prepareCheckout={modules.economy.prepareCheckout} onRefresh={()=>void act(load)}/><StageReferralPanel source={modules.referrals}/><StageGuide id="premium"/>
 <section className="sb-elite-card sb-box-hero"><div className="sb-box-hero-copy"><span>КЛУБНАЯ ПРОГРАММА</span><h2 className="sb-elite-heading">SPORTBUDDY<span>78</span><small>BOX</small></h2><p>Твоя активность — реальные возможности.</p><b>{p.beta?'С 1 января 2027':!b.boxEnabled?'Временно недоступно':b.boxEligibleUntil?b.boxWelcomeUntil?'Стартовый Premium':'Оплаченный Premium':'Нужен стартовый или оплаченный Premium'}</b></div><PremiumArtwork kind="box"/></section>
 <section className="sb-elite-card p-4 space-y-3"><h3>Тренировки для BOX · {b.totalWorkouts}</h3>{b.boxEligibleUntil&&<p className="sb-box-note">Зачёт BOX до {new Date(b.boxEligibleUntil).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})} МСК</p>}<StageGuide id="box"/>{p.beta&&<p className="sb-box-note">Бесплатный период не входит в прогресс BOX.</p>}<div className="sb-box-tiers">{[7,14,28].map((key,i)=>{const n=b.boxGoals[i]!,claimed=b.claimedBoxTiers.includes(key),eligible=b.boxEnabled&&!p.beta&&b.premium&&!!b.boxEligibleUntil&&!claimed&&b.totalWorkouts>=n,waiting=eligible&&b.availableBoxTiers!==undefined&&!b.availableBoxTiers.includes(key),ready=eligible&&!waiting;return <article key={n} className={claimed?'is-obtained':''}><span className="sb-box-tier-num">BOX 0{i+1}</span><strong>{n}</strong><small>Тренировки</small><small>{claimed?'Открыт':waiting?'Ожидаем награду':b.totalWorkouts>=n?'Порог достигнут':'Осталось '+(n-b.totalWorkouts)}</small><button disabled={busy||!!victory||!ready} onClick={()=>open(i)}>{ready?<Gift size={16}/>:<Lock size={13}/>} {claimed?'Открыт':opening===i?'Подтверждаем…':waiting?'Нет наград':'Открыть'}</button></article>;})}</div><p className="sb-box-note"><ShieldCheck size={16}/> Стартовый Premium и оплаченная подписка дают доступ ко всем трём BOX. Засчитывается одна подтверждённая тренировка в день. При перерыве прогресс сгорает. Другие подарочные дни дают все функции Premium, кроме BOX.</p></section><PremiumRewardExamples/>
 <section className="sb-elite-card p-4 space-y-2"><h3>Мои награды</h3><p className="text-sm sb-elite-muted">Здесь остаются все полученные BOX, сроки и ответы поддержки — даже после окончания Premium. Уведомления о подарках доступны в центре уведомлений.</p>{!b.rewardItems.length&&<p>Пока нет открытых BOX.</p>}{b.rewardItems.map(r=><details key={r.id} id={'box-reward-'+r.id} className="post scroll-mt-24"><summary className="sb-fulfillment-summary"><span>{r.title}</span>{r.fulfillment&&<small className="block text-xs">{r.category==='premium'?(r.fulfillment.status==='received'?'Активировано':'Ожидает активации'):fulfillmentLabels[r.fulfillment.status]}</small>}</summary><div className="w-24 my-2"><PremiumArtwork kind={rewardCategoryArtwork(r.category)}/><small className="text-xs sb-elite-muted">Иллюстрация категории</small></div><p>{r.description}</p>{r.benefit&&<div className="sb-elite-card p-3 space-y-1"><strong>Ваша выгода{benefitLabel(r.benefit)?' · '+benefitLabel(r.benefit):''}</strong><p className="text-sm">{r.benefit.summary}</p></div>}<p>{r.location}</p>{r.provider&&<p><strong>Предоставляет:</strong> {r.provider}</p>}{r.redemptionInstructions&&<p><strong>Как получить:</strong> {r.redemptionInstructions}</p>}{r.validUntil&&<p><strong>Получить до:</strong> {new Date(r.validUntil).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} МСК</p>}<div className="sb-fulfillment-claim-code"><small>Внутренний код получения BOX — не билет или внешний ваучер</small><strong>{r.code}</strong></div><BoxFulfillmentCard item={r} busy={busy} onUpdate={(action,reason)=>updateFulfillment(r,action,reason)} onUsage={confirmed=>updateUsage(r,confirmed)}/></details>)}</section>
 <section className="sb-elite-card p-4 space-y-3"><h3>Промокоды и подарочные дни</h3>{p.beta&&<p>Активация заработанных промокодов с 1 января 2027 года.</p>}{promos.map(r=><article key={r.code} className="post"><strong>+{r.days} дней Premium</strong><p>{r.title}</p><small className="break-all">{r.code}</small><button disabled={busy||p.beta||!!r.usedAt} onClick={()=>redeem(r.code)}>{r.usedAt?'Активирован':'Активировать'}</button></article>)}<label>Ввести промокод<input disabled={busy||p.beta} value={code} maxLength={40} onChange={e=>setCode(e.target.value)}/></label><button disabled={busy||p.beta||!code.trim()} onClick={()=>redeem(code)}>Активировать промокод</button></section></>}
 {victory&&<Modal portal fullScreenOnMobile variant="elite" isOpen title="SPORTBUDDY78 BOX" onClose={()=>setVictory(null)} footer={<button type="button" className="sb-elite-action sb-victory-done" onClick={()=>setVictory(null)}>Готово</button>}><BoxVictory key={victory.item.id} item={victory.item} workouts={victory.workouts} promo={victory.promo}/></Modal>}
 </section>;
}

