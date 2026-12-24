import {Capacitor} from '@capacitor/core';
import {Share} from '@capacitor/share';
import {ReferralQr} from '../components/ReferralQr';
import {shareReferralLink,PUBLIC_REFERRAL_ORIGIN} from '../../shared/referral-links.js';
import {formatReferralRate} from '../../shared/referral-settings.js';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,Award,CalendarDays,Camera,CheckCircle2,ChevronDown,Clock,Copy,Gift,Link2,LockKeyhole,MailCheck,Medal,QrCode,RefreshCw,Share2,ShieldCheck,Sparkles,UserPlus,Users} from 'lucide-react';
import type {RussianReferralClient} from '../services/russianReferrals';
import {RussianClientError} from '../services/russianSessionTransport';
import './StageReferralPanel.css';

type State=Awaited<ReturnType<RussianReferralClient['state']>>;
type Terms=NonNullable<State['terms']>;
type Active=Extract<State,{enabled:true}>;
function words(n:number,forms:readonly [string,string,string]){
 const x=n%100,k=n%10;
 return n+' '+forms[x>=11&&x<=14?2:k===1?0:k>=2&&k<=4?1:2];
}
const days=(n:number)=>words(n,['день','дня','дней']);
const friends=(n:number)=>words(n,['друг','друга','друзей']);
const months=(n:number)=>words(n,['месяц','месяца','месяцев']);

// The preview and enabled dashboard deliberately use the same benefit, qualification
// and ambassador cards. All numbers are server-validated terms, not hardcoded offers.
function ReferralHero({terms:t,active}:{terms:Terms;active?:Active}){
 return <div className="stage-referral-hero" data-preview={!active} aria-label="Главная цель программы">
  <div className="stage-referral-hero-top"><span className="stage-referral-hero-kicker"><Sparkles size={14} aria-hidden/> SPORTBUDDY78 · REWARDS</span><span className="stage-referral-hero-badge">{active?'ПРОГРАММА АКТИВНА':'ГОТОВИТСЯ К ЗАПУСКУ'}</span></div>
  <div className="stage-referral-hero-main"><div><p className="stage-referral-hero-overline">ГЛАВНАЯ НАГРАДА</p><div className="stage-referral-hero-number"><small>ДО</small><strong>{t.milestoneDays}</strong><span>ДНЕЙ<br/>PREMIUM</span></div><p className="stage-referral-hero-sub">За {t.milestoneCount} подтверждённых прямых приглашений</p></div><span className="stage-referral-hero-gift"><Gift size={42} strokeWidth={1.6} aria-hidden/></span></div>
  <div className="stage-referral-hero-route"><span><Users size={20} aria-hidden/><b>{friends(t.milestoneCount)}</b><small>Цель приглашений</small></span><ArrowRight size={20} aria-hidden/><span><Award size={20} aria-hidden/><b>{days(t.milestoneDays)}</b><small>Суммарно до цели</small></span></div>
  <p className="stage-referral-hero-note">{active?'Учитываются только подтверждённые приглашения.':'Предварительные условия. Начисления начнутся только после запуска.'} Разовое пополнение до цели учитывает уже заработанные реферальные дни.</p>
 </div>;
}
function ReferralBenefits({terms:t,preview}:{terms:Terms;preview:boolean}){
 return <section className="stage-referral-block stage-referral-benefits" aria-label="Бонус за приглашение">
  <small className="stage-referral-kicker">{preview?'БУДУЩИЕ БОНУСЫ':'БОНУСЫ ПО ТЕКУЩИМ УСЛОВИЯМ'}</small>
  <h4><Gift size={20} aria-hidden/> Бонус за подтверждение</h4>
  <div className="stage-referral-benefit-grid">
   <div><span><Users size={18} aria-hidden/> Тебе</span><small>ДО</small><strong>+{t.bonusDays}</strong><small>ДНЕЙ PREMIUM</small></div>
   <div><span><UserPlus size={18} aria-hidden/> Другу</span><small>ДО</small><strong>+{t.bonusDays}</strong><small>ДНЕЙ PREMIUM</small></div>
  </div>
  <div className="stage-referral-rule"><Clock size={20} aria-hidden/><div><strong>Лимит: {days(t.inviterCapDays)} за 30 дней</strong><p>Для обычных бонусов приглашающему, в скользящем окне.</p></div></div>
  <details className="stage-referral-details"><summary>Как рассчитывается большая награда <ChevronDown size={16} aria-hidden/></summary><p>Разовое пополнение доводит сумму уже заработанных реферальных дней до цели, а не добавляет весь срок сверх уже начисленного.</p></details><div className="stage-referral-rule"><ShieldCheck size={19} aria-hidden/><p>Подарочные дни не засчитываются для BOX.</p></div>
 </section>;
}
function ReferralQualification({terms:t,preview}:{terms:Terms;preview:boolean}){
 return <section className="stage-referral-block stage-referral-qualification" aria-label="Условия подтверждения">
  <small className="stage-referral-kicker">ТРИ ШАГА · ОДНА ЦЕЛЬ</small>
  <h4><ShieldCheck size={20} aria-hidden/> Как подтверждается приглашение</h4>
  <div className="stage-referral-deadline"><CalendarDays size={23} aria-hidden/><div><strong>{days(t.windowDays)}</strong><small>На выполнение всех условий после регистрации</small></div></div>
  <ol className="stage-referral-visual-steps">
   <li><span className="stage-referral-step-icon"><MailCheck size={23} aria-hidden/><b>01</b></span><div><h5>Новая регистрация</h5><p>Друг вводит твой код при регистрации и подтверждает почту.</p><span className="stage-referral-step-chip">Новый аккаунт</span></div></li>
   <li><span className="stage-referral-step-icon"><Camera size={23} aria-hidden/><b>02</b></span><div><h5>Заполненный профиль</h5><p>Указывает данные, вид спорта и описание. Добавляет минимум {t.minPortfolio} разных фотографий.</p><span className="stage-referral-step-chip">{t.minPortfolio}+ уникальных фото</span></div></li>
   <li><span className="stage-referral-step-icon"><Medal size={23} aria-hidden/><b>03</b></span><div><h5>Активность в приложении</h5><p>Получает медаль за вход в разные дни в пределах срока.</p><span className="stage-referral-step-chip">{days(t.qualificationDays)} с медалью</span></div></li>
  </ol>
  <div className="stage-referral-rule stage-referral-success"><CheckCircle2 size={22} aria-hidden/><div><strong>Приглашение подтверждается автоматически</strong><p>{preview?'После запуска программы и выполнения всех условий.':'Сервер проверяет условия при активности приглашённого участника.'}</p></div></div>
  <details className="stage-referral-details"><summary>Полные правила и защита от накруток <ChevronDown size={16} aria-hidden/></summary><div><p>Для нового приглашения друг должен подтвердить почту, заполнить профиль, загрузить минимум {t.minPortfolio} разных фотографий в портфолио и получить медали за вход: {days(t.qualificationDays)} в течение {days(t.windowDays)}.</p><p>Профиль: имя, подтверждение возраста 18+, пол, город, хотя бы один вид спорта и описание от 10 символов. Одинаковый файл и повторно использованные для квалификации фотографии не засчитываются. Код нельзя привязать задним числом; учитываются только прямые приглашения. Медаль за вход выдаётся не чаще раза за московские сутки. Ранее оформленные приглашения сохраняют свои условия.</p><p>Бонус рассчитывается сервером по условиям, зафиксированным при регистрации друга. Денежных выплат за цепочки приглашений нет.</p></div></details>
 </section>;
}
function ReferralAmbassador({terms:t,active,busy,onApply,productionShare}:{terms:Terms;active?:Active;busy:boolean;onApply?:()=>void;productionShare:boolean}){
 return <section className="stage-referral-block stage-referral-ambassador" aria-label="Амбассадорская программа">
  <div className="stage-referral-ambassador-head"><span className="stage-referral-ambassador-mark"><Award size={28} aria-hidden/></span><div><small className="stage-referral-kicker">SPORTBUDDY78 · AMBASSADOR</small><h4>Стать амбассадором SB78</h4><p>Следующая ступень после достижения цели.</p></div></div>
  <div className="stage-referral-rates-heading"><strong>Планируемые ставки</strong><span>НЕ АКТИВНЫ</span></div>
  <div className="stage-referral-rate-grid"><div><small>PREMIUM УЧАСТНИКОВ</small><strong>{formatReferralRate(t.b2cBps)}<span>%</span></strong><p>От прямых оплаченных подписок</p></div><div><small>БИЗНЕС-ПАРТНЁРЫ</small><strong>{formatReferralRate(t.b2bBps)}<span>%</span></strong><p>От прямых оплаченных размещений</p></div></div>
  <div className="stage-referral-rule"><CalendarDays size={20} aria-hidden/><div><strong>{months(t.commissionMonths)} — планируемый период</strong><p>После одобрения, оформления и активации денежной программы.</p></div></div>
  <div className="stage-referral-ambassador-flow" aria-label="Этапы амбассадорства"><span data-done={active?.yearGranted===true}><Users size={20} aria-hidden/><b>{friends(t.milestoneCount)}</b><small>Порог приглашений</small></span><span data-done={active?.applicationStatus==='prechecked'}><ShieldCheck size={20} aria-hidden/><b>Проверка</b><small>Заявка и условия</small></span><span data-done={false}><LockKeyhole size={20} aria-hidden/><b>Активация</b><small>ИП или НПД</small></span></div>
  {active?.applicationStatus==='pending'?<p className="stage-referral-application-status" role="status">Заявка на рассмотрении.</p>:active?.applicationStatus==='prechecked'?<p className="stage-referral-application-status" role="status">Предварительная проверка пройдена. Для активации потребуется отдельное юридическое оформление (ИП или НПД) и подтверждение условий.</p>:active?.applicationStatus==='declined'?<p className="stage-referral-application-status" role="status">Заявка не прошла предварительную проверку. Обратитесь в поддержку.</p>:active?<button type="button" className="stage-referral-primary" disabled={busy||!active.canApply} onClick={onApply}><UserPlus size={18} aria-hidden/> Подать заявку</button>:<div className="stage-referral-inactive-action"><LockKeyhole size={18} aria-hidden/> Заявка станет доступна после запуска и достижения цели</div>}
  {active&&!active.canApply&&!active.applicationStatus&&<p>Заявка откроется после получения разового бонуса за подтверждённые приглашения.</p>}
  <div className="stage-referral-money-note"><LockKeyhole size={18} aria-hidden/><p>Денежные начисления и выплаты пока недоступны. Ставки предварительные, это не гарантированный доход.{!productionShare?' На тестовом стенде не приглашайте реальных пользователей.':''}</p></div>
 </section>;
}
function ReferralProgress({state}:{state:Active}){
 const t=state.terms,remaining=Math.max(0,t.milestoneCount-state.qualified),progress=state.yearGranted?100:Math.min(100,state.qualified/t.milestoneCount*100);
 return <section className="stage-referral-block stage-referral-goal" aria-label="Мой прогресс">
  <small className="stage-referral-kicker">ТВОЙ РЕЗУЛЬТАТ</small><h4><Medal size={20} aria-hidden/> Мой прогресс</h4>
  <div className="stage-referral-progress-label"><span>Подтверждённые приглашения</span><strong>{state.yearGranted?state.qualified:state.qualified+' / '+t.milestoneCount}</strong></div>
  <progress aria-label="Прогресс к цели Premium" value={progress} max={100}/>
  <div className="stage-referral-stats" aria-label="Статистика приглашений"><div><strong>{state.total}</strong><p>Регистраций по коду</p></div><div data-kind="qualified"><strong>{state.qualified}</strong><p>Подтверждены</p></div>{state.pending!==null&&state.expired!==null?<><div data-kind="pending"><strong>{state.pending}</strong><p>В сроке подтверждения</p></div><div data-kind="expired"><strong>{state.expired}</strong><p>Срок истёк</p></div></>:<div><strong>{state.total-state.qualified}</strong><p>Не подтверждены</p></div>}<div className="stage-referral-stat-earned"><Medal size={24} aria-hidden/><div><strong>{days(state.earnedDays)}</strong><p>Всего начислено Premium</p></div></div></div>
  <p className="stage-referral-progress-note">{state.yearGranted?(state.yearGrant?(state.yearGrant.days===0?'Порог '+state.yearGrant.milestoneCount+' приглашений достигнут; дополнительное пополнение не потребовалось.':'Разовое пополнение получено: '+days(state.yearGrant.days)+' за достижение порога '+state.yearGrant.milestoneCount+' приглашений.'):'Разовое пополнение уже получено.'):remaining>0?remaining+' до цели по текущим условиям.':'Порог текущих условий достигнут. Начисление проверяется автоматически по условиям подтверждаемого приглашения.'}</p>
 </section>;
}

export function StageReferralPanel({source}:{source:RussianReferralClient}){
 const [state,setState]=useState<State|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[showQr,setShowQr]=useState(false);
 const life=useRef<AbortController|null>(null),locked=useRef(false);
 useEffect(()=>{
  const c=new AbortController();life.current=c;locked.current=true;setState(null);setBusy(true);setError('');setNotice('');setShowQr(false);
  source.state(c.signal).then(r=>{if(!c.signal.aborted)setState(r);}).catch(()=>{if(!c.signal.aborted)setError('Не удалось загрузить программу приглашений. Проверьте подключение и повторите.');}).finally(()=>{if(!c.signal.aborted){locked.current=false;setBusy(false);}});
  return()=>{c.abort();if(life.current===c){life.current=null;locked.current=false;}};
 },[source]);
 async function act(fn:(s:AbortSignal)=>Promise<State>){
  const c=life.current;if(!c||locked.current)return;locked.current=true;setBusy(true);setError('');setNotice('');
  try{const r=await fn(c.signal);if(!c.signal.aborted){setState(r);if(!r.enabled)setShowQr(false);}}
  catch(e){if(!c.signal.aborted){if(e instanceof RussianClientError&&e.code==='REFERRAL_DISABLED'){
   setState({enabled:false});setShowQr(false);
   // Fetch the authoritative disabled preview, never retain an old offer or live code.
   try{const fresh=await source.state(c.signal);if(!c.signal.aborted)setState(fresh);}catch{/* Retry remains available. */}
  }else setError(!state?'Не удалось загрузить программу приглашений. Проверьте подключение и повторите.':e instanceof Error&&e.name!=='AbortError'?e.message:'Не удалось обновить приглашения. Повторите попытку.');}}
  finally{if(!c.signal.aborted){locked.current=false;setBusy(false);}}
 }
 async function copy(value:string,label:string){const c=life.current;try{await navigator.clipboard.writeText(value);if(c&&!c.signal.aborted&&life.current===c)setNotice(label+' скопирован'+(label==='Ссылка'?'а':'')+'.');}catch{if(c&&!c.signal.aborted&&life.current===c)setNotice('Выделите и скопируйте вручную.');}}
 async function sharePublic(url:string){const c=life.current;try{if(Capacitor.isNativePlatform()){const capability=await Share.canShare();if(!c||c.signal.aborted||life.current!==c)return;if(!capability.value){await copy(url,'Ссылка');return;}await Share.share({title:'SportBuddy78',text:'Присоединяйся к SportBuddy78',url,dialogTitle:'Поделиться приглашением'});}else if(typeof navigator.share==='function')await navigator.share({title:'SportBuddy78',text:'Присоединяйся к SportBuddy78',url});else await copy(url,'Ссылка');}catch(e){if(c&&!c.signal.aborted&&life.current===c&&!(e instanceof DOMException&&e.name==='AbortError'))setNotice('Не удалось поделиться. Скопируйте ссылку.');}}
 const native=Capacitor.isNativePlatform(),androidTest=import.meta.env.MODE==='migration-android-test',origin=window.location.origin;
 const scope=native?(androidTest?'private-native':'public-native'):(origin===PUBLIC_REFERRAL_ORIGIN?'public-web':'private-web');
 const productionShare=import.meta.env.MODE==='migrated-production'&&(scope==='public-web'||scope==='public-native');
 const website=PUBLIC_REFERRAL_ORIGIN+'/';
 const websiteShare=productionShare&&<div className="stage-referral-block stage-referral-website"><h4><Share2 size={20} aria-hidden/> Поделиться SportBuddy78</h4><p>Обычная ссылка на сервис. Она не включает реферальный код и не даёт бонусов.</p><label>Ссылка на SportBuddy78<input readOnly value={website} onFocus={e=>e.currentTarget.select()}/></label><div className="stage-referral-actions"><button onClick={()=>void copy(website,'Ссылка')}><Copy size={16}/> Скопировать ссылку на сайт</button><button onClick={()=>void sharePublic(website)}><Share2 size={16}/> Поделиться сайтом</button></div></div>;
 const heading=<header className="stage-referral-heading"><span><Users size={25} aria-hidden/></span><div><small>SPORTBUDDY78 · СООБЩЕСТВО</small><h3>Приглашай друзей</h3><p>Делись спортом. Получай бонусы за реальную активность сообщества.</p></div></header>;
 const feedback=<>{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}</>;
 if(!state?.enabled)return <section className="sb-elite-card stage-referral-panel" aria-label="Приглашения и амбассадоры" aria-busy={busy}>
  {heading}
  <div className="stage-referral-status" data-state={busy?'loading':state?'disabled':'error'}><Clock size={22} aria-hidden/><div>{busy?<p role="status">Загружаем программу приглашений…</p>:state&&!state.enabled?<><strong>Готовится к запуску</strong><p role="status">Реферальная программа сейчас отключена. Персональные коды и бонусы пока недоступны.</p></>:<p>Приглашения временно не загрузились. Данные не подменяются нулями.</p>}</div></div>
  {feedback}
  {state?.enabled===false&&state.terms&&<>
   <small className="stage-referral-kicker stage-referral-preview-label">ПРЕДВАРИТЕЛЬНЫЕ УСЛОВИЯ · НЕ АКТИВНЫ</small>
   <ReferralHero terms={state.terms}/>
   <ReferralBenefits terms={state.terms} preview/>
   <ReferralQualification terms={state.terms} preview/>
   <ReferralAmbassador terms={state.terms} busy={busy} productionShare={productionShare}/>
   <div className="stage-referral-rule"><ShieldCheck size={20} aria-hidden/><p>Условия могут измениться до запуска. Сейчас бонусы, коды и денежные выплаты не начисляются.</p></div>
  </>}
  {!busy&&<button type="button" className="stage-referral-retry" onClick={()=>void act(source.state)}><RefreshCw size={17}/> {state?'Проверить доступность':'Повторить загрузку'}</button>}
  {!busy&&websiteShare}
 </section>;
 const invite=state.code?shareReferralLink(state.code,state.linkMode,{scope,origin}):null;
 const publicInvite=!!invite&&state.linkMode==='public';
 // On the isolated APK show a raw-code QR rather than an unusable or public link.
 const qrValue=invite??(state.code&&scope==='private-native'&&state.linkMode==='private'?state.code:null);
 const t=state.terms;
 return <section className="sb-elite-card stage-referral-panel" aria-label="Приглашения и амбассадоры" aria-busy={busy}>
  {heading}
  <ReferralHero terms={t} active={state}/>
  <div className="stage-referral-block stage-referral-share"><small className="stage-referral-kicker">ТВОЯ ПЕРСОНАЛЬНАЯ ССЫЛКА</small><h4><Link2 size={20}/> Личное приглашение</h4>{state.code?<><label>Ваш код<input className="stage-referral-code" readOnly value={state.code} onFocus={e=>e.currentTarget.select()}/></label><button disabled={busy} onClick={()=>void copy(state.code!,'Код')}><Copy size={16}/> Скопировать код</button>{invite&&<><label>{publicInvite?'Ссылка приглашения':'Тестовая ссылка'}<input aria-label={publicInvite?'Ссылка приглашения':'Тестовая ссылка'} readOnly value={invite} onFocus={e=>e.currentTarget.select()}/></label>{!publicInvite&&<p>Открывается только в локальном тестовом браузере. Не отправляйте реальным пользователям.</p>}<div className="stage-referral-actions"><button disabled={busy} onClick={()=>void copy(invite,'Ссылка')}><Copy size={16}/> Скопировать {publicInvite?'ссылку':'тестовую ссылку'}</button>{publicInvite&&<button disabled={busy} className="stage-referral-primary" onClick={()=>void sharePublic(invite)}><Share2 size={16}/> Поделиться приглашением</button>}</div></>}{!invite&&productionShare&&<p>Персональная ссылка пока недоступна. Друг может ввести ваш код при регистрации.</p>}{qrValue&&<><button disabled={busy} aria-expanded={showQr} onClick={()=>setShowQr(x=>!x)}><QrCode size={16}/> {showQr?'Скрыть QR-код':'Показать QR-код'}</button>{showQr&&<div className="stage-referral-qr"><ReferralQr value={qrValue} label={invite?'QR-код приглашения':'QR с кодом для тестовой регистрации'}/><p>{publicInvite?'Откройте QR камерой — код попадёт в регистрацию.':invite?'Локальная тестовая ссылка, не публичное приглашение.':'Тестовый QR содержит только код. Скопируйте его после сканирования.'}</p></div>}</>}</>:<><strong>Получите персональный код</strong><p>Получите свой код и отправьте его другу для регистрации.</p><button disabled={busy} className="stage-referral-primary" onClick={()=>void act(source.issue)}><UserPlus size={18} aria-hidden/> Получить код приглашения</button></>}</div>
  <ReferralProgress state={state}/>
  <button type="button" disabled={busy} onClick={()=>void act(source.recheck)}><RefreshCw size={16}/> Обновить прогресс</button>
  <ReferralBenefits terms={t} preview={false}/>
  <ReferralQualification terms={t} preview={false}/>
  {state.incomingStatus==='pending'&&<div className="stage-referral-block stage-referral-incoming"><h4><Clock size={20} aria-hidden/> Твоё входящее приглашение</h4><p>Ваше приглашение ожидает выполнения условий.</p>{state.incoming&&<p>По вашим условиям: минимум {state.incoming.minPortfolio} разных фото, {state.incoming.qualificationDays} дня с медалью за вход, бонус {state.incoming.bonusDays} дней Premium. До {new Date(state.incoming.expiresAt).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',dateStyle:'short',timeStyle:'short'})} МСК.</p>}</div>}{state.incomingStatus==='qualified'&&<div className="stage-referral-rule"><CheckCircle2 size={20} aria-hidden/><p>Ваше приглашение подтверждено.</p></div>}{state.incomingStatus==='expired'&&<div className="stage-referral-rule"><Clock size={20} aria-hidden/><p>Срок выполнения условий приглашения истёк.</p></div>}
  <ReferralAmbassador terms={t} active={state} busy={busy} onApply={()=>void act(source.apply)} productionShare={productionShare}/>
  {!invite&&websiteShare}
  {feedback}
 </section>;
}
