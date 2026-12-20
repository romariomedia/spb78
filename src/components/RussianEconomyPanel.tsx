import React,{useEffect,useRef,useState} from 'react';
import {PromoSection} from './PromoSection';
import {RewardsSection} from './RewardsSection';
import type {UserProfile} from '../lib/types';
import type {RussianEconomyClient} from '../services/russianEconomy';
type Props={user:UserProfile;source:RussianEconomyClient;onUpdateUser:(u:UserProfile)=>void;onOpenModal:(title:string,subtitle:string,content:React.ReactNode)=>void};
/** Mounted only in the new auth tree, with a stable source for a single login. */
export function RussianEconomyPanel(props:Props){return <EconomyView key={props.source.scopeKey} {...props}/>;}
function EconomyView({user,source,onUpdateUser,onOpenModal}:Props){
 const [state,setState]=useState<Awaited<ReturnType<RussianEconomyClient['snapshot']>>|null>(null);
 const [revision,setRevision]=useState(0),[failed,setFailed]=useState(false),mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  let live=true;const controller=new AbortController();setFailed(false);setState(null);
  source.snapshot(controller.signal).then(result=>{if(live)setState(result);}).catch(()=>{if(live)setFailed(true);});
  return()=>{live=false;controller.abort();};
 },[source,revision,user.totalDailyMedals,user.totalWorkouts,user.premiumUntil]);
 const refresh=()=>{setState(null);setRevision(x=>x+1);};
 if(!state)return <section className="sb-elite-card p-4" role={failed?'alert':'status'}>{failed?<><p>Не удалось загрузить Premium и BOX.</p><button className="sb-profile-outline" onClick={refresh}>Повторить</button></>:<p>Проверяем подписку и награды…</p>}</section>;
 const p=state.premium,b=state.box;
 const viewUser:UserProfile={...user,subscriptionPlan:p.active?'premium':'free',premiumUntil:p.premiumUntil,totalWorkouts:b.totalWorkouts,claimedBoxTiers:b.claimedBoxTiers,rewardItems:b.rewardItems};
 const access={beta:p.beta,active:p.active,days:p.effectiveUntil?Math.max(0,Math.ceil((Date.parse(p.effectiveUntil)-Date.now())/86400000)):0};
 const updated=(u:UserProfile)=>{if(mounted.current&&u.id===user.id){onUpdateUser(u);refresh();}};
 return <div className="space-y-4">
  <PromoSection user={viewUser} onUpdateUser={updated} loadCodes={source.loadCodes} redeem={source.redeem} serverAccess={access}/>
  <section className="sb-elite-card p-4 space-y-2"><h3 className="font-bold">Тарифы Premium</h3><p>30 дней — {p.monthlyRub.toLocaleString('ru-RU')} ₽</p><p>365 дней — {p.yearlyRub.toLocaleString('ru-RU')} ₽</p><p className="sb-box-note">{p.beta?'До 1 января 2027 года Premium бесплатно.':'Оплата в новой версии пока недоступна.'}</p><button className="sb-profile-outline" onClick={refresh}>Обновить статус</button></section>
  <div id="profile-box"><RewardsSection user={viewUser} boxEnabled={b.boxEnabled&&!!b.boxEligibleUntil} availableBoxTiers={b.availableBoxTiers} serverAccess={access} openReward={source.openReward} onUpdateUser={updated} onOpenModal={(title,subtitle,content)=>{if(mounted.current)onOpenModal(title,subtitle,content);}}/></div>
 </div>;
}
