import {ShieldCheck,MapPin,Wallet,Flag} from 'lucide-react';
import {FIRST_MEETING_HEADLINE,FIRST_MEETING_SHORT,MEETING_MONEY_RULE,MEETING_REPORT_RULE} from '../../shared/meeting-safety.js';
import './meetingSafetyNotice.css';

export function MeetingSafetyNotice({compact=false,minimal=false,onReport}:{compact?:boolean;minimal?:boolean;onReport?:()=>void}){
 return <aside className={'sb-meeting-safety'+(compact?' is-compact':'')+(minimal?' is-minimal':'')} aria-label="Правило первой встречи">
  <span className="sb-meeting-safety-icon"><ShieldCheck size={23} strokeWidth={2} aria-hidden/></span>
  <div className="sb-meeting-safety-content">
   <small>ПРАВИЛО ПЛАТФОРМЫ · SB78</small><strong>{FIRST_MEETING_HEADLINE}</strong><p>{minimal?'Не соглашайтесь на первую встречу в кафе или ресторане.':FIRST_MEETING_SHORT}</p>
   {!compact&&<><div className="sb-meeting-safety-row"><MapPin size={17} aria-hidden/><p>Выбирайте спортивную площадку, парк, каток или спортивное событие из каталога. SportBuddy78 — не сервис для свиданий в кафе.</p></div><div className="sb-meeting-safety-row"><Wallet size={17} aria-hidden/><p>{MEETING_MONEY_RULE}</p></div><div className="sb-meeting-safety-row"><Flag size={17} aria-hidden/><p>{MEETING_REPORT_RULE}</p></div></>}
   {compact&&<><p className="sb-meeting-safety-money">{minimal?'Не переводите деньги незнакомцам и не сообщайте коды из СМС.':'Не переводите деньги незнакомцам и не сообщайте коды из СМС. Услуги и билеты проверяйте у организатора.'}</p>{!minimal&&!onReport&&<p>Если настаивают — откажитесь и пожалуйтесь в чате.</p>}</>}
   {onReport&&<button type="button" className="sb-meeting-safety-report" onClick={onReport}><Flag size={16} aria-hidden/> Сообщить о небезопасном предложении</button>}
  </div>
 </aside>;
}
