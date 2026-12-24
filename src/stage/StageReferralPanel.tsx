import {Capacitor} from '@capacitor/core';
import {Share} from '@capacitor/share';
import {ReferralQr} from '../components/ReferralQr';
import {shareReferralLink,PUBLIC_REFERRAL_ORIGIN} from '../../shared/referral-links.js';
import {useEffect,useRef,useState} from 'react';
import {Copy,Gift,Users,QrCode,Share2,RefreshCw} from 'lucide-react';
import type {RussianReferralClient} from '../services/russianReferrals';
import {RussianClientError} from '../services/russianSessionTransport';
import './StageReferralPanel.css';
type State=Awaited<ReturnType<RussianReferralClient['state']>>;
export function StageReferralPanel({source}:{source:RussianReferralClient}){
 const [state,setState]=useState<State|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[showQr,setShowQr]=useState(false);
 const life=useRef<AbortController|null>(null),locked=useRef(false);
 useEffect(()=>{
  const c=new AbortController();life.current=c;locked.current=true;setState(null);setBusy(true);setError('');setNotice('');setShowQr(false);
  source.state(c.signal).then(r=>{if(!c.signal.aborted)setState(r);}).catch(()=>{if(!c.signal.aborted)setError('Не удалось загрузить программу приглашений. Проверьте подключение и повторите.');}).finally(()=>{if(!c.signal.aborted){locked.current=false;setBusy(false);}});
  return()=>{c.abort();if(life.current===c){life.current=null;locked.current=false;}};
 },[source]);
 async function act(fn:(s:AbortSignal)=>Promise<State>){const c=life.current;if(!c||locked.current)return;locked.current=true;setBusy(true);setError('');setNotice('');try{const r=await fn(c.signal);if(!c.signal.aborted){setState(r);if(!r.enabled)setShowQr(false);}}catch(e){if(!c.signal.aborted){if(e instanceof RussianClientError&&e.code==='REFERRAL_DISABLED'){setState({enabled:false});setShowQr(false);}else setError(!state?'Не удалось загрузить программу приглашений. Проверьте подключение и повторите.':e instanceof Error&&e.name!=='AbortError'?e.message:'Не удалось обновить приглашения. Повторите попытку.');}}finally{if(!c.signal.aborted){locked.current=false;setBusy(false);}}}
 async function copy(value:string,label:string){const c=life.current;try{await navigator.clipboard.writeText(value);if(c&&!c.signal.aborted&&life.current===c)setNotice(label+' скопирован'+(label==='Ссылка'?'а':'')+'.');}catch{if(c&&!c.signal.aborted&&life.current===c)setNotice('Выделите и скопируйте вручную.');}}
 async function sharePublic(url:string){const c=life.current;try{if(Capacitor.isNativePlatform()){const capability=await Share.canShare();if(!c||c.signal.aborted||life.current!==c)return;if(!capability.value){await copy(url,'Ссылка');return;}await Share.share({title:'SportBuddy78',text:'Присоединяйся к SportBuddy78',url,dialogTitle:'Поделиться приглашением'});}else if(typeof navigator.share==='function')await navigator.share({title:'SportBuddy78',text:'Присоединяйся к SportBuddy78',url});else await copy(url,'Ссылка');}catch(e){if(c&&!c.signal.aborted&&life.current===c&&!(e instanceof DOMException&&e.name==='AbortError'))setNotice('Не удалось поделиться. Скопируйте ссылку.');}}
 const native=Capacitor.isNativePlatform(),androidTest=import.meta.env.MODE==='migration-android-test',origin=window.location.origin;
 const scope=native?(androidTest?'private-native':'public-native'):(origin===PUBLIC_REFERRAL_ORIGIN?'public-web':'private-web');
 const productionShare=import.meta.env.MODE==='migrated-production'&&(scope==='public-web'||scope==='public-native');
 const website=PUBLIC_REFERRAL_ORIGIN+'/';
 const websiteShare=productionShare&&<div className="stage-referral-block"><strong>Поделиться SportBuddy78</strong><p>Обычная ссылка на сервис. Она не включает реферальный код и не даёт бонусов.</p><label>Ссылка на SportBuddy78<input readOnly value={website} onFocus={e=>e.currentTarget.select()}/></label><div className="stage-referral-actions"><button onClick={()=>void copy(website,'Ссылка')}><Copy size={16}/> Скопировать ссылку на сайт</button><button onClick={()=>void sharePublic(website)}><Share2 size={16}/> Поделиться сайтом</button></div></div>;
 const heading=<header className="stage-referral-heading"><span><Users size={24} aria-hidden/></span><div><h3>Приглашай друзей</h3><p>Спорт объединяет. Приглашай людей на SportBuddy78.</p></div></header>;
 const feedback=<>{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}</>;
 if(!state?.enabled)return <section className="sb-elite-card stage-referral-panel" aria-label="Приглашения и амбассадоры" aria-busy={busy}>
  {heading}
  {busy?<p role="status">Загружаем программу приглашений…</p>:state&&!state.enabled?<p role="status">Реферальная программа сейчас отключена. Персональные коды и бонусы пока недоступны.</p>:null}
  {feedback}
  {!busy&&<button type="button" className="stage-referral-retry" onClick={()=>void act(source.state)}><RefreshCw size={17}/> {state?'Проверить доступность':'Повторить загрузку'}</button>}
  {!busy&&websiteShare}
 </section>;
 const invite=state.code?shareReferralLink(state.code,state.linkMode,{scope,origin}):null;
 const publicInvite=!!invite&&state.linkMode==='public';
 // On the isolated APK show a raw-code QR rather than an unusable or public link.
 const qrValue=invite??(state.code&&scope==='private-native'&&state.linkMode==='private'?state.code:null);
 const {terms:t}=state,remaining=Math.max(0,t.milestoneCount-state.qualified),progress=state.yearGranted?100:Math.min(100,state.qualified/t.milestoneCount*100);
 return <section className="sb-elite-card stage-referral-panel" aria-label="Приглашения и амбассадоры" aria-busy={busy}>
  {heading}
  <div className="stage-referral-block stage-referral-goal"><div className="stage-referral-goal-title"><Gift size={22} aria-hidden/><strong>{state.yearGranted?'Бонус за приглашения получен':`${t.milestoneDays} дней Premium за ${t.milestoneCount} активных участников`}</strong></div>
   <div className="stage-referral-progress-label"><span>Подтверждённые приглашения</span><strong>{state.yearGranted?state.qualified:state.qualified+' / '+t.milestoneCount}</strong></div>
   <progress aria-label="Прогресс годового Premium" value={progress} max={100}/>
   <div className="stage-referral-stats"><div><strong>{state.total}</strong><p>По коду</p></div><div><strong>{state.earnedDays} дней</strong><p>Начислено Premium</p></div></div>
   <p>{state.yearGranted?'Годовой бонус получен.':remaining>0?remaining+' до цели по текущим условиям.':'Цель достигнута. Начисление проверяется при подтверждении приглашения по его условиям.'} За каждое подтверждённое приглашение — до {t.bonusDays} дней вам и {t.bonusDays} дней другу (лимит вам {t.inviterCapDays} дней за 30 дней).</p></div>
  <p>Для нового приглашения друг должен подтвердить почту, заполнить профиль, загрузить минимум {t.minPortfolio} разных фотографий в портфолио и получить медаль за вход в {t.qualificationDays} разных дня в течение {t.windowDays} дней. Условия ранее оформленных приглашений сохраняются.</p>
  <div className="stage-referral-block">{state.code?<><label>Ваш код<input readOnly value={state.code} onFocus={e=>e.currentTarget.select()}/></label><button disabled={busy} onClick={()=>void copy(state.code!,'Код')}><Copy size={16}/> Скопировать код</button>{invite&&<><label>{publicInvite?'Ссылка приглашения':'Тестовая ссылка'}<input aria-label={publicInvite?'Ссылка приглашения':'Тестовая ссылка'} readOnly value={invite} onFocus={e=>e.currentTarget.select()}/></label>{!publicInvite&&<p>Открывается только в локальном тестовом браузере. Не отправляйте реальным пользователям.</p>}<div className="stage-referral-actions"><button disabled={busy} onClick={()=>void copy(invite,'Ссылка')}><Copy size={16}/> Скопировать {publicInvite?'ссылку':'тестовую ссылку'}</button>{publicInvite&&<button disabled={busy} onClick={()=>void sharePublic(invite)}><Share2 size={16}/> Поделиться приглашением</button>}</div></>}{!invite&&productionShare&&<p>Персональная ссылка пока недоступна. Друг может ввести ваш код при регистрации.</p>}{qrValue&&<><button disabled={busy} aria-expanded={showQr} onClick={()=>setShowQr(x=>!x)}><QrCode size={16}/> {showQr?'Скрыть QR-код':'Показать QR-код'}</button>{showQr&&<div className="stage-referral-qr"><ReferralQr value={qrValue} label={invite?'QR-код приглашения':'QR с кодом для тестовой регистрации'}/><p>{publicInvite?'Откройте QR камерой — код попадёт в регистрацию.':invite?'Локальная тестовая ссылка, не публичное приглашение.':'Тестовый QR содержит только код. Скопируйте его после сканирования.'}</p></div>}</>}</>:<><strong>Персональное приглашение</strong><p>Получите свой код и отправьте его другу для регистрации.</p><button disabled={busy} onClick={()=>void act(source.issue)}>Получить код приглашения</button></>}</div>
  {!invite&&websiteShare}
  {state.incomingStatus==='pending'&&<div className="stage-referral-block"><p>Ваше приглашение ожидает выполнения условий.</p>{state.incoming&&<p>По вашим условиям: минимум {state.incoming.minPortfolio} разных фото, {state.incoming.qualificationDays} дня с медалью за вход, бонус {state.incoming.bonusDays} дней Premium. До {new Date(state.incoming.expiresAt).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',dateStyle:'short',timeStyle:'short'})} МСК.</p>}</div>}{state.incomingStatus==='qualified'&&<p>Ваше приглашение подтверждено.</p>}{state.incomingStatus==='expired'&&<p>Срок выполнения условий приглашения истёк.</p>}
  <button disabled={busy} onClick={()=>void act(source.recheck)}><RefreshCw size={16}/> Обновить прогресс</button>
  <div className="stage-referral-block"><h4>Стать амбассадором SB78</h4><p>Планируемые условия: {t.b2cBps/100}% от Premium участников и {t.b2bBps/100}% от подписок бизнеса в течение {t.commissionMonths} месяцев. Только прямые оплаченные подключения после одобрения и активации программы.</p>
  {state.applicationStatus==='pending'?<p role="status">Заявка на рассмотрении.</p>:state.applicationStatus==='prechecked'?<p role="status">Предварительная проверка пройдена. Для активации потребуется отдельное юридическое оформление.</p>:state.applicationStatus==='declined'?<p role="status">Заявка не прошла предварительную проверку. Обратитесь в поддержку.</p>:<button disabled={busy||!state.canApply} onClick={()=>void act(source.apply)}>Подать заявку</button>}
  <p>Денежные начисления и выплаты пока недоступны.{!productionShare?' На тестовом стенде не приглашайте реальных пользователей.':''}</p></div>
  {feedback}
 </section>;
}
