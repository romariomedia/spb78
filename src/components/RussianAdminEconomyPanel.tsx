import {RussianAdminAscentPanel} from './RussianAdminAscentPanel';
import {RussianAdminCheckout} from './RussianAdminCheckout';
import {RussianAdminAppLimits} from './RussianAdminAppLimits';
import {RussianAdminSportsCatalog} from './RussianAdminSportsCatalog';
import {RussianAdminAppHome} from './RussianAdminAppHome';
import {RussianAdminAppControls} from './RussianAdminAppControls';
import {AdminOverview,type AdminDestination,type AdminSection} from '../admin-stage/AdminOverview';
import {RussianAdminPresentation} from './RussianAdminPresentation';
import {RussianAdminReferralPanel} from './RussianAdminReferralPanel';
import {useCallback,useEffect,useRef,useState} from 'react';
import {RussianAdminFinancePanel} from './RussianAdminFinancePanel';
import {RussianAdminPartnersPanel} from './RussianAdminPartnersPanel';
import {RussianAdminDiagnosticsPanel} from './RussianAdminDiagnosticsPanel';
import {RussianAdminStoragePanel} from './RussianAdminStoragePanel';
import {RussianAdminAnalyticsPanel} from './RussianAdminAnalyticsPanel';
import {RussianAdminOfficialTrainings} from './RussianAdminOfficialTrainings';
import {RussianAdminCityEventsPanel} from './RussianAdminCityEventsPanel';
import {RussianAdminPlacesPanel} from './RussianAdminPlacesPanel';
import {RussianAdminReportsPanel} from './RussianAdminReportsPanel';
import {RussianAdminModerationPanel} from './RussianAdminModerationPanel';
import {RussianAdminRewardsPanel,RussianAdminVerificationPanel} from './RussianAdminRewardsPanel';
import {RussianAdminError,type RussianAdminClient,type AdminSubject,type AdminOperation} from '../services/russianAdmin';
type Props={source:RussianAdminClient};
const money=(n:number)=>n.toLocaleString('ru-RU')+' ₽';
const date=(s:string|null)=>s?new Date(s).toLocaleDateString('ru-RU'):'—';
const field='w-full min-w-0 max-w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
export function RussianAdminEconomyPanel({source}:Props){
 const [session,setSession]=useState(source.getSession),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[otp,setOtp]=useState(''),[challenge,setChallenge]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false),life=useRef<AbortController|null>(null);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();source.reset();life.current=null;};},[source]);
 useEffect(()=>{
  if(!session)return;
  const expire=()=>{if(!source.getSession()){source.reset();setSession(null);setChallenge(false);setOtp('');setPassword('');setError('Срок административной сессии истёк. Войдите заново.');}};
  const timer=setTimeout(expire,Math.max(1,Math.min(2147483647,Date.parse(session.expiresAt)-Date.now()+5)));
  document.addEventListener('visibilitychange',expire);
  return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',expire);};
 },[source,session]);
 async function login(){
  const c=life.current;if(!c||lock.current)return;lock.current=true;setBusy(true);setError('');
  try{
   if(challenge){const s=await source.verifyOtp(otp,c.signal);if(!c.signal.aborted){setOtp('');setSession(s);}}
   else{await source.requestOtp(email,password,c.signal);if(!c.signal.aborted)setChallenge(true);}
  }catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Ошибка авторизации.');}
  finally{lock.current=false;if(!c.signal.aborted){setPassword('');setBusy(false);}}
 }
 async function logout(){
  setSession(null);setChallenge(false);setOtp('');setPassword('');setError('');
  try{await source.logout();}catch{setError('Локальная сессия закрыта. Серверное завершение не подтверждено.');}
 }
 const expired=useCallback(()=>{source.reset();setSession(null);setChallenge(false);setOtp('');setPassword('');setError('Войдите заново.');},[source]);
 if(session)return <AdminSections key={session.email+session.expiresAt} source={source} onLogout={()=>void logout()} onExpired={expired}/>;
 return <section className="sb-elite-card p-4 space-y-3"><h2 className="text-xl font-black">Администратор SportBuddy78</h2><p className="text-xs text-slate-400">Отдельный административный контур. Пользовательская авторизация не используется.</p>
  {challenge?<label className="block text-xs">Код из письма<input className={field} inputMode="numeric" autoComplete="one-time-code" maxLength={4} value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,''))}/></label>:<><label className="block text-xs">E-mail<input className={field} type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label><label className="block text-xs">Пароль<input className={field} type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label></>}
  {error&&<p role="alert" className="text-rose-300">{error}</p>}
  <button className="sb-elite-action" disabled={busy} onClick={()=>void login()}>{busy?'Проверяем…':challenge?'Подтвердить код':'Получить код'}</button>
  {challenge&&<button className="sb-profile-outline" disabled={busy} onClick={()=>{source.reset();setChallenge(false);setOtp('');}}>Начать заново</button>}
 </section>;
}
type EconomyProps=Props&{onLogout:()=>void;onExpired:()=>void};
function AdminSections(props:EconomyProps){
 const [guard,setGuard]=useState(false);
 const [{section,reportStatus},setDestination]=useState<AdminDestination>({section:'home'});
 const content=useRef<HTMLDivElement>(null),moveFocus=useRef(false);
 useEffect(()=>{if(moveFocus.current){moveFocus.current=false;content.current?.focus();}},[section]);
 const navigate=(destination:AdminDestination)=>{
  if(destination.section===section)return;
  if(guard&&!window.confirm('В текущем разделе есть несохранённые изменения или незавершённая операция. Перейти без сохранения?'))return;
  moveFocus.current=true;setGuard(false);setDestination(destination);
 };
 const sections:ReadonlyArray<readonly [AdminSection,string]>=[['home','Главная'],['economy','Экономика'],['finance','Финконтроль'],['rewards','Награды'],['ascent','Вершина'],['presentation','Оформление'],['controls','Управление приложением'],['appHome','Главная и объявления'],['sports','Виды спорта'],['limits','Лимиты активности'],['referrals','Приглашения'],['verification','Верификация'],['moderation','Модерация'],['reports','Жалобы'],['places','Каталоги'],['events','Афиша'],['trainings','Тренировки'],['partners','Партнёры'],['analytics','Аналитика'],['storage','Хранилище'],['diagnostics','Диагностика']];
 return <div className="space-y-3"><nav aria-label="Разделы администратора" className="sb-admin-nav">{sections.map(([id,label])=><button type="button" key={id} className="sb-profile-outline" aria-pressed={section===id} onClick={()=>navigate({section:id})}>{label}</button>)}<button type="button" className="sb-profile-outline sb-admin-exit" onClick={()=>{if(!guard||window.confirm('Выйти без сохранения изменений?'))props.onLogout();}}>Выйти</button></nav>
 <div ref={content} tabIndex={-1} role="region" aria-label={sections.find(([id])=>id===section)?.[1]}>
 {section==='home'?<AdminOverview source={props.source} onExpired={props.onExpired} onNavigate={navigate}/>:section==='economy'?<Economy {...props} onGuardChange={setGuard}/>:section==='referrals'?<RussianAdminReferralPanel source={props.source} onExpired={props.onExpired} onGuardChange={setGuard}/>:section==='finance'?<RussianAdminFinancePanel source={props.source} onExpired={props.onExpired} onGuardChange={setGuard}/>:section==='limits'?<RussianAdminAppLimits source={props.source} onExpired={props.onExpired} onGuardChange={setGuard}/>:section==='sports'?<RussianAdminSportsCatalog source={props.source} onExpired={props.onExpired} onGuardChange={setGuard}/>:section==='appHome'?<RussianAdminAppHome source={props.source} onExpired={props.onExpired} onGuardChange={setGuard}/>:section==='controls'?<RussianAdminAppControls source={props.source} onExpired={props.onExpired} onGuardChange={setGuard}/>:section==='presentation'?<RussianAdminPresentation source={props.source} onExpired={props.onExpired} onGuardChange={setGuard}/>:section==='rewards'?<RussianAdminRewardsPanel source={props.source} onExpired={props.onExpired} onGuardChange={setGuard}/>:section==='ascent'?<RussianAdminAscentPanel source={props.source} onExpired={props.onExpired} onGuardChange={setGuard}/>:section==='verification'?<RussianAdminVerificationPanel source={props.source} onExpired={props.onExpired} onGuardChange={setGuard}/>:section==='moderation'?<RussianAdminModerationPanel source={props.source} onExpired={props.onExpired} onGuardChange={setGuard}/>:section==='reports'?<RussianAdminReportsPanel initialStatus={reportStatus} source={props.source} onExpired={props.onExpired} onGuardChange={setGuard}/>:section==='places'?<RussianAdminPlacesPanel source={props.source} onExpired={props.onExpired} onGuardChange={setGuard}/>:section==='events'?<RussianAdminCityEventsPanel source={props.source} onExpired={props.onExpired} onGuardChange={setGuard}/>:section==='trainings'?<RussianAdminOfficialTrainings source={props.source} onExpired={props.onExpired} onGuardChange={setGuard}/>:section==='partners'?<RussianAdminPartnersPanel source={props.source} onExpired={props.onExpired}/>:section==='storage'?<RussianAdminStoragePanel source={props.source} onExpired={props.onExpired}/>:section==='diagnostics'?<RussianAdminDiagnosticsPanel source={props.source} onExpired={props.onExpired}/>:<RussianAdminAnalyticsPanel source={props.source} onExpired={props.onExpired}/>}</div></div>;
}
function Economy({source,onLogout,onExpired,onGuardChange}:EconomyProps&{onGuardChange:(blocked:boolean)=>void}){
 const [prices,setPrices]=useState<Awaited<ReturnType<RussianAdminClient['premiumPrices']>>|null>(null);
 const [cfg,setCfg]=useState<Awaited<ReturnType<RussianAdminClient['businessSettings']>>|null>(null);
 type Prices=Awaited<ReturnType<RussianAdminClient['premiumPrices']>>;
 type Config=Awaited<ReturnType<RussianAdminClient['businessSettings']>>;
 const [basePrices,setBasePrices]=useState<Prices|null>(null),[baseCfg,setBaseCfg]=useState<Config|null>(null);
 const [stale,setStale]=useState<string[]>([]),[settingsRev,setSettingsRev]=useState(0),[settingsLoading,setSettingsLoading]=useState(true);
 const premiumDirty=!!prices&&!!basePrices&&JSON.stringify(prices)!==JSON.stringify(basePrices);
 const planDirty=(subject:AdminSubject)=>!!cfg&&!!baseCfg&&JSON.stringify(cfg.plans.find(x=>x.subjectType===subject))!==JSON.stringify(baseCfg.plans.find(x=>x.subjectType===subject));
 const dirty=premiumDirty||!!cfg?.plans.some(x=>planDirty(x.subjectType));
 const [crm,setCrm]=useState<Awaited<ReturnType<RussianAdminClient['crm']>>|null>(null);
 const [search,setSearch]=useState(''),[query,setQuery]=useState(''),[filter,setFilter]=useState<AdminSubject|'all'>('all');
 const [cursor,setCursor]=useState<NonNullable<Awaited<ReturnType<RussianAdminClient['crm']>>['nextCursor']>|null>(null);
 const [rev,setRev]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [days,setDays]=useState(30),[reason,setReason]=useState('');
 type GiftPage=Awaited<ReturnType<RussianAdminClient['moderationUsers']>>;
 const [giftSearch,setGiftSearch]=useState(''),[giftPage,setGiftPage]=useState<GiftPage|null>(null),[giftUser,setGiftUser]=useState<GiftPage['items'][number]|null>(null);
 const [giftDays,setGiftDays]=useState('30'),[giftReason,setGiftReason]=useState(''),[giftUncertain,setGiftUncertain]=useState(false),[giftNotice,setGiftNotice]=useState(''),[giftError,setGiftError]=useState('');
 const giftValid=!!giftUser&&giftUser.status==='active'&&!giftUser.suspended&&/^\d+$/.test(giftDays)&&Number(giftDays)>=1&&Number(giftDays)<=730&&giftReason.trim().length>=5;
 const [selected,setSelected]=useState<{subjectType:AdminSubject;subjectId:string}|null>(null),[operation,setOperation]=useState<AdminOperation>('grant');
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 const protectedEdit=dirty||busy||!!reason.trim()||!!selected||!!giftUser||giftUncertain;
 useEffect(()=>{onGuardChange(protectedEdit);return()=>onGuardChange(false);},[protectedEdit,onGuardChange]);
 useEffect(()=>{if(!protectedEdit)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[protectedEdit]);
 function fail(e:unknown){if(!source.getSession()){onExpired();return;}setError(e instanceof Error?e.message:'Ошибка операции.');}
 useEffect(()=>{
  let live=true;const c=new AbortController();setSettingsLoading(true);
  Promise.allSettled([source.premiumPrices(c.signal),source.businessSettings(c.signal)]).then(([p,b])=>{
   if(!live)return;
   if(p.status==='fulfilled'){setPrices(p.value);setBasePrices(p.value);setStale(old=>old.filter(x=>x!=='premium'));}else fail(p.reason);
   if(b.status==='fulfilled'){setCfg(b.value);setBaseCfg(b.value);setStale(old=>old.filter(x=>x==='premium'));}else fail(b.reason);
   setSettingsLoading(false);
  });
  return()=>{live=false;c.abort();};
 },[source,settingsRev]);
 useEffect(()=>{
  let live=true;const c=new AbortController();setCrm(null);
  source.crm({search:query,subjectType:filter,cursor},c.signal).then(p=>{if(live)setCrm(p);}).catch(e=>{if(live)fail(e);});
  return()=>{live=false;c.abort();};
 },[source,rev,query,filter,cursor]);
 async function act(fn:(signal:AbortSignal)=>Promise<unknown>,message:string){
  const c=life.current;if(!c||lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{await fn(c.signal);if(!c.signal.aborted){setNotice(message);setSelected(null);setReason('');setRev(x=>x+1);}}
  catch(e){if(!c.signal.aborted)fail(e);}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 async function saveTariff(key:string,fn:(signal:AbortSignal)=>Promise<void>){
  const c=life.current;if(!c||lock.current||settingsLoading||stale.includes(key))return;
  lock.current=true;setBusy(true);setError('');setNotice('');
  try{await fn(c.signal);if(!c.signal.aborted)setNotice('Тариф сохранён. Другие черновики не изменены.');}
  catch(e){if(!c.signal.aborted){if(e instanceof RussianAdminError&&e.status===409){setStale(old=>[...new Set([...old,key])]);setError('Версия тарифа изменилась. Черновик сохранён. Сверьте изменения и обновите данные перед повторным сохранением.');}else fail(e);}}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 async function findGiftUsers(cursor:string|null=null){
  const c=life.current,query=giftSearch.trim();if(!c||lock.current||giftUser||giftUncertain||query.length<2)return;
  lock.current=true;setBusy(true);setGiftError('');setGiftNotice('');setGiftPage(null);
  try{const result=await source.moderationUsers({status:'active',search:query,cursor},c.signal);if(!c.signal.aborted)setGiftPage(result);}
  catch(e){if(!c.signal.aborted){if(!source.getSession())onExpired();else setGiftError(e instanceof Error?e.message:'Поиск недоступен.');}}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 function cancelGift(){if(busy)return;if(giftUncertain&&!window.confirm('Результат начисления не подтверждён. Перед новой попыткой проверьте срок Premium и журнал операций. Закрыть?'))return;setGiftUser(null);setGiftDays('30');setGiftReason('');setGiftUncertain(false);setGiftError('');setGiftPage(null);}
 async function grantGift(){
  const c=life.current,u=giftUser,n=Number(giftDays);if(!c||!u||!giftValid||lock.current)return;
  if(!giftUncertain&&!window.confirm(`Бесплатно начислить ${n} дн. Premium пользователю ${u.name} (${u.id})?`))return;
  lock.current=true;setBusy(true);setGiftError('');setGiftNotice('');
  try{const result=await source.grantPremium({userId:u.id,days:n,reason:giftReason.trim()},c.signal);if(!c.signal.aborted){setGiftNotice(`${u.name}: Premium до ${date(result.premiumUntil)}. ${result.created?'Начисление подтверждено.':'Ранее выполненное начисление подтверждено, повтор не добавил дней.'}`);setGiftUser(null);setGiftPage(null);setGiftReason('');setGiftDays('30');setGiftUncertain(false);}}
  catch(e){if(!c.signal.aborted){if(!source.getSession()){onExpired();return;}const rejected=e instanceof RussianAdminError&&[400,403,404,409].includes(e.status);setGiftUncertain(!rejected);setGiftError(rejected?(e instanceof Error?e.message:'Начисление отклонено.'):'Результат начисления не подтверждён. Повторите с теми же данными: запрос защищён от двойного начисления.');}}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 function refreshSettings(){if(busy||settingsLoading)return;if(dirty&&!window.confirm('Загрузить актуальные тарифы и отказаться от несохранённых правок?'))return;setError('');setNotice('');setSettingsRev(n=>n+1);setRev(n=>n+1);}
 return <section className="sb-elite-card p-4 space-y-4">
  <header className="flex items-center justify-between"><div><p className="text-xs text-lime-300">АДМИНИСТРИРОВАНИЕ</p><h2 className="text-xl font-black">Экономика и CRM</h2></div><button className="sb-profile-outline" onClick={()=>{if(!protectedEdit||window.confirm('Выйти без сохранения изменений?'))onLogout();}}>Выйти</button></header>
  <RussianAdminCheckout source={source} onExpired={onExpired} disabled={busy||settingsLoading}/>
  {error&&<p role="alert" className="text-rose-300">{error}</p>}{notice&&<p role="status" className="text-lime-300">{notice}</p>}
  <button className="sb-profile-outline" disabled={busy||settingsLoading} onClick={refreshSettings}>Обновить</button>{settingsLoading&&<p role="status">Загрузка тарифов…</p>}{dirty&&<p className="text-xs text-amber-300">Есть несохранённые тарифы</p>}
  {prices&&<div className="space-y-2"><h3 className="font-bold">Тарифы Premium</h3><fieldset disabled={busy||settingsLoading} className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2"><label className="text-xs">30 дней, ₽<input className={field} type="number" min={1} value={prices.monthlyRub} onChange={e=>setPrices({...prices,monthlyRub:Number(e.target.value)})}/></label><label className="text-xs">365 дней, ₽<input className={field} type="number" min={1} value={prices.yearlyRub} onChange={e=>setPrices({...prices,yearlyRub:Number(e.target.value)})}/></label></fieldset><button className="sb-elite-action" disabled={busy||settingsLoading||!premiumDirty||stale.includes('premium')} onClick={()=>void saveTariff('premium',async signal=>{const next=await source.savePremiumPrices(prices,signal);if(!signal.aborted){setPrices(next);setBasePrices(next);}})}>Сохранить тарифы</button></div>}
  {cfg&&<div className="space-y-2"><h3 className="font-bold">Коммерческие тарифы</h3><p className="text-xs">Коммерческий режим: {cfg.enabled?'включён':'отключён'} · не активирует платежи</p><p className="text-xs text-amber-300">После бесплатного периода включённый режим скрывает размещения без действующего срока, даже если платёжный шлюз ещё не готов. Включайте только после проверки оплаты или согласованных бесплатных продлений.</p>
   <button className="sb-profile-outline" disabled={busy} onClick={()=>{if(window.confirm(cfg.enabled?'Отключить коммерческий режим?':'Включить коммерческие ограничения? После 30 марта карточки без действующего срока будут скрыты, даже если оплата ещё не подключена.'))void act(async signal=>{const enabled=await source.setCommercialEnabled(!cfg.enabled,signal);if(!signal.aborted){setCfg(old=>old?{...old,enabled}:old);setBaseCfg(old=>old?{...old,enabled}:old);}},'Настройка сохранена.');}}>{cfg.enabled?'Отключить':'Включить'} режим</button>
   {cfg.plans.map(p=><article key={p.subjectType} className="rounded-xl border border-slate-700 p-3 space-y-2"><h4 className="font-bold">{p.label}</h4><fieldset disabled={busy||settingsLoading} className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3">{([['monthlyRub','ИП / ООО · месяц'],['yearlyRub','ИП / ООО · год'],['npdMonthlyRub','НПД · месяц'],['npdYearlyRub','НПД · год'],['promotionRub','Продвижение · 7 дней']] as const).map(([k,label])=><label key={k} className="text-xs">{label}<input className={field} type="number" min={1} value={p[k]} onChange={e=>setCfg({...cfg,plans:cfg.plans.map(x=>x.subjectType===p.subjectType?{...x,[k]:Number(e.target.value)}:x)})}/></label>)}</fieldset><button className="sb-profile-outline" disabled={busy||settingsLoading||!planDirty(p.subjectType)||stale.includes(p.subjectType)} onClick={()=>void saveTariff(p.subjectType,async signal=>{await source.saveBusinessPrices(p,signal);if(!signal.aborted){const next={...p,revision:p.revision+1};setCfg(old=>old?{...old,plans:old.plans.map(x=>x.subjectType===p.subjectType?next:x)}:old);setBaseCfg(old=>old?{...old,plans:old.plans.map(x=>x.subjectType===p.subjectType?next:x)}:old);}})}>Сохранить</button></article>)}
  </div>}
  <section aria-label="Ручное начисление Premium" className="min-w-0 rounded-xl border border-slate-700 p-3 space-y-3"><h3 className="font-bold">Начислить Premium</h3><p className="text-xs text-slate-400">Найдите активный аккаунт и подтвердите получателя. Бесплатные дни прибавляются к действующему сроку, оплата не создаётся.</p>
   <label className="block text-xs">Имя или точный ID аккаунта<input className={field} disabled={busy||!!giftUser} value={giftSearch} maxLength={100} onChange={e=>{setGiftSearch(e.target.value);setGiftPage(null);setGiftNotice('');setGiftError('');}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void findGiftUsers();}}}/></label>
   <button className="sb-profile-outline" disabled={busy||!!giftUser||giftSearch.trim().length<2} onClick={()=>void findGiftUsers()}>Найти аккаунт</button>
   {giftError&&<p role="alert" className="text-rose-300">{giftError}</p>}{giftNotice&&<p role="status" className="text-lime-300 break-words">{giftNotice}</p>}
   {!giftUser&&giftPage&&<div className="space-y-2">{giftPage.items.length===0&&<p className="text-sm">Активные аккаунты не найдены.</p>}{giftPage.items.map(u=><article key={u.id} className="min-w-0 rounded-lg border border-slate-700 p-2"><strong className="break-words">{u.name}</strong><p className="text-xs break-all">{u.id}</p><p className="text-xs">Premium до: {date(u.premiumUntil)}</p><button className="sb-profile-outline" disabled={busy||u.suspended||u.status!=='active'} onClick={()=>{setGiftUser(u);setGiftReason('');setGiftDays('30');setGiftError('');}}>Выбрать аккаунт</button></article>)}{giftPage.nextCursor&&<button className="sb-profile-outline" disabled={busy} onClick={()=>void findGiftUsers(giftPage.nextCursor)}>Следующие аккаунты</button>}</div>}
   {giftUser&&<div className="min-w-0 rounded-xl border border-lime-300/40 p-3 space-y-2"><p className="font-bold break-words">Получатель: {giftUser.name}</p><p className="text-xs break-all">{giftUser.id}</p><p className="text-xs">Premium до: {date(giftUser.premiumUntil)}</p><label className="block text-xs">Подарочные дни<input className={field} disabled={busy||giftUncertain} type="number" min={1} max={730} step={1} value={giftDays} onChange={e=>setGiftDays(e.target.value)}/></label><label className="block text-xs">Причина начисления<input className={field} disabled={busy||giftUncertain} maxLength={300} value={giftReason} onChange={e=>setGiftReason(e.target.value)}/></label><div className="flex flex-wrap gap-2"><button className="sb-elite-action" disabled={busy||!giftValid} onClick={()=>void grantGift()}>{giftUncertain?'Проверить повтором':'Начислить Premium'}</button><button className="sb-profile-outline" disabled={busy} onClick={cancelGift}>{giftUncertain?'Закрыть без подтверждения':'Отмена начисления'}</button></div></div>}
  </section>
  <h3 className="font-bold">Реестр партнёров</h3><div className="flex gap-2"><input className={field} maxLength={100} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Название или ID"/><button className="sb-profile-outline" onClick={()=>{setCursor(null);setQuery(search.trim());}}>Найти</button></div>
  <select className={field} value={filter} onChange={e=>{setCursor(null);setFilter(e.target.value as AdminSubject|'all');}}><option value="all">Все категории</option><option value="trainer">Тренеры</option><option value="venue">Площадки</option><option value="massage">Wellness</option></select>
  {crm?.entries.length===0&&<p className="text-sm text-slate-400">Нет записей на этой странице.</p>}
  {crm?.entries.map(x=><article key={x.subjectType+':'+x.subjectId} className="rounded-xl border border-slate-700 p-3 space-y-2"><strong>{x.label}</strong><p className="text-xs break-all">{x.subjectType} · {x.subjectId}</p><p className="text-xs break-all">Владелец: {x.ownerUserId??'не назначен'}</p><p className="text-xs">{x.adminPaused?'Приостановлено':x.allowed?'Доступ разрешён':'Недоступно'} · срок {date(x.activeUntil)}{x.expiresSoon?' · истекает скоро':''}</p><p className="text-xs">30 дней: {x.views} просмотров · {x.clicks} переходов · {x.leads} лидов · CTR {x.views?x.ctr.toLocaleString('ru-RU')+'%':'—'}</p><p className="text-xs">Учтённые платежи за размещение: {money(x.revenue)} · тестовый оборот: {money(x.testVolume)}</p><button className="sb-profile-outline" disabled={busy} onClick={()=>{setSelected({subjectType:x.subjectType,subjectId:x.subjectId});setOperation(x.adminPaused?'resume':'grant');setReason('');setDays(30);}}>Управлять</button></article>)}
  {selected&&<div className="rounded-xl border border-lime-300/30 p-3 space-y-2"><p className="text-xs break-all">Объект: {selected.subjectId}</p><select className={field} value={operation} onChange={e=>{const op=e.target.value as AdminOperation;setOperation(op);setDays(op==='promote'?7:30);}}><option value="grant">Бесплатное размещение</option><option value="promote">Продвижение</option>{selected.subjectType==='trainer'&&<option value="founding">Founding Coach</option>}<option value="pause">Приостановить</option><option value="resume">Возобновить</option></select>{['grant','promote','founding'].includes(operation)&&<label className="text-xs">Дней<input className={field} type="number" value={days} onChange={e=>setDays(Number(e.target.value))}/></label>}<input className={field} maxLength={300} placeholder="Причина (обязательно)" value={reason} onChange={e=>setReason(e.target.value)}/><button className="sb-elite-action" disabled={busy||reason.trim().length<5} onClick={()=>{if(window.confirm('Применить операцию к выбранному объекту?'))void act(s=>source.mutateListing({...selected,operation,days,reason},s),'Операция выполнена.');}}>Подтвердить</button><button className="sb-profile-outline" disabled={busy} onClick={()=>setSelected(null)}>Отмена</button></div>}
  <div className="flex gap-2">{cursor&&<button className="sb-profile-outline" onClick={()=>setCursor(null)}>В начало</button>}{crm?.nextCursor&&<button className="sb-profile-outline" onClick={()=>setCursor(crm.nextCursor)}>Следующая страница</button>}</div>
 </section>;
}
