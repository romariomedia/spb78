import {daysLabel} from '../services/boxGoals';
import {Activity,ArrowLeft,Users,Route,Eye,EyeOff,Mail,Lock,MapPin,Calendar,HeartPulse} from 'lucide-react';
import {PasswordRecovery} from './PasswordRecovery';
import {EntryBrand} from './EntryBrand';
import {WebAndroidDownload} from './WebAndroidDownload';
import {isBetaActive} from '../../shared/access-policy.js';
import {LEGAL_DOCUMENTS} from '../lib/legal';

const categories=[
 {title:'Места города',icon:MapPin,image:'city-places',text:'Выбирай спортивные площадки и места для активного отдыха. Приглашай друзей на совместные тренировки.'},
 {title:'Афиша',icon:Calendar,image:'city-events',text:'Следи за спортивными событиями города и находи компанию для похода на матч.'},
 {title:'Восстановление',icon:HeartPulse,image:'city-recovery',text:'Планируй отдых после тренировки. Выбирай спа и места для восстановления.'},
] as const;

import {useEffect,useRef,useState} from 'react';
import type {RussianAuthController,RussianRegistration} from '../services/russianAuth';
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
export function RussianAuthScreen({auth,incomingReferral=null}:{auth:RussianAuthController;incomingReferral?:string|null}){
 const [recovering,setRecovering]=useState(false),[changed,setChanged]=useState(false);
 const [referralCode,setReferralCode]=useState(incomingReferral??'');
 const [offeredCode,setOfferedCode]=useState<string|null>(null),seenReferral=useRef(incomingReferral);
 const [mode,setMode]=useState<'login'|'register'|'confirm'>(referralCode?'register':'login'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState(''),[gender,setGender]=useState<RussianRegistration['gender']>('male'),[city,setCity]=useState<RussianRegistration['city']>('spb'),[adult,setAdult]=useState(false),[terms,setTerms]=useState(false),[personal,setPersonal]=useState(false),[otp,setOtp]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [visible,setVisible]=useState(false),[guest,setGuest]=useState(false),[category,setCategory]=useState(0);
 const [offer,setOffer]=useState<{goals:number[];trialDays:number}|null>(null);
 useEffect(()=>{
  if(mode!=='register'||isBetaActive())return;
  const c=new AbortController();setOffer(null);
  void auth.welcomeOffer(c.signal).then(result=>{if(!c.signal.aborted)setOffer(result);}).catch(()=>{});
  return ()=>c.abort();
 },[auth,mode]);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{window.scrollTo({top:0,left:0,behavior:'instant'});},[]);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[auth]);
 // A warm Android link must not overwrite typed fields or a registration
 // intent already awaiting email confirmation. It is an explicit user choice.
 useEffect(()=>{if(!incomingReferral||seenReferral.current===incomingReferral)return;seenReferral.current=incomingReferral;setGuest(false);if(recovering||lock.current||mode==='confirm'||email||password||name||referralCode){setOfferedCode(incomingReferral);return;}setReferralCode(incomingReferral);setMode('register');},[incomingReferral]);
 function useOffer(){if(!offeredCode||busy||mode==='confirm')return;setReferralCode(offeredCode);setOfferedCode(null);setMode('register');setError('');}
 async function submit(){
  const c=life.current;if(!c||lock.current)return;lock.current=true;setBusy(true);setError('');
  try{
   if(mode==='register'){await auth.register({email,password,name,gender,city,adultConfirmed:adult,termsAccepted:terms,personalDataAccepted:personal,referralCode},c.signal);if(!c.signal.aborted)setMode('confirm');}
   else if(mode==='confirm')await auth.confirm(otp,c.signal);
   else await auth.login(email,password,c.signal);
  }catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Ошибка авторизации.');}
  finally{lock.current=false;if(!c.signal.aborted){setVisible(false);setPassword('');setOtp('');setBusy(false);}}
 }

 function switchMode(next:'login'|'register'){
  if(mode===next)return;
  setChanged(false);setMode(next);setVisible(false);setPassword('');setError('');setOtp('');
 }
 const current=categories[category] ?? categories[0];
 return <div className="sb-entry-shell sb-entry-auth min-h-[100dvh] pt-safe pb-safe">
  <header className="sb-entry-header">
   <EntryBrand/>
   <button type="button" className="sb-entry-secondary sb-entry-browse" disabled={busy}
    onClick={()=>{setVisible(false);setPassword('');setOtp('');setGuest(!guest);if(recovering)setRecovering(false);}}>
    <ArrowLeft size={17} aria-hidden="true"/><span>{guest?'К форме':'Без аккаунта'}</span>
   </button>
  </header>
  <div className="sb-entry-auth-main">
   <section className="sb-entry-auth-intro" aria-label="SportBuddy78 — спортивная экосистема">
          <div className="sb-entry-photo sb-entry-auth-photo">
            <img src="/elite/entry-auth-team.webp" alt="" width={1200} height={675} fetchPriority="high" decoding="async" draggable={false}/>
            <div className="sb-entry-photo-shade"/>
            <div className="sb-entry-photo-copy">
              <span className="sb-entry-eyebrow">ELITE PERFORMANCE 2.0</span>
              <h1>СПОРТ ОБЪЕДИНЯЕТ.<br/><em>ДВИГАЙСЯ ВМЕСТЕ.</em></h1>
            </div>
          </div>
          <p className="sb-entry-intro-description">Найди людей своего темпа, тренируйся, открывай новые маршруты и развивайся в сообществе.</p>
          <div className="sb-entry-pill-row" aria-label="Возможности">
            <span><Users size={16}/> Люди</span><span><Activity size={16}/> Активность</span><span><Route size={16}/> Маршруты</span>
          </div>
          <WebAndroidDownload/>
        </section>
   {guest?<section className="sb-entry-form space-y-3">
    <p className="sb-entry-eyebrow">Знакомство с сервисом</p>
    <div className="sb-guest-categories">{categories.map(({title,icon:Icon},i)=>
     <button key={title} type="button" className="sb-entry-secondary" aria-pressed={category===i} onClick={()=>setCategory(i)}><Icon size={17}/><span>{title}</span></button>)}</div>
    <div aria-live="polite" className="space-y-3">
     <img className="w-full rounded-xl aspect-video object-cover" alt="" src={'/elite/'+current.image+'.webp'}/>
     <h2>{current.title}</h2><p>{current.text}</p>
    </div>
    <button className="sb-entry-primary w-full" type="button" onClick={()=>setGuest(false)}>{mode==='confirm'?'Подтвердить почту':mode==='register'?'Продолжить регистрацию':'Войти'}</button>
   </section>:recovering?<PasswordRecovery auth={auth} initialEmail={email} onBack={(value,success)=>{setRecovering(false);setEmail(value);setChanged(success);}}/>:<section className="sb-entry-form">
    <div className="sb-entry-form-heading">
     <div><p className="sb-entry-eyebrow">{mode==='login'?'Вход в аккаунт':mode==='register'?'Регистрация':'Проверка почты'}</p>
      <h2>{mode==='login'?'С возвращением':mode==='register'?'Создай аккаунт':'Введи код'}</h2>
      <p>{mode==='login'?'Продолжай с того места, где остановился.':mode==='register'?'Заполни данные и подтверди почту.':'Если письма нет во входящих, проверь «Спам».'}</p>
     </div><span className="sb-entry-form-icon"><Activity size={23}/></span>
    </div>
    {changed&&mode==='login'&&<p role="status" className="sb-entry-trial">Пароль изменён. Войди с новым паролем.</p>}
    {!changed&&isBetaActive()?<div className="sb-entry-trial">Premium бесплатно всем до 31 декабря 2026</div>:mode==='register'&&<div className="sb-entry-trial">{offer?<>{daysLabel(offer.trialDays)} Premium новым участникам. Цели BOX при первой регистрации — {offer.goals.join(' / ')}. Засчитывается одна подтверждённая тренировка в день.</>:'Стартовый Premium для новых участников. Условия BOX — в профиле.'}</div>}
    {mode!=='confirm'&&<div className="sb-entry-mode-switch">
     <button type="button" className="sb-entry-mode" disabled={busy} aria-pressed={mode==='register'} onClick={()=>switchMode('register')}>Создать аккаунт</button>
     <button type="button" className="sb-entry-mode" disabled={busy} aria-pressed={mode==='login'} onClick={()=>switchMode('login')}>Войти</button>
    </div>}
 {offeredCode&&mode!=='confirm'&&<div className="space-y-2 rounded-xl border border-lime-300/30 p-3"><p>Получено новое приглашение. Использовать его при регистрации?</p><button type="button" className="sb-profile-outline" disabled={busy} onClick={useOffer}>Использовать приглашение</button><button type="button" className="sb-profile-outline" disabled={busy} onClick={()=>setOfferedCode(null)}>Не использовать</button></div>}
 <form onSubmit={e=>{e.preventDefault();void submit();}} className="space-y-3"><fieldset disabled={busy} className="space-y-2">

    {mode!=='confirm'?<>
     <div className="sb-login-field"><Mail size={17}/><input aria-label="E-mail" placeholder="E-mail" className={field} type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></div>
     <div className="sb-login-field"><Lock size={17}/><input aria-label="Пароль" placeholder="Пароль" className={field} type={visible?'text':'password'} autoComplete={mode==='register'?'new-password':'current-password'} required value={password} onChange={e=>setPassword(e.target.value)}/>
      <button type="button" aria-label={visible?'Скрыть пароль':'Показать пароль'} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={17}/>:<Eye size={17}/>}</button>
     </div>
    </>:<label className="sb-otp-field">Код из письма на <strong>{email}</strong><input required className={field} inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,''))}/></label>}
 {mode==='register'&&<><label className="block text-xs">Имя<input className={field} value={name} onChange={e=>setName(e.target.value)}/></label>
    <label className="block text-xs">Пол<select className={field} value={gender} onChange={e=>setGender(e.target.value as RussianRegistration['gender'])}><option value="male">Мужской</option><option value="female">Женский</option></select></label>
    <label className="block text-xs">Город<select className={field} value={city} onChange={e=>setCity(e.target.value as RussianRegistration['city'])}><option value="spb">Санкт-Петербург</option><option value="khb">Хабаровск</option></select></label>
    <label className="block text-xs">Код приглашения (необязательно)<input className={field} value={referralCode} maxLength={26} autoCapitalize="characters" autoComplete="off" placeholder="SB78R-…" onChange={e=>setReferralCode(e.target.value.toUpperCase())}/></label>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={adult} onChange={e=>setAdult(e.target.checked)}/>Мне исполнилось 18 лет</label>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={terms} onChange={e=>setTerms(e.target.checked)}/>Принимаю условия использования</label>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={personal} onChange={e=>setPersonal(e.target.checked)}/>Согласен на обработку персональных данных</label></>}
    </fieldset>
    {error&&<p role="alert" className="text-rose-300">{error}</p>}
    <button type="submit" className="sb-entry-primary w-full" disabled={busy}>{busy?'Проверяем…':mode==='confirm'?'Подтвердить':mode==='register'?'Получить код':'Войти по e-mail'}</button>
   </form>
   {mode==='login'&&<button className="sb-forgot-password" type="button" disabled={busy} onClick={()=>{setVisible(false);setPassword('');setError('');setChanged(false);setRecovering(true);}}>Забыли пароль? Восстановить по e-mail</button>}
   {mode==='confirm'&&<button type="button" className="sb-entry-secondary mt-3" disabled={busy} onClick={()=>switchMode('login')}>Войти по паролю</button>}
   {mode==='register'&&<p className="text-xs mt-3">Тестовая регистрация. Перед публичным запуском документы будут обновлены.</p>}
   <details className="sb-login-legal"><summary>Правовые документы</summary>
    {LEGAL_DOCUMENTS.filter(doc=>['terms','privacy','consent'].includes(doc.id)).map(doc=>
     <details key={doc.id}><summary>{doc.title}</summary>{doc.sections.map((section,i)=>
      <div key={i}><strong>{section.heading}</strong>{section.body.map((line,j)=><p key={j}>{line}</p>)}</div>)}</details>)}
   </details>
  </section>}
 </div>
 </div>;
}
