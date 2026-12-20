import {Capacitor} from '@capacitor/core';
import {Share} from '@capacitor/share';
import {ReferralQr} from '../components/ReferralQr';
import {shareReferralLink,PUBLIC_REFERRAL_ORIGIN} from '../../shared/referral-links.js';
import {useEffect,useRef,useState} from 'react';
import {Copy,Gift,Users,QrCode,Share2} from 'lucide-react';
import type {RussianReferralClient} from '../services/russianReferrals';
type State=Awaited<ReturnType<RussianReferralClient['state']>>;
export function StageReferralPanel({source}:{source:RussianReferralClient}){
 const [state,setState]=useState<State|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[showQr,setShowQr]=useState(false);
 const life=useRef<AbortController|null>(null),locked=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;locked.current=false;setState(null);setBusy(false);setError('');setNotice('');setShowQr(false);source.state(c.signal).then(r=>{if(!c.signal.aborted)setState(r);}).catch(()=>{});return()=>{c.abort();life.current=null;locked.current=false;};},[source]);
 async function act(fn:(s:AbortSignal)=>Promise<State>){const c=life.current;if(!c||locked.current)return;locked.current=true;setBusy(true);setError('');setNotice('');try{const r=await fn(c.signal);if(!c.signal.aborted)setState(r);}catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Не удалось обновить приглашения.');}finally{if(!c.signal.aborted){locked.current=false;setBusy(false);}}}
 async function copy(value:string,label:string){const c=life.current;try{await navigator.clipboard.writeText(value);if(c&&!c.signal.aborted&&life.current===c)setNotice(label+' скопирован'+(label==='Ссылка'?'а':'')+'.');}catch{if(c&&!c.signal.aborted&&life.current===c)setNotice('Выделите и скопируйте вручную.');}}
 async function sharePublic(url:string){const c=life.current;try{if(Capacitor.isNativePlatform()){const capability=await Share.canShare();if(!c||c.signal.aborted||life.current!==c)return;if(!capability.value){await copy(url,'Ссылка');return;}await Share.share({title:'SportBuddy78',text:'Присоединяйся к SportBuddy78',url,dialogTitle:'Поделиться приглашением'});}else if(typeof navigator.share==='function')await navigator.share({title:'SportBuddy78',text:'Присоединяйся к SportBuddy78',url});else await copy(url,'Ссылка');}catch(e){if(c&&!c.signal.aborted&&life.current===c&&!(e instanceof DOMException&&e.name==='AbortError'))setNotice('Не удалось поделиться. Скопируйте ссылку.');}}
 if(!state?.enabled)return null;
 const native=Capacitor.isNativePlatform(),androidTest=import.meta.env.MODE==='migration-android-test',origin=window.location.origin;
 const scope=native?(androidTest?'private-native':'public-native'):(origin===PUBLIC_REFERRAL_ORIGIN?'public-web':'private-web');
 const invite=state.code?shareReferralLink(state.code,state.linkMode,{scope,origin}):null;
 const publicInvite=!!invite&&state.linkMode==='public';
 // On the isolated APK show a raw-code QR rather than an unusable or public link.
 const qrValue=invite??(state.code&&scope==='private-native'&&state.linkMode==='private'?state.code:null);
 const {terms:t}=state,remaining=Math.max(0,t.milestoneCount-state.qualified),progress=Math.min(100,state.qualified/t.milestoneCount*100);
 return <section className="sb-elite-card p-4 space-y-3" aria-label="Приглашения и амбассадоры">
  <div className="flex items-center gap-2"><Users size={20}/><h3>Приглашай друзей</h3></div>
  <div className="flex items-center gap-2"><Gift size={20}/><strong>{t.milestoneDays} дней Premium за {t.milestoneCount} активных участников</strong></div>
  <div className="flex items-center justify-between gap-2"><span>Подтверждённые приглашения</span><strong>{state.qualified} / {t.milestoneCount}</strong></div>
  <progress className="w-full accent-emerald-500" aria-label="Прогресс годового Premium" value={progress} max={100}/>
  <div className="grid grid-cols-2 gap-3"><div><strong>{state.total}</strong><p>По коду</p></div><div><strong>{state.earnedDays} дней</strong><p>Начислено Premium</p></div></div>
  <p>{state.yearGranted?'Годовой бонус получен.':remaining+' до годового бонуса.'} За каждое подтверждённое приглашение — до {t.bonusDays} дней вам и {t.bonusDays} дней другу (лимит вам {t.inviterCapDays} дней за 30 дней).</p>
  <p>Друг должен подтвердить почту, заполнить профиль, загрузить минимум {t.minPortfolio} разных фотографий в портфолио и получить медаль за вход в {t.qualificationDays} разных дня в течение {t.windowDays} дней.</p>
  {state.code?<div className="space-y-2"><label className="block">Ваш код<input className="w-full min-w-0" readOnly value={state.code} onFocus={e=>e.currentTarget.select()}/></label><button disabled={busy} onClick={()=>void copy(state.code!,'Код')}><Copy size={16}/> Скопировать код</button>{invite&&<div className="space-y-2"><label className="block">{publicInvite?'Ссылка приглашения':'Тестовая ссылка'}<input aria-label={publicInvite?'Ссылка приглашения':'Тестовая ссылка'} className="w-full min-w-0" readOnly value={invite} onFocus={e=>e.currentTarget.select()}/></label>{!publicInvite&&<p className="text-xs opacity-80">Открывается только в локальном тестовом браузере. Не отправляйте реальным пользователям.</p>}<div className="flex flex-wrap gap-2"><button disabled={busy} onClick={()=>void copy(invite,'Ссылка')}><Copy size={16}/> Скопировать {publicInvite?'ссылку':'тестовую ссылку'}</button>{publicInvite&&<button disabled={busy} onClick={()=>void sharePublic(invite)}><Share2 size={16}/> Поделиться приглашением</button>}</div></div>}{qrValue&&<div className="space-y-2"><button disabled={busy} aria-expanded={showQr} onClick={()=>setShowQr(x=>!x)}><QrCode size={16}/> {showQr?'Скрыть QR-код':'Показать QR-код'}</button>{showQr&&<div className="flex flex-col items-center gap-2"><ReferralQr value={qrValue} label={invite?'QR-код приглашения':'QR с кодом для тестовой регистрации'}/><p className="text-xs text-center opacity-80">{publicInvite?'Откройте QR камерой — код попадёт в регистрацию.':invite?'Локальная тестовая ссылка, не публичное приглашение.':'Тестовый QR содержит только код. Скопируйте его после сканирования.'}</p></div>}</div>}</div>:<button disabled={busy} onClick={()=>void act(source.issue)}>Получить код приглашения</button>}
  {state.incomingStatus==='pending'&&<p>Ваше приглашение ожидает выполнения условий.</p>}{state.incomingStatus==='qualified'&&<p>Ваше приглашение подтверждено.</p>}{state.incomingStatus==='expired'&&<p>Срок выполнения условий приглашения истёк.</p>}
  <button disabled={busy} onClick={()=>void act(source.recheck)}>Обновить прогресс</button>
  <div className="border-t border-slate-500/30 pt-3 space-y-2"><h4>Стать амбассадором SB78</h4><p>Планируемые условия: {t.b2cBps/100}% от Premium участников и {t.b2bBps/100}% от подписок бизнеса в течение {t.commissionMonths} месяцев. Только прямые оплаченные подключения после одобрения и активации программы.</p>
  {state.applicationStatus==='pending'?<p role="status">Заявка на рассмотрении.</p>:state.applicationStatus==='prechecked'?<p role="status">Предварительная проверка пройдена. Для активации потребуется отдельное юридическое оформление.</p>:state.applicationStatus==='declined'?<p role="status">Заявка не прошла предварительную проверку. Обратитесь в поддержку.</p>:<button disabled={busy||!state.canApply} onClick={()=>void act(source.apply)}>Подать заявку</button>}
  <p className="text-sm opacity-80">Денежные начисления и выплаты пока недоступны. На тестовом стенде не приглашайте реальных пользователей.</p></div>
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 </section>;
}
