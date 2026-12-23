import {useEffect,useRef,useState} from 'react';
import {ArrowRight,BriefcaseBusiness,ChevronRight,ClipboardCheck,ShieldCheck,Store} from 'lucide-react';
import type {RussianBusinessClient} from '../services/russianBusiness';
import type {PartnerApplicationDraft,PartnerApplicationsState} from '../services/partnerOnboarding';
import {RussianBusinessPanel} from '../components/RussianBusinessPanel';
import '../components/partnerCabinet.css';

function usePartnerStatus(source:RussianBusinessClient){
 const [state,setState]=useState<PartnerApplicationsState|null>(null),[error,setError]=useState(false),[revision,setRevision]=useState(0);
 useEffect(()=>{const c=new AbortController();setError(false);setState(null);source.applications(c.signal).then(r=>{if(!c.signal.aborted)setState(r);}).catch(()=>{if(!c.signal.aborted)setError(true);});return()=>c.abort();},[source,revision]);
 return {state,error,refresh:()=>setRevision(x=>x+1)};
}
export function StagePartnerEntry({source,disabled,onOpen}:{source:RussianBusinessClient;disabled:boolean;onOpen:()=>void}){
 const {state}=usePartnerStatus(source),pending=state?.items.some(x=>x.status==='pending');
 return <button disabled={disabled} className="stage-profile-feature stage-profile-partner" onClick={onOpen}><span className="stage-profile-feature-icon"><BriefcaseBusiness size={26} aria-hidden/></span><span><strong>{state?.cabinet?'Кабинет партнёра':pending?'Моя заявка на партнёрство':'Для бизнеса'}</strong><small>{state?.cabinet?'Карточки, реклама и аналитика':pending?'Проверить статус заявки':'Разместить площадку или услуги'}</small></span><ChevronRight size={20} aria-hidden/></button>;
}
const blank=(city:'spb'|'khb'):PartnerApplicationDraft=>({subjectType:'venue',city,name:'',address:'',description:'',contact:'',website:'',services:'',recoveryKind:null,confirmed:false});
const statuses={pending:'На проверке',approved:'Одобрена',declined:'Отклонена'};
export function StagePartnerAccess({source,city,onTrainer,onBusyChange}:{source:RussianBusinessClient;city:'spb'|'khb';onTrainer:()=>void;onBusyChange?:(value:boolean)=>void}){
 const {state,error,refresh}=usePartnerStatus(source);
 const [form,setForm]=useState(false),[draft,setDraft]=useState(()=>blank(city)),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[failure,setFailure]=useState('');
 const requestId=useRef(''),life=useRef<AbortController|null>(null),locked=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 useEffect(()=>{onBusyChange?.(busy);return()=>onBusyChange?.(false);},[busy,onBusyChange]);
 const update=<K extends keyof PartnerApplicationDraft>(key:K,value:PartnerApplicationDraft[K])=>{if(busy)return;setDraft(s=>({...s,[key]:value}));requestId.current='';};
 async function submit(){
  const c=life.current;if(!c||locked.current||!draft.confirmed)return;
  locked.current=true;setBusy(true);setFailure('');setNotice('');
  if(!requestId.current)requestId.current=crypto.randomUUID();
  try{await source.submitApplication(draft,requestId.current,c.signal);if(!c.signal.aborted){setNotice('Заявка отправлена. Администратор проверит сведения и право представлять организацию.');setForm(false);setDraft(blank(city));requestId.current='';refresh();}}
  catch(e){if(!c.signal.aborted)setFailure(e instanceof Error?e.message:'Не удалось отправить заявку.');}
  finally{locked.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 if(!state)return <section className="sb-business"><div className="sb-business-surface">{error?<><p role="alert">Не удалось проверить доступ к партнёрству.</p><button onClick={refresh}>Повторить</button></>:<p role="status">Проверяем доступ…</p>}</div></section>;
 const ready=draft.name.trim().length>=2&&draft.address.trim().length>=3&&draft.description.trim().length>=10&&draft.contact.trim().length>=5&&draft.services.trim().length>=2&&draft.confirmed;
 return <section className="sb-business sb-partner-access">
  {!state.cabinet&&!form&&<header className="sb-business-hero"><div><p className="sb-business-eyebrow">SPORTBUDDY78 / BUSINESS</p><h2>Развивайте бизнес вместе со SportBuddy78</h2><p className="sb-business-muted">Публикуйте свои услуги для спортивного сообщества. Доступ к кабинету открывается после проверки организации.</p></div><Store size={32} aria-hidden/></header>}
  {!state.cabinet&&!form&&<section className="sb-business-surface"><h3>Как стать партнёром</h3><div className="sb-partner-steps"><div><ClipboardCheck/><span><strong>1. Подайте заявку</strong><small>Укажите бизнес, город, адрес, услуги и контакт для проверки.</small></span></div><div><ShieldCheck/><span><strong>2. Подтвердите право представлять бизнес</strong><small>Администратор проверяет заявку и привязывает существующую карточку или создаёт черновик.</small></span></div><div><BriefcaseBusiness/><span><strong>3. Управляйте размещением</strong><small>Ваши карточки, фотографии, обращения, статистика и реклама.</small></span></div></div><button className="sb-business-primary" onClick={()=>setForm(true)}>Подать заявку <ArrowRight size={18}/></button><button className="sb-business-link" onClick={onTrainer}>Я персональный тренер · Спортивный ID <ArrowRight size={16}/></button></section>}
  {notice&&<p role="status" className="sb-business-success">{notice}</p>}{failure&&<p role="alert">{failure}</p>}
  {state.items.length>0&&<section className="sb-business-surface"><div className="sb-business-heading"><h3>Мои заявки на размещение</h3><button disabled={busy} className="sb-business-link" onClick={refresh}>Обновить статус</button></div>{state.items.map(x=><article className="sb-business-pilot" key={x.id}><strong>{x.details.name}</strong><span className="sb-business-status" data-published={x.status==='approved'}>{statuses[x.status]}</span><p className="sb-business-muted">{x.city==='spb'?'Санкт-Петербург':'Хабаровск'} · {x.subjectType==='venue'?'Спортивная площадка':'Восстановление'}</p>{x.response&&<p>{x.response}</p>}{x.status==='approved'&&<small>Карточка: {x.subjectId}</small>}</article>)}</section>}
  {state.cabinet&&!form&&<button className="sb-business-primary" onClick={()=>setForm(true)}>Добавить бизнес <ArrowRight size={18}/></button>}
  {form&&<form className="sb-business-surface sb-business-fields" onSubmit={e=>{e.preventDefault();if(ready)void submit();}}><h3>Заявка на размещение бизнеса</h3><p className="sb-business-muted">Данные получит только администратор. Заявка не публикуется и не включает платную подписку.</p><fieldset disabled={busy}>
   <label>Категория<select value={draft.subjectType} onChange={e=>{const type=e.target.value as PartnerApplicationDraft['subjectType'];update('subjectType',type);update('recoveryKind',type==='massage'?'massage':null);}}><option value="venue">Площадка / спортивный клуб</option><option value="massage">SPA / бассейн / восстановление</option></select></label>
   {draft.subjectType==='massage'&&<label>Вид восстановления<select value={draft.recoveryKind??'massage'} onChange={e=>update('recoveryKind',e.target.value as PartnerApplicationDraft['recoveryKind'])}><option value="massage">Массаж</option><option value="pool">Бассейн</option><option value="spa">SPA / термы</option><option value="cold">Холодовые процедуры</option><option value="hyperbaric">Барокамера (лицензия проверяется отдельно)</option></select></label>}<label>Город<select value={draft.city} onChange={e=>update('city',e.target.value as PartnerApplicationDraft['city'])}><option value="spb">Санкт-Петербург</option><option value="khb">Хабаровск</option></select></label>
   <label>Название бизнеса<input required minLength={2} maxLength={100} value={draft.name} onChange={e=>update('name',e.target.value)}/></label>
   <label>Адрес<input required minLength={3} maxLength={300} value={draft.address} onChange={e=>update('address',e.target.value)}/></label>
   <label>{draft.subjectType==='venue'?'Виды спорта (через запятую)':'Основные услуги'}<input required maxLength={200} value={draft.services} onChange={e=>update('services',e.target.value)}/></label>
   <label>Краткое описание<textarea required minLength={10} maxLength={1500} rows={4} value={draft.description} onChange={e=>update('description',e.target.value)}/></label>
   <label>Телефон или e-mail для связи с вами<input required minLength={5} maxLength={120} value={draft.contact} onChange={e=>update('contact',e.target.value)}/></label>
   <label>Официальный сайт или страница компании (необязательно)<input placeholder="https://" type="url" maxLength={500} value={draft.website} onChange={e=>update('website',e.target.value)}/></label>
   <label className="check"><input type="checkbox" checked={draft.confirmed} onChange={e=>update('confirmed',e.target.checked)}/>Я представляю указанный бизнес и согласен передать сведения администратору для проверки.</label>
   <button className="sb-business-primary" disabled={!ready||busy} type="submit">{busy?'Отправляем…':'Отправить заявку'}</button><button type="button" disabled={busy} onClick={()=>setForm(false)}>Назад</button></fieldset></form>}
  {state.cabinet&&!form&&<RussianBusinessPanel source={source}/>}
 </section>;
}
