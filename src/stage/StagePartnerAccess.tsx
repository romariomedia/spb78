import {useBackLayer} from '../hooks/useMobileNavigation';
import {PARTNER_ENTITY_LABELS,normalizePartnerIdentity,partnerInnLength,partnerRegistrationLength} from '../../shared/partner-entity.js';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,BriefcaseBusiness,ChevronRight,ClipboardCheck,ShieldCheck,Store} from 'lucide-react';
import type {RussianBusinessClient,BusinessPlan} from '../services/russianBusiness';
import type {PartnerApplicationDraft,PartnerApplicationsState,PartnerIdentity} from '../services/partnerOnboarding';
import {useStageVisibleRefresh} from './useStageVisibleRefresh';
import {RussianBusinessPanel} from '../components/RussianBusinessPanel';
import '../components/partnerCabinet.css';

function usePartnerStatus(source:RussianBusinessClient){
 const [state,setState]=useState<PartnerApplicationsState|null>(null),[error,setError]=useState(false),[revision,setRevision]=useState(0);
 useEffect(()=>{const c=new AbortController();setError(false);setState(null);source.applications(c.signal).then(r=>{if(!c.signal.aborted)setState(r);}).catch(()=>{if(!c.signal.aborted)setError(true);});return()=>c.abort();},[source,revision]);
 useStageVisibleRefresh(state?.items.some(x=>x.status==='pending')===true,source.scopeKey+':partner-review:'+revision,30000,async signal=>{
  const latest=await source.applications(signal);if(!signal.aborted){setState(latest);setError(false);}
 });
 return {state,error,refresh:()=>setRevision(x=>x+1)};
}
export function StagePartnerEntry({source,disabled,onOpen}:{source:RussianBusinessClient;disabled:boolean;onOpen:()=>void}){
 const {state}=usePartnerStatus(source),pending=state?.items.some(x=>x.status==='pending');
 return <button disabled={disabled} className="stage-profile-feature stage-profile-partner" onClick={onOpen}><span className="stage-profile-feature-icon"><BriefcaseBusiness size={26} aria-hidden/></span><span><strong>{state?.cabinet?'Кабинет партнёра':pending?'Моя заявка на партнёрство':'Для бизнеса'}</strong><small>{state?.cabinet?'Карточки, реклама и аналитика':pending?'Проверить статус заявки':'Разместить площадку или услуги'}</small></span><ChevronRight size={20} aria-hidden/></button>;
}
const blank=(city:'spb'|'khb'):PartnerApplicationDraft=>({subjectType:'venue',city,name:'',address:'',description:'',contact:'',website:'',services:'',recoveryKind:null,providerType:null,publicConsent:false,npd:false,entityType:'',legalName:'',inn:'',ogrn:'',confirmed:false});
const statuses={pending:'На проверке',approved:'Одобрена',declined:'Отклонена'};
export function StagePartnerAccess({source,city,onTrainer,onBusyChange}:{source:RussianBusinessClient;city:'spb'|'khb';onTrainer:()=>void;onBusyChange?:(value:boolean)=>void}){
 const {state,error,refresh}=usePartnerStatus(source);
 const [form,setForm]=useState(false),[draft,setDraft]=useState(()=>blank(city)),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[failure,setFailure]=useState('');
 const [tariffs,setTariffs]=useState<BusinessPlan[]>([]);
 useEffect(()=>{const c=new AbortController();source.configuration(c.signal).then(r=>{if(!c.signal.aborted)setTariffs(r.plans);}).catch(()=>{});return()=>c.abort();},[source]);
 const requestId=useRef(''),life=useRef<AbortController|null>(null),locked=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 useEffect(()=>{onBusyChange?.(busy);return()=>onBusyChange?.(false);},[busy,onBusyChange]);
 const update=<K extends keyof PartnerApplicationDraft>(key:K,value:PartnerApplicationDraft[K])=>{if(busy)return;setDraft(s=>({...s,[key]:value}));requestId.current='';};
 async function submit(){
  const c=life.current;if(!c||locked.current||!draft.confirmed)return;
  locked.current=true;setBusy(true);setFailure('');setNotice('');
  if(!requestId.current)requestId.current=crypto.randomUUID();
  try{await source.submitApplication(draft,requestId.current,c.signal);if(!c.signal.aborted){setNotice('Заявка отправлена. Администратор проверит статус и право представлять бизнес.');setForm(false);setDraft(blank(city));requestId.current='';refresh();}}
  catch(e){if(!c.signal.aborted)setFailure(e instanceof Error?e.message:'Не удалось отправить заявку.');}
  finally{locked.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 useBackLayer(form,()=>{if(!locked.current&&!busy)setForm(false);},20);
 if(!state)return <section className="sb-business"><div className="sb-business-surface">{error?<><p role="alert">Не удалось проверить доступ к партнёрству.</p><button onClick={refresh}>Повторить</button></>:<p role="status">Проверяем доступ…</p>}</div></section>;
 const approved=state.items.find(x=>x.status==='approved')?.details;
 const verifiedIdentity=approved?{entityType:approved.entityType,legalName:approved.legalName,inn:approved.inn,ogrn:approved.ogrn} as PartnerIdentity:undefined;
 const startForm=()=>{if(verifiedIdentity)setDraft(old=>({...old,...verifiedIdentity}));setForm(true);};
 let legalReady=false;try{normalizePartnerIdentity(draft);legalReady=true;}catch{/* form incomplete */}
 const pricing=tariffs.find(p=>p.subjectType===draft.subjectType),rub=(n:number)=>n.toLocaleString('ru-RU')+' ₽';
 const ready=legalReady&&draft.name.trim().length>=2&&draft.address.trim().length>=3&&draft.description.trim().length>=10&&draft.contact.trim().length>=5&&draft.services.trim().length>=2&&draft.confirmed&&(draft.providerType!=='private'||draft.publicConsent);
 return <section className="sb-business sb-partner-access">
  {!state.cabinet&&!form&&<header className="sb-business-hero"><div><p className="sb-business-eyebrow">SPORTBUDDY78 / BUSINESS</p><h2>Развивайте бизнес вместе со SportBuddy78</h2><p className="sb-business-muted">Публикуйте свои услуги для спортивного сообщества. Доступ к кабинету открывается после проверки вашего статуса и бизнеса.</p></div><Store size={32} aria-hidden/></header>}
  {!state.cabinet&&!form&&<section className="sb-business-surface"><h3>Как стать партнёром</h3><div className="sb-partner-steps"><div><ClipboardCheck/><span><strong>1. Подайте заявку</strong><small>Укажите бизнес, город, адрес, услуги и контакт для проверки.</small></span></div><div><ShieldCheck/><span><strong>2. Подтвердите право представлять бизнес</strong><small>Администратор проверяет заявку и привязывает существующую карточку или создаёт черновик.</small></span></div><div><BriefcaseBusiness/><span><strong>3. Управляйте размещением</strong><small>Ваши карточки, фотографии, обращения, статистика и реклама.</small></span></div></div><button className="sb-business-primary" onClick={startForm}>Подать заявку <ArrowRight size={18}/></button><button className="sb-business-link" onClick={onTrainer}>Я персональный тренер · Спортивный ID <ArrowRight size={16}/></button></section>}
  {notice&&<p role="status" className="sb-business-success">{notice}</p>}{failure&&<p role="alert">{failure}</p>}
  {state.items.length>0&&<section className="sb-business-surface"><div className="sb-business-heading"><h3>Мои заявки на размещение</h3><button disabled={busy} className="sb-business-link" onClick={refresh}>Обновить статус</button></div>{state.items.map(x=><article className="sb-business-pilot" key={x.id}><strong>{x.details.name}</strong><span className="sb-business-status" data-published={x.status==='approved'}>{statuses[x.status]}</span><p className="sb-business-muted">{x.city==='spb'?'Санкт-Петербург':'Хабаровск'} · {x.subjectType==='venue'?'Спортивная площадка':x.subjectType==='trainer'?'Персональный тренер':'Восстановление'} · {x.details.entityType&&PARTNER_ENTITY_LABELS[x.details.entityType]}</p>{x.response&&<p>{x.response}</p>}{x.status==='approved'&&<small>Карточка: {x.subjectId}</small>}</article>)}</section>}
  {state.cabinet&&!form&&<><button className="sb-business-primary" onClick={startForm}>Добавить бизнес <ArrowRight size={18}/></button><button className="sb-business-link" onClick={onTrainer}>Анкета тренера, стоимость и услуги · Спортивный ID <ArrowRight size={16}/></button></>}
  {form&&<form className="sb-business-surface sb-business-fields" onSubmit={e=>{e.preventDefault();if(ready)void submit();}}><h3>Заявка на размещение бизнеса</h3><p className="sb-business-muted">Данные получит только администратор. Заявка не публикуется и не включает платную подписку.</p><div className="sb-business-pilot"><strong>Бесплатное размещение до 30 марта 2027 включительно</strong>{pricing?.standardMonthlyRub&&pricing.standardYearlyRub&&pricing.npdMonthlyRub&&pricing.npdYearlyRub?<><p>ИП / ООО: {rub(pricing.standardMonthlyRub)} / месяц · {rub(pricing.standardYearlyRub)} / год</p><p>Подтверждённый НПД: {rub(pricing.npdMonthlyRub)} / месяц · {rub(pricing.npdYearlyRub)} / год</p><small>За одну карточку, продвижение отдельно. Без автосписаний.</small></>:<small>Тарифы после бесплатного периода доступны в кабинете.</small>}</div><fieldset disabled={busy}>
   <p className="sb-business-eyebrow">01 / СТАТУС ПАРТНЁРА</p>
   <label>Статус бизнеса<select required disabled={!!verifiedIdentity} value={draft.entityType} onChange={e=>{const type=e.target.value as PartnerApplicationDraft['entityType'];update('entityType',type);update('npd',false);update('inn','');update('ogrn','');update('legalName','');if(draft.subjectType==='massage')update('providerType',type==='legal_entity'||draft.recoveryKind==='hyperbaric'?'salon':'private');}}><option value="">Выберите статус</option><option value="self_employed">Самозанятый (НПД)</option><option value="ip">ИП</option><option value="legal_entity">ООО / другое юридическое лицо</option></select></label>
   {draft.entityType&&<><label>{draft.entityType==='legal_entity'?'Полное юридическое наименование':'ФИО по данным ФНС'}<input required minLength={5} maxLength={220} readOnly={!!verifiedIdentity} value={draft.legalName} onChange={e=>update('legalName',e.target.value)}/></label>
   <label>ИНН ({partnerInnLength(draft.entityType)} цифр)<input required inputMode="numeric" pattern={'[0-9]{'+partnerInnLength(draft.entityType)+'}'} maxLength={partnerInnLength(draft.entityType)} readOnly={!!verifiedIdentity} value={draft.inn} onChange={e=>update('inn',e.target.value.replace(/\D/g,''))}/></label>
   {partnerRegistrationLength(draft.entityType)>0&&<label>{draft.entityType==='ip'?'ОГРНИП':'ОГРН'} ({partnerRegistrationLength(draft.entityType)} цифр)<input required inputMode="numeric" pattern={'[0-9]{'+partnerRegistrationLength(draft.entityType)+'}'} maxLength={partnerRegistrationLength(draft.entityType)} readOnly={!!verifiedIdentity} value={draft.ogrn} onChange={e=>update('ogrn',e.target.value.replace(/\D/g,''))}/></label>}
   {draft.entityType==='ip'&&<label className="check"><input type="checkbox" checked={draft.npd===true} onChange={e=>update('npd',e.target.checked)}/>Работаю на НПД — прошу проверить статус для льготного тарифа.</label>}
   <p className="sb-business-muted">{draft.entityType==='self_employed'?'ИНН и статус НПД проверит администратор. ОГРНИП не требуется.':'Администратор сверит сведения с реестром и право представлять бизнес.'} {verifiedIdentity?'Для другой организации используйте отдельный аккаунт.':''}</p></>}
   <p className="sb-business-eyebrow">02 / БИЗНЕС И УСЛУГИ</p>
   <label>Категория<select value={draft.subjectType} onChange={e=>{const type=e.target.value as PartnerApplicationDraft['subjectType'];update('subjectType',type);update('recoveryKind',type==='massage'?'massage':null);update('providerType',type==='massage'?(draft.entityType==='legal_entity'?'salon':'private'):null);update('publicConsent',false);}}><option value="venue">Площадка / спортивный клуб</option><option value="massage">SPA / бассейн / восстановление</option>{state.cabinet&&<option value="trainer">Персональный тренер (подтверждённый Спортивный ID)</option>}</select></label>
   {draft.subjectType==='massage'&&<label>Вид восстановления<select value={draft.recoveryKind??'massage'} onChange={e=>{const kind=e.target.value as PartnerApplicationDraft['recoveryKind'];update('recoveryKind',kind);if(kind==='hyperbaric')update('providerType','salon');}}><option value="massage">Массаж</option><option value="pool">Бассейн</option><option value="spa">SPA / термы</option><option value="cold">Холодовые процедуры</option><option value="hyperbaric">Барокамера (лицензия проверяется отдельно)</option></select></label>}{draft.subjectType==='massage'&&<label>Формат работы<select value={draft.providerType??'salon'} onChange={e=>{update('providerType',e.target.value as PartnerApplicationDraft['providerType']);update('publicConsent',false);}}><option value="salon">Студия / центр / салон</option>{draft.entityType!=='legal_entity'&&draft.recoveryKind!=='hyperbaric'&&<option value="private">Частный специалист</option>}</select></label>}<label>Город<select value={draft.city} onChange={e=>update('city',e.target.value as PartnerApplicationDraft['city'])}><option value="spb">Санкт-Петербург</option><option value="khb">Хабаровск</option></select></label>
   <label>Название бизнеса<input required minLength={2} maxLength={100} value={draft.name} onChange={e=>update('name',e.target.value)}/></label>
   <label>{draft.providerType==='private'||draft.subjectType==='trainer'?'Район работы или условия выезда':'Адрес'}<input required minLength={3} maxLength={300} value={draft.address} onChange={e=>update('address',e.target.value)}/></label>
   <label>{draft.subjectType==='venue'?'Виды спорта (через запятую)':'Основные услуги'}<input required maxLength={200} value={draft.services} onChange={e=>update('services',e.target.value)}/></label>
   <label>Краткое описание<textarea required minLength={10} maxLength={1500} rows={4} value={draft.description} onChange={e=>update('description',e.target.value)}/></label>
   <label>Телефон или e-mail для связи с вами<input required minLength={5} maxLength={120} value={draft.contact} onChange={e=>update('contact',e.target.value)}/></label>
   <label>Официальный сайт или страница компании (необязательно)<input placeholder="https://" type="url" maxLength={500} value={draft.website} onChange={e=>update('website',e.target.value)}/></label>
   {draft.providerType==='private'&&<label className="check"><input type="checkbox" checked={draft.publicConsent} onChange={e=>update('publicConsent',e.target.checked)}/>Согласен на публичное размещение моей профессиональной карточки: имени/названия, услуг, цен, выбранных фото и рабочих контактов. ИНН и реквизиты заявки не публикуются.</label>}<label className="check"><input type="checkbox" checked={draft.confirmed} onChange={e=>update('confirmed',e.target.checked)}/>Я представляю указанный бизнес или работаю самостоятельно и согласен передать сведения администратору для проверки.</label>
   <button className="sb-business-primary" disabled={!ready||busy} type="submit">{busy?'Отправляем…':'Отправить заявку'}</button><button type="button" disabled={busy} onClick={()=>setForm(false)}>Назад</button></fieldset></form>}
  {state.cabinet&&!form&&<RussianBusinessPanel source={source} verifiedIdentity={verifiedIdentity}/>}
 </section>;
}
