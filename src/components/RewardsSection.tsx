import {benefitLabel} from '../lib/boxReview';
import { isBetaActive } from '../lib/release';
import React, { useRef,useState } from 'react';
import {fulfillmentLabels} from '../lib/boxFulfillment';
import {BoxVictory} from './BoxVictory';
import { Gift, ShieldCheck, MapPin, Package, ChevronRight, Lock } from 'lucide-react';
import type {UserProfile,RewardItem} from '../lib/types';
import {SPORTBUDDY_BOX_TIERS,openSportBuddyBox} from '../services/rewards';
import {isPremiumActive} from '../services/promo';
import {boxTierState} from '../lib/eliteProfile';
import {BoxExamples,RewardArtwork} from './EliteProfile';
import {CollapsibleCard} from './CollapsibleCard';
interface Props{boxEnabled?:boolean;availableBoxTiers?:number[];user:UserProfile;onUpdateUser:(u:UserProfile)=>void;onOpenModal:(title:string,subtitle:string,content:React.ReactNode)=>void;openReward?:typeof openSportBuddyBox;serverAccess?:{beta:boolean;active:boolean}}
const rewardName=(r:RewardItem)=>r.category==='ticket'?'Спортивный билет':r.category==='gear'?'Экипировка':r.category==='premium'?'Дни Premium':r.category==='certificate'?'Сертификат':'Купон';
const artwork=(r:RewardItem)=>r.category==='ticket'?'tickets':r.category==='gear'?'gear':r.category==='premium'||r.category==='certificate'?'certificate':'discount';
function RewardDetails({item}:{item:RewardItem}){return <div className="sb-reward-details"><RewardArtwork kind={artwork(item)}/><h3>{item.title}</h3>{item.fulfillment&&<p><strong>{item.category==='premium'?(item.fulfillment.status==='received'?'Подарочные дни активированы':'Ожидает активации'):fulfillmentLabels[item.fulfillment.status]}</strong>{item.fulfillment.message&&<span> · {item.fulfillment.message}</span>}</p>}<p>{item.description}</p>{item.benefit&&<div className="sb-elite-card p-3 space-y-1"><strong>Ваша выгода{benefitLabel(item.benefit)?' · '+benefitLabel(item.benefit):''}</strong><p className="text-sm">{item.benefit.summary}</p></div>}<div className="sb-elite-card"><MapPin size={17}/>{item.location}</div>{item.provider&&<p><strong>Предоставляет:</strong> {item.provider}</p>}{item.redemptionInstructions&&<p><strong>Как получить:</strong> {item.redemptionInstructions}</p>}{item.validUntil&&<p><strong>Получить до:</strong> {new Date(item.validUntil).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} МСК</p>}<div className="sb-elite-card sb-reward-code"><small>Внутренний код получения BOX</small><strong>{item.code}</strong></div></div>;}
export function RewardsSection({user,boxEnabled=true,availableBoxTiers,onUpdateUser,onOpenModal,openReward=openSportBuddyBox,serverAccess}:Props){
 const [opening,setOpening]=useState<number|null>(null),lock=useRef(false);
 const claimed=user.claimedBoxTiers||[],inventory=user.rewardItems||[],workouts=Number.isFinite(user.totalWorkouts)?Math.max(0,Math.floor(user.totalWorkouts)):0,beta=serverAccess?.beta??isBetaActive(),premium=serverAccess?.active??isPremiumActive(user);
 const next=SPORTBUDDY_BOX_TIERS.find(t=>!claimed.includes(t.requiredWorkouts));
 const target=next?.requiredWorkouts||28,percent=Math.min(100,Math.round(workouts/target*100));
 const open=async(index:number)=>{
   const tier=SPORTBUDDY_BOX_TIERS[index];if(!tier||lock.current||availableBoxTiers&&!availableBoxTiers.includes(tier.requiredWorkouts)||!boxTierState(tier.requiredWorkouts,workouts,claimed,premium,beta,boxEnabled,false).canOpen)return;
   lock.current=true;setOpening(index);
   try{const result=await openReward(user,index);
     if(result.error){onOpenModal('SportBuddy78 BOX','Статус награды',<p className="sb-box-note">{result.error}</p>);return;}
     onUpdateUser(result.updatedUser);
     onOpenModal('SPORTBUDDY78 BOX',`Результат за ${tier.requiredWorkouts} тренировок`,<BoxVictory key={result.wonItem.id} item={result.wonItem} workouts={tier.requiredWorkouts} promo={result.promo}/>);
   }finally{lock.current=false;setOpening(null);}
 };
 return <div className="sb-box-section">
   <section className="sb-elite-card sb-box-hero"><div className="sb-box-hero-copy"><span>КЛУБНАЯ ПРОГРАММА</span><h2 className="sb-elite-heading">SPORTBUDDY<span>78</span><small>BOX</small></h2><p>Твоя активность — реальные возможности.</p><b>{beta?'С 1 января 2027':!boxEnabled?'Временно недоступно':premium?'Premium':'Требуется Premium'}</b></div><RewardArtwork branded kind="box"/></section>
   {beta&&<p className="sb-elite-card sb-box-note">Во время тестирования BOX не выдаются. Прогресс тренировок сохраняется к запуску 1 января 2027 года.</p>}
   {!boxEnabled&&!beta&&<p className="sb-elite-card sb-box-note">Программа временно недоступна. Ваш прогресс сохранён.</p>}
   <section className="sb-elite-card sb-box-progress"><div className="sb-profile-section-head"><div><span>ПОДТВЕРЖДЁННЫЕ ТРЕНИРОВКИ</span><h2 className="sb-elite-heading">ПУТЬ К BOX</h2></div><strong>{workouts}</strong></div>
     <div className="sb-profile-level-meter" role="progressbar" aria-label="Прогресс BOX" aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(workouts,target)}><span style={{width:percent+'%'}}/></div>
     <p className="sb-box-note">{next?workouts>=target?'Порог тренировок достигнут. Действуют условия доступа.':`До следующего BOX: ${target-workouts} тренировок`:'Все три BOX уже открыты'}</p>
     <div className="sb-box-tiers">{SPORTBUDDY_BOX_TIERS.map((tier,index)=>{const state=boxTierState(tier.requiredWorkouts,workouts,claimed,premium,beta,boxEnabled,opening!==null);const waiting=state.canOpen&&availableBoxTiers!==undefined&&!availableBoxTiers.includes(tier.requiredWorkouts),canOpen=state.canOpen&&!waiting;return <article key={tier.requiredWorkouts} className={state.obtained?'is-obtained':''}><span className="sb-box-tier-num">BOX 0{index+1}</span><strong>{tier.requiredWorkouts}</strong><small>тренировок</small><small className="sb-box-tier-progress">{state.obtained?'Открыт':state.remaining?'Осталось '+state.remaining:'Порог достигнут'}</small><button type="button" className={canOpen?'sb-elite-action':'sb-profile-outline'} disabled={!canOpen} onClick={()=>void open(index)}>{canOpen?<Gift size={16}/>:state.obtained?null:<Lock size={13}/>} {opening===index?'Открываем…':waiting?'Нет наград':state.obtained?'Открыт':state.label}</button></article>})}</div>
     <p className="sb-box-note sb-box-shield"><ShieldCheck size={18}/> В прогресс BOX засчитываются только подтверждённые сервером тренировки — не более одной в сутки. Если награды заканчиваются, право на BOX сохраняется.</p>
   </section>
   <BoxExamples/>
   <CollapsibleCard storageKey="sportbuddy_profile_inventory_open_v1" className="sb-elite-card sb-box-inventory" defaultOpen={false} icon={<span className="sb-profile-panel-icon"><Package size={22}/></span>} title="Мои награды" subtitle="Билеты, ваучеры и подарки" collapsedSummary={inventory.length?`Наград: ${inventory.length}`:'Пока нет наград'} badge={<b>{inventory.length}</b>}>
     {inventory.length?inventory.map(item=><button type="button" key={item.id} className="sb-elite-card sb-box-inventory-row" onClick={()=>onOpenModal(item.title,'Полученная награда',<RewardDetails item={item}/>)}><RewardArtwork kind={artwork(item)}/><span><small>{rewardName(item)} · {item.dateEarned}</small><strong>{item.title}</strong><small>{item.location}</small></span><ChevronRight size={18}/></button>):<p className="sb-box-note">Пока нет полученных наград. Здесь появятся только фактически выданные BOX.</p>}
   </CollapsibleCard>
 </div>;
}
