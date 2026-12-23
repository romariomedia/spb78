import {PartnerGuideModal,PartnerHelpButton,type PartnerGuideStep} from './PartnerGuideModal';
import type {PartnerIdentity} from '../services/partnerOnboarding';
import {partnerInnLength,partnerRegistrationLength} from '../../shared/partner-entity.js';
import {CheckoutAction} from './CheckoutAction';
import {BoxAnalyticsPanel} from './BoxAnalyticsPanel';
import './partnerCabinet.css';
import {LayoutDashboard,Store,ChartNoAxesCombined,FileText,Megaphone,RefreshCw,ArrowRight} from 'lucide-react';
import {PartnerAdPanel} from './PartnerAdPanel';
import {PartnerAnalyticsPanel} from './PartnerAnalyticsPanel';
import {PartnerCardsPanel} from './PartnerCardsPanel';
import {useEffect,useRef,useState} from 'react';
import {openLegalEditor,receiveLegalSnapshot,legalEditorDirty,type LegalEditor} from '../services/partnerLegalEditor';
import {RussianClientError} from '../services/russianSessionTransport';
import {type RussianBusinessClient,type LegalDraft,type CrmCursor,type ContractCursor,type Contract} from '../services/russianBusiness';
type Source=RussianBusinessClient;
const money=(n:number)=>n.toLocaleString('ru-RU')+' ₽';
const date=(s:string|null)=>s?new Date(s).toLocaleDateString('ru-RU'):'—';
const fields=[['legalName','ФИО / наименование',220],['inn','ИНН',12],['ogrn','ОГРН / ОГРНИП',15],['email','E-mail для договора',180],['phone','Телефон',40],['address','Адрес',300],['representative','Подписант',180],['basis','Основание полномочий',180]] as const;
const fieldClass='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
export function RussianBusinessPanel({source,verifiedIdentity}:{source:Source;verifiedIdentity?:PartnerIdentity}){return <BusinessView key={source.scopeKey} source={source} verifiedIdentity={verifiedIdentity}/>;}
function BusinessView({source,verifiedIdentity}:{source:Source;verifiedIdentity?:PartnerIdentity}){
 const guideKey='sb78:partner-guide-v1:'+source.scopeKey.split(':')[1];
 const [welcomeGuide,setWelcomeGuide]=useState(()=>{try{return localStorage.getItem(guideKey)!=='seen';}catch{return true;}});
 function closeGuide(){setWelcomeGuide(false);try{localStorage.setItem(guideKey,'seen');}catch{/* optional */}}
 const [tab,setTab]=useState<'overview'|'cards'|'analytics'|'documents'|'ads'>('overview'),[cardsVisited,setCardsVisited]=useState(false),[adsVisited,setAdsVisited]=useState(false);
 const show=(next:typeof tab)=>{if(next==='cards')setCardsVisited(true);if(next==='ads')setAdsVisited(true);setTab(next);};
 const [cfg,setCfg]=useState<Awaited<ReturnType<Source['configuration']>>|null>(null);
 const [crm,setCrm]=useState<Awaited<ReturnType<Source['dashboard']>>|null>(null);
 const [contracts,setContracts]=useState<Awaited<ReturnType<Source['contracts']>>|null>(null);
 const [editor,setEditor]=useState<LegalEditor|null>(null),[profileLoading,setProfileLoading]=useState(false),[cardBusy,setCardBusy]=useState(false),[adBusy,setAdBusy]=useState(false);
 const profile=editor?.base,draft=editor?.draft,dirty=!!editor&&legalEditorDirty(editor);
 const setDraft=(draft:LegalDraft)=>setEditor(old=>old?{...old,draft}:old);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const [revision,setRevision]=useState(0),[saving,setSaving]=useState(false),[loading,setLoading]=useState(false);
 const [crmCursor,setCrmCursor]=useState<CrmCursor|null>(null),[contractCursor,setContractCursor]=useState<ContractCursor|null>(null);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const controller=new AbortController();life.current=controller;return()=>{controller.abort();life.current=null;};},[source]);
 useEffect(()=>{
  if(tab!=='ads')return;
  const c=new AbortController();
  source.configuration(c.signal).then(r=>{if(!c.signal.aborted)setCfg(r);}).catch(()=>{if(!c.signal.aborted)setError('Не удалось загрузить тарифы.');});
  return()=>c.abort();
 },[source,revision,tab]);
 useEffect(()=>{
  if(tab!=='documents')return;
  const c=new AbortController();
  setProfileLoading(true);
  source.profile(c.signal).then(r=>{if(!c.signal.aborted)setEditor(old=>receiveLegalSnapshot(old,r));}).catch(()=>{if(!c.signal.aborted)setError('Не удалось загрузить реквизиты.');}).finally(()=>{if(!c.signal.aborted)setProfileLoading(false);});
  return()=>c.abort();
 },[source,revision,tab]);
 useEffect(()=>{
  if(tab!=='overview'&&tab!=='analytics')return;
  const c=new AbortController();setLoading(true);setCrm(null);
  source.dashboard(tab==='overview'?null:crmCursor,c.signal).then(r=>{if(!c.signal.aborted)setCrm(r);}).catch(()=>{if(!c.signal.aborted)setError('Не удалось загрузить статистику.');}).finally(()=>{if(!c.signal.aborted)setLoading(false);});
  return()=>c.abort();
 },[source,revision,crmCursor,tab]);
 useEffect(()=>{
  if(tab!=='documents')return;
  const c=new AbortController();setContracts(null);
  source.contracts(contractCursor,c.signal).then(r=>{if(!c.signal.aborted)setContracts(r);}).catch(()=>{if(!c.signal.aborted)setError('Не удалось загрузить договоры.');});
  return()=>c.abort();
 },[source,revision,contractCursor,tab]);
 useEffect(()=>{if(!dirty&&!saving)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty,saving]);
 const refresh=()=>{setError('');setNotice('');setCrmCursor(null);setContractCursor(null);setRevision(x=>x+1);};
 async function save(){
  const c=life.current;if(!c||!editor||!dirty||editor.blocked||profileLoading||lock.current)return;
  lock.current=true;setSaving(true);setError('');setNotice('');
  try{const p=await source.saveProfile(editor.draft,editor.base.revision,c.signal);if(!c.signal.aborted){setEditor(openLegalEditor(p));setNotice('Реквизиты сохранены.');}}
  catch(e){if(!c.signal.aborted){if(e instanceof RussianClientError&&e.status===409){setEditor(old=>old?{...old,blocked:true}:old);setRevision(n=>n+1);setError('Реквизиты изменились. Ваш черновик сохранён, но отправка заблокирована до сверки с актуальной версией.');}else setError('Не удалось подтвердить сохранение. Обновите реквизиты перед повторной попыткой.');}}
  finally{lock.current=false;if(!c.signal.aborted)setSaving(false);}
 }
 async function download(contract:Contract){
  const c=life.current;if(!c)return;
  try{const f=await source.download(contract,c.signal);if(c.signal.aborted)return;
   const url=URL.createObjectURL(f.blob),a=document.createElement('a');a.href=url;a.download=f.filename;document.body.appendChild(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }catch{if(!c.signal.aborted)setError('Не удалось скачать договор.');}
 }
 const totals=crm?.entries.reduce((a,x)=>({views:a.views+x.metrics.total30.views,clicks:a.clicks+x.metrics.total30.clicks,leads:a.leads+x.metrics.total30.leads}),{views:0,clicks:0,leads:0});
 const guideStep:PartnerGuideStep=tab==='cards'?'partnerCards':tab==='analytics'?'partnerAnalytics':tab==='ads'?'partnerAds':tab==='documents'?'partnerDocuments':'partnerOverview';
 return <section className="sb-business space-y-4">{welcomeGuide&&<PartnerGuideModal onClose={closeGuide}/>}
  <header className="sb-business-hero"><div><p className="sb-business-eyebrow">SPORTBUDDY78 / BUSINESS</p><h2>Кабинет партнёра</h2><p className="sb-business-muted">Ваши размещения. Ваши результаты.</p></div><button className="sb-business-icon" aria-label="Обновить кабинет" disabled={saving||cardBusy||adBusy||tab==='cards'} onClick={refresh}><RefreshCw size={18}/></button></header>
  <nav className="sb-business-nav" aria-label="Разделы кабинета">{([{id:'overview',label:'Обзор',Icon:LayoutDashboard},{id:'cards',label:'Карточки',Icon:Store},{id:'analytics',label:'Аналитика',Icon:ChartNoAxesCombined},{id:'ads',label:'Реклама',Icon:Megaphone},{id:'documents',label:'Документы',Icon:FileText}] as const).map(({id,label,Icon})=><button key={id} disabled={saving||cardBusy||adBusy} aria-current={tab===id?'page':undefined} onClick={()=>{setError('');setNotice('');show(id);}}><Icon size={19}/><span>{label}</span></button>)}</nav>
  <PartnerHelpButton step={guideStep} label="Подсказки по разделу"/>
  {error&&<p role="alert" className="text-sm text-rose-300">{error}</p>}{notice&&<p role="status" className="text-sm text-lime-300">{notice}</p>}
  {tab==='overview'&&<div className="sb-business-stack"><div className="sb-business-surface sb-business-intro"><div><p className="sb-business-eyebrow">МОИ РАЗМЕЩЕНИЯ</p><h3>Управляйте своим бизнесом</h3><p className="sb-business-muted">Обновляйте карточки и фотографии, проверяйте оформление перед публикацией.</p></div><button className="sb-business-primary" onClick={()=>show('cards')}>Мои карточки <ArrowRight size={17}/></button></div><div className="sb-business-surface"><div className="sb-business-heading"><h3>Результаты за 30 дней</h3><button className="sb-business-link" onClick={()=>show('analytics')}>Подробнее</button></div>{loading?<p role="status" className="sb-business-muted">Загружаем показатели…</p>:totals?<><div className="sb-business-kpis">{([['Просмотры',totals.views],['Переходы',totals.clicks],['Лиды',totals.leads]] as const).map(([label,n])=><div key={label}><small>{label}</small><strong>{n.toLocaleString('ru-RU')}</strong></div>)}</div><p className="sb-business-muted">{crm?.nextCursor?'Показатели первых 20 размещений.':'Показатели ваших размещений.'} Взаимодействия, не подтверждённые продажи.</p></>:<p className="sb-business-muted">Показатели пока недоступны.</p>}</div><div className="sb-business-surface"><h3>Реклама и продвижение</h3><p className="sb-business-muted">Рекламные интеграции согласовываются отдельно. Самостоятельная публикация рекламы недоступна.</p><button className="sb-business-link" onClick={()=>show('ads')}>Условия размещения <ArrowRight size={15}/></button></div></div>}
  {cardsVisited&&<div hidden={tab!=='cards'} className="sb-business-surface"><PartnerCardsPanel source={source} active={tab==='cards'} onBusyChange={setCardBusy}/></div>}
  {adsVisited&&<div hidden={tab!=='ads'} className="sb-business-surface"><PartnerAdPanel source={source} active={tab==='ads'} onBusyChange={setAdBusy}/></div>}
  {tab==='ads'&&<div className="sb-business-surface"><h3>Тарифы базового размещения</h3><p className="sb-business-muted">Тарифы не являются ценами рекламных интеграций. {cfg?.checkoutAvailable?'Оплата через защищённую страницу; статус размещения обновляется после подтверждения.':'Оплата пока не подключена.'}</p>
  {cfg&&<div className="space-y-2"><h4 className="font-bold">Тарифы размещения</h4><p className="text-sm">Ваш тариф: {cfg.tariffCategory==='npd'?'Льготный · НПД':'Бизнес · ИП / ООО'} · за одну карточку</p><p className="text-xs sb-business-muted">До 30 марта 2027 включительно — бесплатно. Продвижение отдельно, без автоматического списания.</p>{cfg.plans.map(p=><div key={p.subjectType} className="rounded-xl border border-slate-700 p-3"><strong>{p.label}</strong><p className="text-sm">{money(p.monthlyRub)} / месяц · {money(p.yearlyRub)} / год</p><p className="text-xs text-slate-400">Продвижение на 7 дней: {money(p.promotionRub)}</p></div>)}</div>}
  {cfg?.checkoutAvailable&&<div className="space-y-3"><h4 className="font-bold">Оплата моих размещений</h4>
   {!cfg.subscriptions.some(row=>row.checkoutAvailable)&&<p className="sb-business-muted">Нет размещений, доступных для оплаты. Обратитесь к администратору.</p>}
   {cfg.subscriptions.filter(row=>row.checkoutAvailable&&!row.adminPaused).map(row=>{
    const price=cfg.plans.find(p=>p.subjectType===row.subjectType);if(!price)return null;
    return <article className="rounded-xl border border-slate-700 p-3 space-y-3 min-w-0" key={row.subjectType+':'+row.subjectId}><strong className="break-words">{row.label}</strong>
     {([{plan:'monthly',amount:price.monthlyRub,label:'30 дней'},{plan:'yearly',amount:price.yearlyRub,label:'365 дней'},{plan:'promotion',amount:price.promotionRub,label:'Продвижение · 7 дней'}] as const).filter(p=>p.plan!=='promotion'||row.allowed).map(t=>
      <CheckoutAction key={t.plan+':'+price.revision} amountRub={t.amount} label={t.label+' · '+money(t.amount)} prepare={(id,signal)=>source.prepareCheckout(row.subjectType,row.subjectId,t.plan,t.amount,price.revision,id,signal)} onReturn={refresh}/>)}
    </article>;
   })}
  </div>}
  </div>}
  {tab==='analytics'&&<div className="sb-business-surface"><PartnerAnalyticsPanel entries={crm?.entries??null} loading={loading} generatedAt={crm?.generatedAt??null} hasMore={!!crm?.nextCursor} hasPrevious={!!crmCursor} onFirst={()=>setCrmCursor(null)} onNext={()=>{if(crm?.nextCursor)setCrmCursor(crm.nextCursor);}}/></div>}
  {tab==='analytics'&&<div className="sb-business-surface"><BoxAnalyticsPanel mode="partner" source={source} revision={revision}/></div>}
  {tab==='documents'&&<div className="sb-business-surface">{profile&&draft&&<div className="space-y-3"><h4 className="font-bold">Реквизиты для договоров</h4><p className="text-xs text-slate-400">{profile.profile.ready?'Реквизиты заполнены':'Требуется заполнить реквизиты'} · редакция оферты {profile.offerVersion}</p>
   {profileLoading&&<p role="status">Проверяем актуальную версию…</p>}{dirty&&<p className="text-xs text-amber-300">Есть несохранённые реквизиты · версия {profile.revision}</p>}{editor?.blocked&&<div className="sb-business-pilot"><strong>Реквизиты изменились на сервере</strong><p className="sb-business-muted">Черновик версии {profile.revision}. Актуальная версия {editor.latest.revision}. Скопируйте нужные правки перед загрузкой.</p><button className="sb-profile-outline" disabled={profileLoading||saving||editor.latest.revision===profile.revision} onClick={()=>{if(window.confirm('Загрузить актуальные реквизиты вместо черновика?')){setEditor(openLegalEditor(editor.latest));setError('');}}}>Загрузить актуальную версию</button></div>}<fieldset disabled={saving||profileLoading} className="grid gap-2 sm:grid-cols-2"><label className="text-xs">Статус заказчика<select className={fieldClass} value={draft.entityType} disabled={!!verifiedIdentity} onChange={e=>setDraft({...draft,entityType:e.target.value as LegalDraft['entityType'],inn:'',ogrn:'',representative:'',basis:''})}><option value="">Выберите</option><option value="ip">ИП</option><option value="self_employed">Самозанятый / НПД</option><option value="legal_entity">ООО / другое юридическое лицо</option></select></label>
   {verifiedIdentity&&<p className="sb-business-muted">Статус и регистрационные реквизиты подтверждены в заявке. Для изменений обратитесь к администратору.</p>}
   {fields.filter(([key])=>!(key==='ogrn'&&draft.entityType==='self_employed')&&!(['representative','basis'].includes(key)&&draft.entityType!=='legal_entity')).map(([key,label,max])=><label key={key} className="text-xs">{key==='legalName'?(draft.entityType==='legal_entity'?'Полное юридическое наименование':'ФИО по данным ФНС'):key==='ogrn'?(draft.entityType==='ip'?'ОГРНИП':'ОГРН'):key==='address'?(draft.entityType==='legal_entity'?'Юридический адрес':'Адрес (необязательно)'):label}<input className={fieldClass} readOnly={!!verifiedIdentity&&['legalName','inn','ogrn'].includes(key)} inputMode={['inn','ogrn'].includes(key)?'numeric':undefined} maxLength={key==='inn'&&draft.entityType?partnerInnLength(draft.entityType):key==='ogrn'&&draft.entityType?partnerRegistrationLength(draft.entityType):max} value={draft[key]} onChange={e=>setDraft({...draft,[key]:['inn','ogrn'].includes(key)?e.target.value.replace(/\D/g,''):e.target.value})}/></label>)}</fieldset>
   {!!profile.profile.errors.length&&<p className="text-xs text-amber-300">{profile.profile.errors.join(' · ')}</p>}<button disabled={saving||profileLoading||!dirty||!!editor?.blocked} className="sb-elite-action" onClick={()=>void save()}>{saving?'Сохраняем…':'Сохранить реквизиты'}</button>
  </div>}
  <h4 className="font-bold">Договоры</h4>{contracts?.contracts.length===0&&<p className="text-sm text-slate-400">Нет договоров на этой странице.</p>}{contracts?.contracts.map(c=><article key={c.id} className="rounded-xl border border-slate-700 p-3 space-y-1"><strong>{c.contractNumber}</strong>{c.test&&<p className="text-xs text-amber-300">Тестовый документ — не подтверждает реальную оплату</p>}<p className="text-sm">{c.subjectLabel} · {money(c.amountRub)}</p><p className="text-xs">{date(c.serviceStart)} — {date(c.serviceUntil)}</p><button className="sb-profile-outline" onClick={()=>void download(c)}>Скачать RTF</button></article>)}
  <div className="flex gap-2">{contractCursor&&<button className="sb-profile-outline" onClick={()=>setContractCursor(null)}>В начало</button>}{contracts?.nextCursor&&<button className="sb-profile-outline" onClick={()=>setContractCursor(contracts.nextCursor)}>Следующая страница</button>}</div>
 </div>}
 </section>;
}
