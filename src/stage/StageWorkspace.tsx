import {Modal,StageModalContext} from '../components/Modal';
import {useStageBack} from './useStageBack';
import {StageWelcome,rememberWelcome,shouldShowWelcome,type WelcomeAction} from './StageWelcome';
import {StageReferralPanel} from './StageReferralPanel';
import {StageGuide,StageGuideProvider} from './StageGuide';
import type {PushDestination} from '../services/russianPushDestination';
import type {RussianNativePush} from '../services/russianNativePush';
import {StageDirectNotifications} from './StageDirectNotifications';
import {useStageVisibleRefresh} from './useStageVisibleRefresh';
import {Home,Users,Activity,MapPin,UserRound,MessageCircle,Palette,Bell,ArrowLeft} from 'lucide-react';
import {StageHome} from './StageHome';
import {StageThemePanel} from './StageThemePanel';
import {applyStageTheme,normalizeStageTheme,readStageTheme,saveStageTheme} from './stageTheme';
import {DEFAULT_THEME,type ThemePreferences} from '../lib/themes';
import {StageEconomy} from './StageEconomy';
import {StagePartnerAccess} from './StagePartnerAccess';
import {StageTrainerOwn} from './StageTrainerOwn';
import {StageTrainerBookings} from './StageTrainerBookings';
import type {RussianNativeLifecycle} from '../services/russianNativeLifecycle';
import {StageRun,type StageRunView} from './StageRun';
import {StageProfile} from './StageProfile';
import {StageSportId} from './StageSportId';
import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import type {RussianAccount} from '../services/russianAuth';
import type {RussianModules} from '../services/russianModules';
import {StageCity} from './StageCity';
import {StageCityArchive} from './StageCityArchive';
import type {SportVenue} from '../lib/venues';
import {StageActivity} from './StageActivity';
import {StageCommunity} from './StageCommunity';
import {CITIES,cityFromRecord,type CityId} from '../../shared/cities.js';
import {StageCityPicker} from './StageCityPicker';
import {ChevronDown} from 'lucide-react';
import {StageFeed} from './StageFeed';
type StageWorkspaceProps={account:RussianAccount;modules:RussianModules;nativeLifecycle:RussianNativeLifecycle;nativePush:RussianNativePush;onLogout:()=>void;onProfileSaved?:()=>void};
export function StageWorkspace(props:StageWorkspaceProps){return <StageModalContext.Provider value={true}><StageGuideProvider uid={props.account.uid}><StageWorkspaceContent {...props}/></StageGuideProvider></StageModalContext.Provider>;}
function StageWorkspaceContent({account:sessionAccount,modules,nativeLifecycle,nativePush,onLogout,onProfileSaved}:StageWorkspaceProps){
 const [profileRevision,setProfileRevision]=useState(0);
 const [avatarRevision,setAvatarRevision]=useState(0);
 const [headerAvatar,setHeaderAvatar]=useState<{scope:string;url:string}|null>(null);
 useEffect(()=>{
  const ctrl=new AbortController();let owned='';
  setHeaderAvatar(null);
  void modules.images.profile(ctrl.signal).then(async p=>{
   if(!p.avatarAssetId||ctrl.signal.aborted)return;
   const photo=await modules.images.read(p.avatarAssetId,ctrl.signal);
   if(!ctrl.signal.aborted){owned=URL.createObjectURL(photo);setHeaderAvatar({scope:modules.scopeKey,url:owned});}
  }).catch(()=>{});
  return()=>{ctrl.abort();if(owned)URL.revokeObjectURL(owned);};
 },[modules,avatarRevision]);

 const [exitOpen,setExitOpen]=useState(false);
 const [picker,setPicker]=useState(false);
 const [savedCity,setSavedCity]=useState<CityId|null>(null);
 const account=savedCity?{...sessionAccount,city:CITIES[savedCity].name}:sessionAccount;
 const currentCity=cityFromRecord({locationName:account.city});
 function applyCity(city:CityId){setSavedCity(city);onProfileSaved?.();}
 const [section,setSection]=useState<'feed'|'profile'|'people'|'activity'|'city'|'cityArchive'|'sportId'|'trainerOwn'|'trainerBookings'|'economy'|'business'|'referrals'|'theme'|'messages'|'notifications'>('feed');
 const pushAction=useSyncExternalStore(nativePush.subscribe,nativePush.getAction,nativePush.getAction);
 const [tour,setTour]=useState(()=>!pushAction&&shouldShowWelcome(sessionAccount.uid));
 function closeTour(){rememberWelcome(sessionAccount.uid);setTour(false);}
 function tourAction(action:WelcomeAction){
  closeTour();
  if(action==='run'||action==='history'||action==='create'){
   if(navigate('activity'))setActivityIntent(action==='create'?{create:true}:{tool:action});
  }else navigate(action);
 }
 const [businessBusy,setBusinessBusy]=useState(false);
 const [rewardIntent,setRewardIntent]=useState<{id:string;eventId:string;notificationId?:string}|null>(null),[economyBusy,setEconomyBusy]=useState(false);
 const [chatIntent,setChatIntent]=useState<PushDestination|null>(null);
 const [activityGuard,setActivityGuard]=useState<{dirty:boolean;busy:boolean}>({dirty:false,busy:false});
 const [profileGuard,setProfileGuard]=useState<{dirty:boolean;busy:boolean}>({dirty:false,busy:false});
 const [directGuard,setDirectGuard]=useState({dirty:false,pending:false,busy:false});
 function canLeaveDirect(){if(section!=='messages'&&section!=='people')return true;if(directGuard.pending||directGuard.busy)return false;return !directGuard.dirty||window.confirm('Выйти из диалога без сохранения сообщения?');}
 const [venue,setVenue]=useState<SportVenue|null>(null);
 const [activityIntent,setActivityIntent]=useState<{create?:boolean;id?:string;eventId?:string;tool?:'run'|'history'}>({});
 const [cityIntent,setCityIntent]=useState<'places'|'events'|undefined>();
 const [cityEventIntent,setCityEventIntent]=useState<{id:string;eventId:string}|null>(null);
 const [bookingBack,setBookingBack]=useState<'city'|'trainerOwn'|'profile'>('profile');
 const [runView,setRunView]=useState<StageRunView|null>(null);
 const [activityDock,setActivityDock]=useState<HTMLDivElement|null>(null);
 function openActivityRun(view:StageRunView){if(activityGuard.busy)return false;if(activityGuard.dirty&&!window.confirm('Покинуть тренировку без сохранения черновика?'))return false;setActivityIntent({});setVenue(null);setRunView(view);return true;}
 const [prefs,setPrefs]=useState(()=>readStageTheme(account.uid)),[premium,setPremium]=useState(false),[premiumKnown,setPremiumKnown]=useState(false);
 const [alerts,setAlerts]=useState({messages:0,notifications:0});
 useEffect(()=>{const ctrl=new AbortController();let pending=false;const refresh=async()=>{if(pending||ctrl.signal.aborted||document.visibilityState==='hidden')return;pending=true;try{const p=await modules.economy.premium(ctrl.signal);if(!ctrl.signal.aborted){setPremium(p.active);setPremiumKnown(true);}}catch{if(!ctrl.signal.aborted){setPremium(false);setPremiumKnown(false);}}finally{pending=false;}};
 void refresh();const timer=window.setInterval(refresh,60000);document.addEventListener('visibilitychange',refresh);return()=>{ctrl.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};},[modules]);
 // Count each visible, authenticated Moscow calendar day without requiring a profile visit.
 useEffect(()=>{const ctrl=new AbortController();let pending=false,claimedDay='';
  const claim=async()=>{if(pending||ctrl.signal.aborted||document.visibilityState==='hidden')return;
   const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   if(claimedDay===today)return;
   pending=true;try{const result=await modules.sportId.claim(ctrl.signal);if(!ctrl.signal.aborted&&result.progress.lastClaimDayKey===today)claimedDay=today;}catch{/* Retry when visible; never infer a successful login locally. */}finally{pending=false;}
  };
  void claim();const timer=window.setInterval(claim,60000);document.addEventListener('visibilitychange',claim);
  return()=>{ctrl.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',claim);};
 },[modules]);
 useEffect(()=>{applyStageTheme(normalizeStageTheme(prefs,premiumKnown&&premium));return()=>applyStageTheme(DEFAULT_THEME);},[prefs,premium,premiumKnown]);
 useEffect(()=>{const ctrl=new AbortController();void Promise.allSettled([modules.messaging.list(ctrl.signal),modules.messaging.notifications(ctrl.signal)]).then(([m,n])=>{if(!ctrl.signal.aborted)setAlerts(old=>({messages:m.status==='fulfilled'?m.value.reduce((sum,r)=>sum+r.unreadCount,0):old.messages,notifications:n.status==='fulfilled'?n.value.filter(r=>!r.readAt).length:old.notifications}));});return()=>ctrl.abort();},[modules]);
 const updateTheme=(next:ThemePreferences)=>{const safe=normalizeStageTheme(next,premiumKnown&&premium);setPrefs(safe);saveStageTheme(account.uid,safe);};
 useStageVisibleRefresh(!runView&&section!=='messages'&&section!=='notifications'&&section!=='people',modules.scopeKey+':header-alerts',45000,async s=>{const [m,n]=await Promise.allSettled([modules.messaging.list(s),modules.messaging.notifications(s)]);if(!s.aborted)setAlerts(old=>({messages:m.status==='fulfilled'?m.value.reduce((sum,r)=>sum+r.unreadCount,0):old.messages,notifications:n.status==='fulfilled'?n.value.filter(r=>!r.readAt).length:old.notifications}));});
 const navSection=section==='messages'||section==='notifications'?'people':['feed','people','activity','city'].includes(section)?section:'profile';
 const nav=[{id:'feed',label:'Главная',Icon:Home},{id:'people',label:'Люди',Icon:Users},{id:'activity',label:'Активность',Icon:Activity},{id:'city',label:'Город',Icon:MapPin},{id:'profile',label:'Профиль',Icon:UserRound}] as const;
 const sectionHistory=useRef<Array<typeof section>>([]);
 function navigate(next:typeof section,remember=true){if(section==='business'&&businessBusy)return false;if(section==='economy'&&economyBusy)return false;if(next===section)return true;if(!canLeaveDirect())return false;if(section==='activity'&&(activityGuard.busy||activityGuard.dirty&&!window.confirm('Покинуть тренировку без сохранения черновика?')))return false;if(section==='profile'&&(profileGuard.busy||profileGuard.dirty&&!window.confirm('Выйти из профиля без сохранения изменений?')))return false;if(remember){if(next==='feed')sectionHistory.current=[];else sectionHistory.current=[...sectionHistory.current,section].slice(-24);}setActivityIntent({});setCityIntent(undefined);setCityEventIntent(null);setChatIntent(null);setRewardIntent(null);setSection(next);window.scrollTo(0,0);return true;}
 function returnTo(next:typeof section){if(!navigate(next,false))return;const history=sectionHistory.current,i=history.lastIndexOf(next);sectionHistory.current=next==='feed'?[]:i>=0?history.slice(0,i):['feed'];}
 function backFallback(){if(runView){setRunView(null);return true;}if(section==='feed')return false;const history=sectionHistory.current;let index=history.length-1;while(index>=0&&history[index]===section)index--;const previous=history[index]??'feed';if(navigate(previous,false))sectionHistory.current=previous==='feed'?[]:history.slice(0,index);return true;}
 const goBack=useStageBack(backFallback);
 function openActivity(intent:{create?:boolean;id?:string}){if(navigate('activity'))setActivityIntent(intent);}
 function openCity(category:'places'|'events'){if(navigate('city')){setCityEventIntent(null);setCityIntent(category);}}

 function openPush(){
  if(!pushAction||runView||section==='economy'&&economyBusy)return;
  if((section==='messages'||section==='people')&&(directGuard.pending||directGuard.busy))return;
  // Do not silently remount an editor or an active conversation.
  if(['messages','people','business','trainerOwn','trainerBookings','economy','sportId','city','notifications'].includes(section)&&!window.confirm('Открыть уведомление? Несохранённые изменения текущего раздела могут быть потеряны.'))return;
  const next=pushAction.kind==='box_reward'?'economy':pushAction.kind==='event_new'||pushAction.kind==='event_changed'||pushAction.kind==='event_cancelled'?'city':pushAction.kind==='training_new'||pushAction.kind==='training_changed'||pushAction.kind==='training_cancelled'?'activity':pushAction.kind==='friend_request'||pushAction.kind==='friend_accepted'||pushAction.kind==='match'?'people':pushAction.kind==='trainer_booking'?'trainerBookings':'messages';
  if(next==='activity'&&section==='activity'&&(activityGuard.busy||activityGuard.dirty&&!window.confirm('Покинуть тренировку без сохранения черновика?')))return;
  if(next===section&&!canLeaveDirect())return;
  if(!navigate(next))return;
  if(next==='activity'){setVenue(null);setActivityIntent({id:pushAction.id,eventId:pushAction.eventId});}
  if(next==='city'){setCityIntent('events');setCityEventIntent({id:pushAction.id,eventId:pushAction.eventId});}
  if(next==='messages'||next==='people')setChatIntent(pushAction);
  if(next==='trainerBookings')setBookingBack('profile');
  if(next==='economy')setRewardIntent({id:pushAction.id,eventId:pushAction.eventId,notificationId:pushAction.notificationId});
  nativePush.consumeAction(pushAction.eventId);
 }
 const blocked=section==='profile'&&(profileGuard.dirty||profileGuard.busy)?'Сначала сохраните изменения профиля или отмените редактирование.':
 section==='activity'&&(activityGuard.dirty||activityGuard.busy)?'Сначала завершите редактирование тренировки.':
 (section==='people'||section==='messages')&&(directGuard.pending||directGuard.busy||directGuard.dirty)?'Сначала завершите работу с сообщением.':
 section==='economy'&&economyBusy?'Дождитесь окончания операции.':
 ['business','trainerOwn','trainerBookings','sportId'].includes(section)?'Для смены города вернитесь в профиль.':'';
 function switchCity(city:CityId){
  setPicker(false);setProfileRevision(v=>v+1);setCityIntent(undefined);setCityEventIntent(null);setVenue(null);
  setActivityIntent({});setChatIntent(null);setRewardIntent(null);
  applyCity(city);window.scrollTo(0,0);
 }
 if(runView)return <StageRun key={modules.scopeKey+':'+runView} account={account} modules={modules} nativeLifecycle={nativeLifecycle} view={runView} onClose={()=>setRunView(null)}/>;
 return <><header className="sb-app-header sb-elite-header stage-header"><div className="sb-elite-header-inner"><div className="sb-elite-header-top"><div className="sb-elite-brand"><h1 className="sb-elite-wordmark">SPORTBUDDY<span>78</span></h1><p>Культ спорта и здоровых отношений</p></div><div className="sb-elite-header-actions"><button className="sb-elite-icon-button" aria-label="Уведомления" onClick={()=>navigate('notifications')}><Bell/>{alerts.notifications>0&&<span className="sb-elite-badge">{Math.min(99,alerts.notifications)}</span>}</button><button className="sb-elite-icon-button" aria-label="Сообщения" onClick={()=>navigate('messages')}><MessageCircle/>{alerts.messages>0&&<span className="sb-elite-badge">{Math.min(99,alerts.messages)}</span>}</button><button className="sb-elite-icon-button stage-header-avatar" aria-label="Мой профиль" onClick={()=>navigate('profile')}>{headerAvatar?.scope===modules.scopeKey?<img alt="" src={headerAvatar.url}/>:<UserRound/>}</button></div></div><div className="sb-elite-header-secondary"><button type="button" className="sb-elite-location stage-city-trigger" aria-label={'Сменить город, сейчас '+account.city} aria-haspopup="dialog" onClick={()=>setPicker(true)}><MapPin size={14}/><span>{account.city}</span><ChevronDown size={14}/></button>{section==='feed'?<button className="stage-tag sb-tour-open" type="button" aria-haspopup="dialog" aria-label="Обзор SportBuddy78" onClick={()=>setTour(true)}>Обзор</button>:import.meta.env.MODE==='migrated-production'?null:<span className="stage-tag">STAGE · тест</span>}<button aria-label="Оформление" onClick={()=>navigate('theme')} className="sb-elite-icon-button"><Palette size={18}/></button></div></div></header>{exitOpen&&<Modal portal variant="elite" maxWidth="sm" isOpen title="Выйти из аккаунта?" onClose={()=>setExitOpen(false)}>
 <div className="sb-exit">
  <p>{profileGuard.dirty?'Несохранённые изменения профиля будут потеряны. ':''}Если идёт запись GPS, она остановится. Для возвращения понадобится снова войти.</p>
  <div><button autoFocus type="button" onClick={()=>setExitOpen(false)}>Остаться</button>
   <button type="button" disabled={profileGuard.busy} onClick={()=>{setExitOpen(false);onLogout();}}>Выйти</button></div>
 </div>
 </Modal>}{tour&&section==='feed'&&!pushAction&&<StageWelcome city={currentCity} onClose={closeTour} go={tourAction}/>}{picker&&<StageCityPicker current={currentCity} modules={modules} blocked={blocked} onClose={()=>setPicker(false)} onSaved={switchCity}/>}<div key={section==='profile'?'profile':currentCity} className={'stage-content sb-main'+(section==='activity'?' stage-content-has-dock':'')}>{section!=='feed'&&<button type="button" className="stage-global-back" aria-label="Назад на предыдущий экран" onClick={goBack}><ArrowLeft size={18} aria-hidden/> Назад</button>}{pushAction&&<div className="sb-elite-card flex items-center justify-between gap-2"><span>Открыть уведомление SportBuddy78</span><button className="sb-profile-outline" onClick={openPush}>Открыть</button><button aria-label="Закрыть уведомление" onClick={()=>nativePush.consumeAction(pushAction.eventId)}>×</button></div>}{section==='feed'?<StageFeed key={modules.scopeKey} account={account} modules={modules} onProfile={()=>navigate('profile')} onEvents={()=>openCity('events')}><StageHome modules={modules} uid={account.uid} city={currentCity} onRun={()=>setRunView('start')} onRoutes={()=>setRunView('routes')} onCreate={()=>openActivity({create:true})} onActivity={()=>openActivity({})} onPlaces={()=>navigate('city')} onEvents={()=>openCity('events')} onProfile={()=>navigate('profile')} onTraining={id=>openActivity({id})}/><StageGuide id="home"/></StageFeed>:section==='theme'?<><button onClick={()=>returnTo('profile')}>К профилю</button><StageThemePanel prefs={normalizeStageTheme(prefs,premiumKnown&&premium)} premium={premiumKnown&&premium} onChange={updateTheme} onPremium={()=>navigate('economy')}/></>:section==='profile'?<StageProfile key={modules.scopeKey+':'+profileRevision} modules={modules} isPremium={premiumKnown&&premium} onSportId={()=>navigate('sportId')} onEconomy={()=>navigate('economy')} onBusiness={()=>navigate('business')} onReferrals={()=>navigate('referrals')} onArchive={()=>navigate('cityArchive')} onTheme={()=>navigate('theme')} onBookings={()=>{setBookingBack('profile');navigate('trainerBookings');}} onGuardChange={setProfileGuard} onProfileSaved={applyCity} onAvatarChanged={()=>setAvatarRevision(n=>n+1)} onLogout={()=>{if(!profileGuard.busy)setExitOpen(true);}}/>:section==='cityArchive'?<StageCityArchive key={modules.scopeKey} modules={modules} onClose={()=>returnTo('profile')}/>:section==='economy'?<StageEconomy key={modules.scopeKey+':'+(rewardIntent?.eventId??'economy')} modules={modules} rewardIntent={rewardIntent} onBusyChange={setEconomyBusy} onBack={()=>returnTo('profile')} onBusiness={()=>navigate('business')}/>:section==='business'?<><button disabled={businessBusy} onClick={()=>returnTo('profile')}>К профилю</button><StagePartnerAccess key={modules.scopeKey} source={modules.business} city={currentCity} onBusyChange={setBusinessBusy} onTrainer={()=>navigate('sportId')}/></>:section==='referrals'?<><button onClick={()=>returnTo('profile')}>К профилю</button><StageReferralPanel source={modules.referrals}/></>:section==='sportId'?<StageSportId key={modules.scopeKey} modules={modules} onBack={()=>returnTo('profile')} onTrainer={()=>navigate('trainerOwn')}/>:section==='trainerOwn'?<StageTrainerOwn key={modules.scopeKey} modules={modules} onBack={()=>returnTo('sportId')} onBookings={()=>{setBookingBack('trainerOwn');navigate('trainerBookings');}}/>:section==='trainerBookings'?<StageTrainerBookings key={modules.scopeKey} modules={modules} uid={account.uid} onBack={()=>returnTo(bookingBack)} onMessages={()=>navigate('messages')}/>:section==='notifications'?<StageDirectNotifications nativePush={nativePush} modules={modules} onReward={(id,notificationId)=>{if(navigate('economy'))setRewardIntent({id,eventId:notificationId});}} onUnread={n=>setAlerts(a=>({...a,notifications:n}))}/>:section==='people'||section==='messages'?<StageCommunity key={section+':'+(chatIntent?.eventId??'')} onDirectGuardChange={setDirectGuard} nativePush={nativePush} pushIntent={chatIntent} account={account} modules={modules} initialMessages={section==='messages'} isPremium={premiumKnown&&premium} onGoPremium={()=>navigate('economy')}/>:section==='activity'?<StageActivity key={activityIntent.eventId??activityIntent.id??'activity'} account={account} modules={modules} initialCreate={activityIntent.create} initialTool={activityIntent.tool} onToolConsumed={()=>setActivityIntent({})} initialTrainingId={activityIntent.id} initialVenue={venue} onGuardChange={setActivityGuard} onVenueConsumed={()=>setVenue(null)} dock={activityDock} onOpenRun={openActivityRun}/>:<StageCity key={cityEventIntent?.eventId??'city'} modules={modules} initialCategory={cityIntent} initialId={cityEventIntent?.id} uid={account.uid} onBookings={()=>{setBookingBack('city');navigate('trainerBookings');}} onCreateTraining={v=>{setVenue(v);openActivity({create:true});}} onOpenTraining={id=>openActivity({id})}/>}</div><div className={'stage-bottom-shell'+(section==='activity'?' stage-bottom-shell-activity':'')}>{section==='activity'&&<div ref={setActivityDock} className="stage-activity-dock-host"/>}<nav className="sb-navigation sb-elite-nav stage-bottom-nav" aria-label="Основная навигация"><div>{nav.map(({id,label,Icon})=><button key={id} aria-current={navSection===id?'page':undefined} onClick={()=>navigate(id)}><Icon/><span>{label}</span></button>)}</div></nav></div></>;
}

