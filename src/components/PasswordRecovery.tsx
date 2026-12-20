import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,Eye,EyeOff,KeyRound,Lock,Mail} from 'lucide-react';
import type {RussianAuthController} from '../services/russianAuth';

type Props={auth:RussianAuthController;initialEmail:string;onBack:(email:string,success:boolean)=>void};
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
export function PasswordRecovery({auth,initialEmail,onBack}:Props){
 const [email,setEmail]=useState(initialEmail),[sent,setSent]=useState(false);
 const [otp,setOtp]=useState(''),[password,setPassword]=useState(''),[visible,setVisible]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[remaining,setRemaining]=useState(0);
 const request=useRef<AbortController|null>(null),deadline=useRef(0);
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>()=>{request.current?.abort();},[]);
 useEffect(()=>{heading.current?.focus();},[sent]);
 useEffect(()=>{
  if(!sent)return;
  const timer=window.setInterval(()=>setRemaining(Math.max(0,Math.ceil((deadline.current-Date.now())/1000))),1000);
  return ()=>window.clearInterval(timer);
 },[sent]);
 async function run(send:boolean){
  if(request.current||send&&remaining>0)return;
  const c=new AbortController();request.current=c;setBusy(true);setError('');
  try{
   if(send){
    await auth.requestRecovery(email,c.signal);
    if(c.signal.aborted)return;
    setEmail(email.trim());setOtp('');setPassword('');setVisible(false);
    deadline.current=Date.now()+60000;setRemaining(60);setSent(true);
   }else{
    await auth.resetPassword(email,otp,password,c.signal);
    if(!c.signal.aborted)onBack(email,true);
   }
  }catch(e){
   if(!c.signal.aborted)setError(e instanceof TypeError||e instanceof DOMException?'Не удалось связаться с сервером. Проверьте соединение.':e instanceof Error?e.message:'Попробуйте ещё раз.');
  }finally{request.current=null;if(!c.signal.aborted)setBusy(false);}
 }
 return <section className="sb-entry-form sb-recovery">
  <div className="sb-entry-form-heading">
   <div><p className="sb-entry-eyebrow">Доступ к аккаунту</p>
    <h2 tabIndex={-1} ref={heading}>{sent?'Новый пароль':'Восстановление пароля'}</h2>
    <p>{sent?'Если аккаунт существует, код придёт на указанную почту. Проверь также папку «Спам».':'Укажи почту, с которой ты регистрировался в SportBuddy78.'}</p>
   </div><span className="sb-entry-form-icon"><KeyRound size={23}/></span>
  </div>
  <form className="space-y-3" onSubmit={event=>{event.preventDefault();void run(!sent);}}>
   <fieldset disabled={busy} className="space-y-3">
    {!sent?<div className="sb-login-field"><Mail size={17}/><input aria-label="E-mail" placeholder="E-mail" className={field} type="email" autoComplete="email" required maxLength={320} value={email} onChange={event=>setEmail(event.target.value)}/></div>:<>
     <label className="sb-otp-field">Код из письма на <strong>{email}</strong>
      <input aria-label="Код восстановления" className={field} required autoComplete="one-time-code" inputMode="numeric" minLength={6} maxLength={10} value={otp} onChange={event=>setOtp(event.target.value.replace(/\D/g,''))}/>
     </label>
     <div className="sb-login-field"><Lock size={17}/><input aria-label="Новый пароль" className={field} placeholder="Новый пароль" type={visible?'text':'password'} autoComplete="new-password" required minLength={6} value={password} onChange={event=>setPassword(event.target.value)}/>
      <button type="button" aria-label={visible?'Скрыть пароль':'Показать пароль'} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={17}/>:<Eye size={17}/>}</button>
     </div>
     <p className="text-sm">Минимум 6 символов, включая букву и цифру.</p>
    </>}
   </fieldset>
   {error&&<p role="alert" className="text-rose-300">{error}</p>}
   <button type="submit" className="sb-entry-primary w-full" disabled={busy}>{busy?'Подождите…':sent?'Сменить пароль':'Получить код'}</button>
  </form>
  {sent&&<button type="button" className="sb-forgot-password" disabled={busy||remaining>0} onClick={()=>void run(true)}>{remaining?'Повторная отправка через '+remaining+' с':'Отправить код ещё раз'}</button>}
  <button type="button" className="sb-entry-secondary w-full mt-3" onClick={()=>{request.current?.abort();onBack(email,false);}} disabled={busy}><ArrowLeft size={17}/>Вернуться ко входу</button>
 </section>;
}
