import './partnerCabinet.css';
import {LayoutDashboard,Store,ChartNoAxesCombined,FileText,Megaphone,RefreshCw,ArrowRight} from 'lucide-react';
import {PartnerCardsPanel} from './PartnerCardsPanel';
import {useEffect,useRef,useState} from 'react';
import {legalDraft,type RussianBusinessClient,type LegalDraft,type CrmCursor,type ContractCursor,type Contract} from '../services/russianBusiness';
type Source=RussianBusinessClient;
const money=(n:number)=>n.toLocaleString('ru-RU')+' ₽';
const date=(s:string|null)=>s?new Date(s).toLocaleDateString('ru-RU'):'—';
const fields=[['legalName','ФИО / наименование',220],['inn','ИНН',12],['ogrn','ОГРН / ОГРНИП',15],['email','E-mail для договора',180],['phone','Телефон',40],['address','Адрес',300],['representative','Подписант',180],['basis','Основание полномочий',180]] as const;
const fieldClass='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
export function RussianBusinessPanel({source}:{source:Source}){return <BusinessView key={source.scopeKey} source={source}/>;}
function BusinessView({source}:{source:Source}){
 const [tab,setTab]=useState<'overview'|'cards'|'analytics'|'documents'|'ads'>('overview'),[cardsVisited,setCardsVisited]=useState(false);
 const show=(next:typeof tab)=>{if(next==='cards')setCardsVisited(true);setTab(next);};
 const [cfg,setCfg]=useState<Awaited<ReturnType<Source['configuration']>>|null>(null);
 const [crm,setCrm]=useState<Awaited<ReturnType<Source['dashboard']>>|null>(null);
 const [contracts,setContracts]=useState<Awaited<ReturnType<Source['contracts']>>|null>(null);
 const [profile,setProfile]=useState<Awaited<ReturnType<Source['profile']>>|null>(null);
 const [draft,setDraft]=useState<LegalDraft|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [revision,setRevision]=useState(0),[saving,setSaving]=useState(false),[loading,setLoading]=useState(false);
 const [crmCursor,setCrmCursor]=useState<CrmCursor|null>(null),[contractCursor,setContractCursor]=useState<ContractCursor|null>(null);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const controller=new AbortController();life.current=controller;return()=>{controller.abort();life.current=null;};},[source]);
 useEffect(()=>{
  if(tab!=='overview'&&tab!=='ads')return;
  const c=new AbortController();
  source.configuration(c.signal).then(r=>{if(!c.signal.aborted)setCfg(r);}).catch(()=>{if(!c.signal.aborted)setError('Не удалось загрузить тарифы.');});
  return()=>c.abort();
 },[source,revision,tab]);
 useEffect(()=>{
  if(tab!=='documents')return;
  const c=new AbortController();
  source.profile(c.signal).then(r=>{if(!c.signal.aborted){setProfile(r);setDraft(old=>old??legalDraft(r.profile));}}).catch(()=>{if(!c.signal.aborted)setError('Не удалось загрузить реквизиты.');});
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
 const refresh=()=>{setError('');setNotice('');setCrmCursor(null);setContractCursor(null);setRevision(x=>x+1);};
 async function save(){
  const c=life.current;if(!c||!draft||!profile||lock.current)return;
  lock.current=true;setSaving(true);setError('');setNotice('');
  try{const p=await source.saveProfile(draft,profile.revision,c.signal);if(!c.signal.aborted){setProfile(p);setDraft(legalDraft(p.profile));setNotice('Реквизиты сохранены.');}}
  catch{if(!c.signal.aborted)setError('Не удалось сохранить реквизиты. При изменении на другом устройстве обновите кабинет.');}
  finally{lock.current=false;if(!c.signal.aborted)setSaving(false);}
 }
 async function download(contract:Contract){
  const c=life.current;if(!c)return;
  try{const f=await source.download(contract,c.signal);if(c.signal.aborted)return;
   const url=URL.createObjectURL(f.blob),a=document.createElement('a');a.href=url;a.download=f.filename;document.body.appendChild(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }catch{if(!c.signal.aborted)setError('Не удалось скачать договор.');}
 }
 const totals=crm?.entries.reduce((a,x)=>({views:a.views+x.metrics.total30.views,clicks:a.clicks+x.metrics.total30.clicks,leads:a.leads+x.metrics.total30.leads}),{views:0,clicks:0,leads:0});
 return <section className="sb-business space-y-4">
  <header className="sb-business-hero"><div><p className="sb-business-eyebrow">SPORTBUDDY78 / BUSINESS</p><h2>Кабинет партнёра</h2><p className="sb-business-muted">Ваши размещения. Ваши результаты.</p></div><button className="sb-business-icon" aria-label="Обновить кабинет" disabled={saving||tab==='cards'} onClick={refresh}><RefreshCw size={18}/></button></header>
  <nav className="sb-business-nav" aria-label="Разделы кабинета">{([{id:'overview',label:'Обзор',Icon:LayoutDashboard},{id:'cards',label:'Карточки',Icon:Store},{id:'analytics',label:'Аналитика',Icon:ChartNoAxesCombined},{id:'ads',label:'Реклама',Icon:Megaphone},{id:'documents',label:'Документы',Icon:FileText}] as const).map(({id,label,Icon})=><button key={id} disabled={saving} aria-current={tab===id?'page':undefined} onClick={()=>{setError('');setNotice('');show(id);}}><Icon size={19}/><span>{label}</span></button>)}</nav>
  {error&&<p role="alert" className="text-sm text-rose-300">{error}</p>}{notice&&<p role="status" className="text-sm text-lime-300">{notice}</p>}
  {tab==='overview'&&<div className="sb-business-stack"><div className="sb-business-surface sb-business-intro"><div><p className="sb-business-eyebrow">МОИ РАЗМЕЩЕНИЯ</p><h3>Управляйте своим бизнесом</h3><p className="sb-business-muted">Обновляйте карточки и фотографии, проверяйте оформление перед публикацией.</p></div><button className="sb-business-primary" onClick={()=>show('cards')}>Мои карточки <ArrowRight size={17}/></button></div><div className="sb-business-surface"><div className="sb-business-heading"><h3>Результаты за 30 дней</h3><button className="sb-business-link" onClick={()=>show('analytics')}>Подробнее</button></div>{loading?<p role="status" className="sb-business-muted">Загружаем показатели…</p>:totals?<><div className="sb-business-kpis">{([['Просмотры',totals.views],['Переходы',totals.clicks],['Лиды',totals.leads]] as const).map(([label,n])=><div key={label}><small>{label}</small><strong>{n.toLocaleString('ru-RU')}</strong></div>)}</div><p className="sb-business-muted">{crm?.nextCursor?'Показатели первых 20 размещений.':'Показатели ваших размещений.'} Взаимодействия, не подтверждённые продажи.</p></>:<p className="sb-business-muted">Показатели пока недоступны.</p>}</div><div className="sb-business-surface"><h3>Реклама и продвижение</h3><p className="sb-business-muted">Рекламные интеграции согласовываются отдельно. Самостоятельная публикация рекламы недоступна.</p><button className="sb-business-link" onClick={()=>show('ads')}>Условия размещения <ArrowRight size={15}/></button></div></div>}
  {cardsVisited&&<div hidden={tab!=='cards'} className="sb-business-surface"><PartnerCardsPanel source={source}/></div>}
  {tab==='ads'&&<div className="sb-business-surface"><h3>Реклама и тарифы</h3><p className="sb-business-muted">Оплата и рекламные заявки пока не подключены. Размещение рекламы только после согласования с администратором.</p>
  {cfg&&<div className="space-y-2"><h4 className="font-bold">Тарифы</h4>{cfg.plans.map(p=><div key={p.subjectType} className="rounded-xl border border-slate-700 p-3"><strong>{p.label}</strong><p className="text-sm">{money(p.monthlyRub)} / месяц · {money(p.yearlyRub)} / год</p><p className="text-xs text-slate-400">Продвижение на 7 дней: {money(p.promotionRub)}</p></div>)}</div>}
  </div>}
  {tab==='analytics'&&<div className="sb-business-surface"><h4 className="font-bold">Мои размещения</h4>
  {loading&&<p role="status">Загружаем статистику…</p>}
  {crm?.entries.length===0&&<p className="text-sm text-slate-400">На этой странице нет размещений.</p>}
  {crm?.entries.map(item=><article key={item.subjectType+':'+item.subjectId} className="rounded-2xl border border-slate-700 p-3 space-y-3">
   <h5 className="font-bold">{item.label}</h5><p className="text-xs text-slate-300">{item.adminPaused?'Размещение приостановлено':item.allowed?'Коммерческий доступ разрешён':'Размещение недоступно'}{item.isPromoted?' · В приоритете':''}</p>
   <div className="grid grid-cols-2 gap-2 text-sm"><span>Просмотры: <b>{item.metrics.total30.views}</b><small className="block text-slate-400">7 дней: {item.metrics.total7.views}</small></span><span>Переходы: <b>{item.metrics.total30.clicks}</b><small className="block text-slate-400">CTR: {item.metrics.clickRate30}%</small></span><span>Лиды: <b>{item.metrics.total30.leads}</b><small className="block text-slate-400">7 дней: {item.metrics.total7.leads}</small></span><span>Лид / просмотр: <b>{item.metrics.conversion30}%</b></span></div>
   <p className="text-xs text-slate-400">Просмотры за 30 дней · Москва</p><svg viewBox="0 0 300 64" className="w-full h-16 sb-business-chart" role="img" aria-label="График просмотров за 30 дней">{item.series.map((r,i)=>{const h=r.views/Math.max(1,...item.series.map(x=>x.views))*60;return <rect key={r.day} x={i*10} y={64-h} width={8} height={h} rx={1} fill="currentColor"><title>{r.day+': '+r.views}</title></rect>;})}</svg>
   <p className="text-xs text-slate-400">События с устранением повторов; лиды не означают продажи.</p>
   <p className="text-sm">Срок размещения: {date(item.activeUntil)}{item.expiresSoon?' · истекает скоро':''}</p>{item.foundingCoachUntil&&<p className="text-xs">Founding Coach до {date(item.foundingCoachUntil)}</p>}{item.promotedUntil&&<p className="text-xs">Продвижение до {date(item.promotedUntil)}</p>}
   <p className="text-sm">Выручка за 30 дней: <b>{money(item.finance.revenue30Rub)}</b></p>{(item.finance.testVolume30Rub>0||item.finance.testManualReview30>0)&&<p className="text-xs text-slate-400">Тестовый оборот: {money(item.finance.testVolume30Rub)} · на проверке: {item.finance.testManualReview30}</p>}
  </article>)}
  <div className="flex gap-2">{crmCursor&&<button className="sb-profile-outline" onClick={()=>setCrmCursor(null)}>В начало</button>}{crm?.nextCursor&&<button className="sb-profile-outline" onClick={()=>setCrmCursor(crm.nextCursor)}>Следующая страница</button>}</div>
  </div>}
  {tab==='documents'&&<div className="sb-business-surface">{profile&&draft&&<div className="space-y-3"><h4 className="font-bold">Реквизиты для договоров</h4><p className="text-xs text-slate-400">{profile.profile.ready?'Реквизиты заполнены':'Требуется заполнить реквизиты'} · редакция оферты {profile.offerVersion}</p>
   <fieldset disabled={saving} className="grid gap-2 sm:grid-cols-2"><label className="text-xs">Статус заказчика<select className={fieldClass} value={draft.entityType} onChange={e=>setDraft({...draft,entityType:e.target.value as LegalDraft['entityType']})}><option value="">Выберите</option><option value="ip">ИП</option><option value="self_employed">Самозанятый / НПД</option><option value="legal_entity">Юридическое лицо</option></select></label>
   {fields.map(([key,label,max])=><label key={key} className="text-xs">{label}<input className={fieldClass} maxLength={max} value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})}/></label>)}</fieldset>
   {!!profile.profile.errors.length&&<p className="text-xs text-amber-300">{profile.profile.errors.join(' · ')}</p>}<button disabled={saving} className="sb-elite-action" onClick={()=>void save()}>{saving?'Сохраняем…':'Сохранить реквизиты'}</button>
  </div>}
  <h4 className="font-bold">Договоры</h4>{contracts?.contracts.length===0&&<p className="text-sm text-slate-400">Нет договоров на этой странице.</p>}{contracts?.contracts.map(c=><article key={c.id} className="rounded-xl border border-slate-700 p-3 space-y-1"><strong>{c.contractNumber}</strong>{c.test&&<p className="text-xs text-amber-300">Тестовый документ — не подтверждает реальную оплату</p>}<p className="text-sm">{c.subjectLabel} · {money(c.amountRub)}</p><p className="text-xs">{date(c.serviceStart)} — {date(c.serviceUntil)}</p><button className="sb-profile-outline" onClick={()=>void download(c)}>Скачать RTF</button></article>)}
  <div className="flex gap-2">{contractCursor&&<button className="sb-profile-outline" onClick={()=>setContractCursor(null)}>В начало</button>}{contracts?.nextCursor&&<button className="sb-profile-outline" onClick={()=>setContractCursor(contracts.nextCursor)}>Следующая страница</button>}</div>
 </div>}
 </section>;
}
