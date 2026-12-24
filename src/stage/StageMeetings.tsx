import {StageGuide} from './StageGuide';
import {MeetingSafetyNotice} from '../components/MeetingSafetyNotice';
import {useEffect,useRef,useState} from 'react';
import {CalendarDays,ShieldCheck,Clock3} from 'lucide-react';
import type {RussianModules} from '../services/russianModules';
import type {MatchInvitation,ConfirmedMeeting,MeetingAction,MeetingReliability} from '../services/russianSocial';
import {useStageVisibleRefresh} from './useStageVisibleRefresh';
const labels={proposed:'Ожидает подтверждения',confirmed:'Встреча подтверждена',cancelled:'Встреча отменена',completed:'Оба отметили присутствие',reported:'Жалоба на неявку'};
function cityTime(value:string,city:'spb'|'khb'){return new Date(value).toLocaleString('ru-RU',{timeZone:city==='spb'?'Europe/Moscow':'Asia/Vladivostok',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});}
function MeetingCard({m,uid,busy,act,name}:{m:ConfirmedMeeting;uid:string;busy:boolean;act:(a:MeetingAction)=>void;name?:string}){
 const [text,setText]=useState(''),[form,setForm]=useState<'report'|'respond'|'appeal'|null>(null);
 useEffect(()=>{setForm(null);setText('');},[m.status,m.report?.status,m.report?.response,m.report?.appeal]);
 const actions=(operation:'confirm'|'cancel'|'attend')=>{if(operation==='cancel'&&!window.confirm('Отменить встречу? Второй участник увидит отмену в приложении.'))return;act({operation,id:m.id});};
 return <article className="stage-meeting-card">
  <strong>{m.place.title}</strong>{name&&<small>С кем: {name}</small>}
  <p>{cityTime(m.startsAt,m.place.city)} · {m.place.city==='spb'?'Санкт-Петербург':'Хабаровск'}</p><small>{m.place.address}</small>
  <div className="stage-meeting-status"><Clock3 size={16}/>{labels[m.status]}</div>
  {m.status==='proposed'&&<small>{m.proposedBy===uid?'Ждём подтверждения второго участника.':'Подтвердите место и время, только если готовы прийти.'}</small>}
  {m.cancelledAt&&<small>Отменено {m.cancelledBy===uid?'вами':'вторым участником'} до начала. Нарушение не начисляется.</small>}
  {m.attended&&<small>Вы отметили своё присутствие.</small>}
  {m.canConfirm&&<MeetingSafetyNotice compact minimal/>}
  {m.canConfirm&&<button type="button" className="sb-elite-action" disabled={busy} onClick={()=>actions('confirm')}>Подтвердить встречу</button>}
  {m.canCancel&&<button type="button" disabled={busy} onClick={()=>actions('cancel')}>Отменить встречу</button>}
  {m.canAttend&&<button type="button" disabled={busy} onClick={()=>actions('attend')}>Я на месте / пришёл</button>}
  {m.canReport&&<button type="button" disabled={busy} onClick={()=>setForm('report')}>Сообщить о неявке</button>}
  {m.report&&<div className="stage-meeting-report"><strong>{m.report.accused?'Жалоба о вашей неявке':'Ваша жалоба'}</strong><p>{m.report.status==='resolved'?'Нарушение подтверждено':m.report.status==='dismissed'?'Жалоба отклонена':'На рассмотрении. Решение ещё не принято.'}</p>{m.report.level!==null&&<small>Уровень нарушения: {m.report.level}</small>}{m.report.decision&&<p>{m.report.decision}</p>}{m.canRespond&&<button type="button" disabled={busy} onClick={()=>setForm('respond')}>Дать объяснение</button>}{m.canAppeal&&<button type="button" disabled={busy} onClick={()=>setForm('appeal')}>Оспорить решение</button>}</div>}
  {form&&<div className="stage-meeting-report"><label>{form==='report'?'Что произошло?':form==='appeal'?'Почему решение следует пересмотреть?':'Расскажите, что произошло.'}<textarea aria-label="Комментарий о встрече" maxLength={500} rows={3} value={text} onChange={e=>setText(e.target.value)}/></label><small>От 5 до 500 символов. Не добавляйте чужие личные данные.</small><button type="button" disabled={busy||text.trim().length<5} onClick={()=>act({operation:form,id:m.id,text:text.trim()})}>Отправить</button><button type="button" disabled={busy} onClick={()=>setForm(null)}>Отмена</button></div>}
 </article>;
}
export function StageMeetings({modules,uid,invitation,names}:{modules:RussianModules;uid:string;invitation?:MatchInvitation;names?:Record<string,string>}){
 const [open,setOpen]=useState(false),[items,setItems]=useState<ConfirmedMeeting[]>([]),[policy,setPolicy]=useState<MeetingReliability|null>(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(''),[time,setTime]=useState('');
 const watch=open||!invitation;
 const pending=useRef<{time:string;id:string}|null>(null),life=useRef<AbortController|null>(null),lock=useRef(false),revision=useRef(0);
 async function load(s:AbortSignal){const current=revision.current;const r=await modules.social.meetings(s);if(!s.aborted&&revision.current===current){setItems(r.meetings);setPolicy(r.reliability);}}
 useEffect(()=>{if(!watch)return;const c=new AbortController();life.current=c;setLoading(true);setError('');void load(c.signal).catch(e=>{if(!c.signal.aborted)setError(e instanceof Error?e.message:'Не удалось загрузить встречи.');}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>{c.abort();life.current=null;lock.current=false;};},[watch,modules]);
 useStageVisibleRefresh(watch,modules.scopeKey+':meetings:'+ (invitation?.version??'all'),15000,async s=>{if(!lock.current)await load(s);});
 async function act(a:MeetingAction){const c=life.current;if(!c||lock.current)return;revision.current++;lock.current=true;setBusy(true);setError('');try{const m=await modules.social.meeting(a,c.signal);if(!c.signal.aborted){setItems(old=>[m,...old.filter(i=>i.id!==m.id)]);if(a.operation==='propose'){pending.current=null;setTime('');}await load(c.signal);}}catch(e){if(!c.signal.aborted){setError(e instanceof Error?e.message:'Не удалось выполнить действие.');try{await load(c.signal);}catch{/* Keep confirmed state. */}}}finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}}
 const selected=invitation?items.filter(i=>i.version===invitation.version):items;
 const active=selected.some(i=>['proposed','confirmed'].includes(i.status)&&Date.parse(i.startsAt)>Date.now()-48*3600000);
 function propose(){if(!invitation?.place||!time)return;const offset=invitation.place.city==='spb'?'+03:00':'+10:00';const at=new Date(time+':00'+offset);if(!Number.isFinite(at.getTime()))return;const start=at.toISOString(),request=pending.current?.time===start?pending.current:{time:start,id:crypto.randomUUID()};pending.current=request;void act({operation:'propose',id:request.id,version:invitation.version,targetUserId:invitation.targetUserId,startsAt:start});}
 return <section className="stage-meetings" aria-label={invitation?'Планирование встречи':'Мои встречи'}>
  <button type="button" className="sb-profile-outline" disabled={busy} aria-expanded={open} onClick={()=>setOpen(v=>!v)}><CalendarDays size={18}/>{invitation?'Согласовать дату и время':'Мои встречи'}</button>
  {!invitation&&!open&&policy&&(policy.count>0||items.some(m=>m.canConfirm||m.canRespond||m.canAppeal))&&<div className="stage-meeting-policy" role="status"><ShieldCheck size={20}/><div>{policy.blockedUntil?<strong>Новые встречи временно ограничены.</strong>:policy.count>0?<strong>{policy.count===1?'Первое предупреждение':policy.count===2?'Последнее предупреждение':'Есть подтверждённые нарушения'}</strong>:<strong>Встречи требуют вашего внимания</strong>}<p>Откройте «Мои встречи», чтобы посмотреть детали и ответить.</p></div></div>}
  {open&&<div className="stage-meeting-list"><div className="stage-meeting-policy"><ShieldCheck size={20}/><div><strong>Уважайте время друг друга</strong><p>Нарушение учитывается только после подтверждения модератором. Отмена до начала — без штрафа. При неявке отметьте своё присутствие и подайте жалобу через 30 минут, не позднее 48 часов.</p>{policy&&<p>Ваши подтверждённые нарушения за 90 дней: {policy.count}. {policy.blockedUntil?'Ограничение до '+new Date(policy.blockedUntil).toLocaleString('ru-RU'):policy.count===1?'Первое предупреждение.':policy.count===2?'Последнее предупреждение.':''}</p>}</div></div>
   {error&&<p role="alert">{error}</p>}{loading?<p role="status">Загружаем встречи…</p>:<>{invitation?.place&&!active&&policy&&!policy.blockedUntil&&<div className="stage-meeting-card"><strong>{invitation.place.title}</strong><StageGuide id="meeting"/><MeetingSafetyNotice compact minimal/><label>Дата и время ({invitation.place.city==='spb'?'МСК':'Хабаровск, UTC+10'})<input aria-label="Дата и время встречи" type="datetime-local" value={time} onChange={e=>setTime(e.target.value)} disabled={busy}/></label><small>Второй участник должен подтвердить выбранное место и время. Это не бронирование.</small><button type="button" className="sb-elite-action" disabled={busy||!time} onClick={propose}>Предложить встречу</button></div>}{selected.length===0&&!invitation&&<p>Подтверждённых встреч и предложений пока нет.</p>}{selected.map(m=><MeetingCard key={m.id} m={m} uid={uid} busy={busy} act={a=>void act(a)} name={names?.[m.targetUserId]}/>)}</>}
  <button type="button" disabled={busy||loading} onClick={()=>{const s=life.current?.signal;if(s){setLoading(true);void load(s).catch(e=>setError(String(e))).finally(()=>{if(!s.aborted)setLoading(false);});}}}>Обновить встречи</button>
  </div>}
 </section>;
}
