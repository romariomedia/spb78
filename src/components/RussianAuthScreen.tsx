import {useEffect,useRef,useState} from 'react';
import type {RussianAuthController,RussianRegistration} from '../services/russianAuth';
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
export function RussianAuthScreen({auth,incomingReferral=null}:{auth:RussianAuthController;incomingReferral?:string|null}){
 const [referralCode,setReferralCode]=useState(incomingReferral??'');
 const [offeredCode,setOfferedCode]=useState<string|null>(null),seenReferral=useRef(incomingReferral);
 const [mode,setMode]=useState<'login'|'register'|'confirm'>(referralCode?'register':'login'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState(''),[gender,setGender]=useState<RussianRegistration['gender']>('male'),[city,setCity]=useState<RussianRegistration['city']>('spb'),[adult,setAdult]=useState(false),[terms,setTerms]=useState(false),[personal,setPersonal]=useState(false),[otp,setOtp]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[auth]);
 // A warm Android link must not overwrite typed fields or a registration
 // intent already awaiting email confirmation. It is an explicit user choice.
 useEffect(()=>{if(!incomingReferral||seenReferral.current===incomingReferral)return;seenReferral.current=incomingReferral;if(lock.current||mode==='confirm'||email||password||name||referralCode){setOfferedCode(incomingReferral);return;}setReferralCode(incomingReferral);setMode('register');},[incomingReferral]);
 function useOffer(){if(!offeredCode||busy||mode==='confirm')return;setReferralCode(offeredCode);setOfferedCode(null);setMode('register');setError('');}
 async function submit(){
  const c=life.current;if(!c||lock.current)return;lock.current=true;setBusy(true);setError('');
  try{
   if(mode==='register'){await auth.register({email,password,name,gender,city,adultConfirmed:adult,termsAccepted:terms,personalDataAccepted:personal,referralCode},c.signal);if(!c.signal.aborted)setMode('confirm');}
   else if(mode==='confirm')await auth.confirm(otp,c.signal);
   else await auth.login(email,password,c.signal);
  }catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Ошибка авторизации.');}
  finally{lock.current=false;if(!c.signal.aborted){setPassword('');setOtp('');setBusy(false);}}
 }
 return <section className="sb-elite-card p-5 space-y-3"><h2 className="text-xl font-black">SportBuddy78 · {mode==='login'?'Вход':mode==='register'?'Новый аккаунт':'Подтверждение почты'}</h2><p className="text-xs text-slate-400">Изолированная версия. Старые аккаунты Firebase не переносятся.</p>
 {offeredCode&&mode!=='confirm'&&<div className="space-y-2 rounded-xl border border-lime-300/30 p-3"><p>Получено новое приглашение. Использовать его при регистрации?</p><button type="button" className="sb-profile-outline" disabled={busy} onClick={useOffer}>Использовать приглашение</button><button type="button" className="sb-profile-outline" disabled={busy} onClick={()=>setOfferedCode(null)}>Не использовать</button></div>}
 <form onSubmit={e=>{e.preventDefault();void submit();}} className="space-y-3"><fieldset disabled={busy} className="space-y-2">
 {mode!=='confirm'?<><label className="block text-xs">E-mail<input className={field} type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label className="block text-xs">Пароль<input className={field} type="password" autoComplete={mode==='register'?'new-password':'current-password'} required value={password} onChange={e=>setPassword(e.target.value)}/></label></>:<label className="block text-xs">Код из письма на {email}<input className={field} inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,''))}/></label>}
 {mode==='register'&&<><label className="block text-xs">Имя<input className={field} value={name} onChange={e=>setName(e.target.value)}/></label><label className="block text-xs">Пол<select className={field} value={gender} onChange={e=>setGender(e.target.value as RussianRegistration['gender'])}><option value="male">Мужской</option><option value="female">Женский</option></select></label><label className="block text-xs">Город<select className={field} value={city} onChange={e=>setCity(e.target.value as RussianRegistration['city'])}><option value="spb">Санкт-Петербург</option><option value="khb">Хабаровск</option></select></label><label className="block text-xs">Код приглашения (необязательно)<input className={field} value={referralCode} maxLength={26} autoCapitalize="characters" autoComplete="off" placeholder="SB78R-…" onChange={e=>setReferralCode(e.target.value.toUpperCase())}/></label><label className="flex gap-2 text-sm"><input type="checkbox" checked={adult} onChange={e=>setAdult(e.target.checked)}/>Мне исполнилось 18 лет</label><label className="flex gap-2 text-sm"><input type="checkbox" checked={terms} onChange={e=>setTerms(e.target.checked)}/>Принимаю условия использования</label><label className="flex gap-2 text-sm"><input type="checkbox" checked={personal} onChange={e=>setPersonal(e.target.checked)}/>Согласен на обработку персональных данных</label><p className="text-xs text-slate-400">Тестовая форма: публичная регистрация требует подключения актуальных юридических документов.</p></>}
 </fieldset>{error&&<p role="alert" className="text-rose-300">{error}</p>}<button type="submit" className="sb-elite-action" disabled={busy}>{busy?'Проверяем…':mode==='confirm'?'Подтвердить':mode==='register'?'Получить код':'Войти'}</button></form>
 <button className="sb-profile-outline" disabled={busy} onClick={()=>{setMode(mode==='login'?'register':'login');setError('');setPassword('');setOtp('');}}>{mode==='login'?'Создать новый аккаунт':'Войти по паролю'}</button>
 </section>;
}
