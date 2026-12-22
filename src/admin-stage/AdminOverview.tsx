import {useEffect,useState} from 'react';
import {Activity,ArrowRight,CalendarDays,ChartNoAxesCombined,ClipboardList,Dumbbell,MapPin,MessageSquare,RefreshCw,ShieldCheck,Sparkles,Users,Wallet} from 'lucide-react';
import type {RussianAdminClient} from '../services/russianAdmin';

export type AdminSection='home'|'economy'|'finance'|'presentation'|'rewards'|'referrals'|'verification'|'moderation'|'reports'|'places'|'events'|'partners'|'analytics'|'storage'|'diagnostics';
export type AdminDestination={section:AdminSection;reportStatus?:'new'|'reviewing'};
type Analytics=Awaited<ReturnType<RussianAdminClient['analytics']>>;
type Queue={count:number;more:boolean};
type Result<T>={state:'loading'|'unavailable'}|{state:'ready';data:T};
const loading={state:'loading'} as const;
const unavailable={state:'unavailable'} as const;
const count=new Intl.NumberFormat('ru-RU');
const moscowTime=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const metrics=[
 {title:'Аккаунты',hint:'Без демо и исключённых из аналитики',key:'accounts',icon:Users},
 {title:'Регистрации',hint:'За последние 7 дней',key:'registrations7d',icon:Activity},
 {title:'Тренировки',hint:'Создано за последние 7 дней',key:'trainings7d',icon:Dumbbell},
 {title:'Публикации',hint:'Создано за последние 7 дней',key:'posts7d',icon:MessageSquare},
 {title:'Premium',hint:'Действующий срок, включая подарочный',key:'premiumEntitlements',icon:Sparkles},
] as const;
const shortcuts=[
 {title:'Редактировать афишу',hint:'События, карточки и афиши',section:'events',icon:CalendarDays},
 {title:'Редактировать места',hint:'Площадки, катки и места отдыха',section:'places',icon:MapPin},
 {title:'Управлять Premium',hint:'Тарифы и ручные начисления',section:'economy',icon:Wallet},
 {title:'Изменить оформление',hint:'Баннеры и тексты приложения',section:'presentation',icon:Sparkles},
 {title:'Модерировать контент',hint:'Аккаунты и публикации',section:'moderation',icon:ShieldCheck},
 {title:'Открыть награды',hint:'Настройки BOX и промокоды',section:'rewards',icon:ClipboardList},
] as const;

export function AdminOverview({source,onExpired,onNavigate}:{source:RussianAdminClient;onExpired:()=>void;onNavigate:(destination:AdminDestination)=>void}){
 const [analytics,setAnalytics]=useState<Result<Analytics>>(loading);
 const [fresh,setFresh]=useState<Result<Queue>>(loading);
 const [reviewing,setReviewing]=useState<Result<Queue>>(loading);
 const [verification,setVerification]=useState<Result<Queue>>(loading);
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  const controller=new AbortController(),{signal}=controller;
  function load<T>(request:Promise<T>,update:(value:Result<T>)=>void){
   update(loading);
   void request.then(data=>{if(!signal.aborted)update({state:'ready',data});}).catch(()=>{
    if(signal.aborted)return;
    if(!source.getSession()){controller.abort();onExpired();}
    else update(unavailable);
   });
  }
  load(source.analytics(signal),setAnalytics);
  // Read only the first page: the overview shows an explicit lower bound if more rows exist.
  load(source.reports({status:'new',cursor:null},signal).then(page=>({count:page.items.length,more:page.nextCursor!==null})),setFresh);
  load(source.reports({status:'reviewing',cursor:null},signal).then(page=>({count:page.items.length,more:page.nextCursor!==null})),setReviewing);
  load(source.verificationQueue({status:'pending',claimType:'all'},signal).then(page=>({count:page.requests.length,more:page.nextCursor!==null})),setVerification);
  return ()=>controller.abort();
 },[source,revision,onExpired]);
 const queues=[
  {title:'Новые жалобы',hint:'Ещё не взяты в работу',value:fresh,destination:{section:'reports',reportStatus:'new'}},
  {title:'Жалобы в работе',hint:'Нужно завершить рассмотрение',value:reviewing,destination:{section:'reports',reportStatus:'reviewing'}},
  {title:'Верификация',hint:'Заявки на подтверждение Спортивного ID',value:verification,destination:{section:'verification'}},
 ] as const;
 const busy=[analytics,fresh,reviewing,verification].some(x=>x.state==='loading');
 const failures=[analytics,fresh,reviewing,verification].some(x=>x.state==='unavailable');
 return <section className="sb-overview" aria-labelledby="admin-overview-title">
  <header className="sb-overview-hero">
   <div><p className="sb-overview-kicker">SPORTBUDDY78 / УПРАВЛЕНИЕ</p><h2 id="admin-overview-title">Главная</h2><p>Показатели платформы, задачи и быстрый доступ к редактированию.</p></div>
   <div className="sb-overview-update"><button type="button" className="sb-overview-button" disabled={busy} onClick={()=>setRevision(v=>v+1)}><RefreshCw size={17} aria-hidden="true"/>Обновить сводку</button>
    <p>{analytics.state==='ready'?<time dateTime={analytics.data.generatedAt}>Аналитика: {moscowTime.format(new Date(analytics.data.generatedAt))} МСК</time>:null}</p>
   </div>
  </header>
  {busy&&<p role="status" className="sb-overview-feedback">Загружаем сводку…</p>}
  {failures&&<p role="status" className="sb-overview-feedback">Часть данных недоступна. Остальные разделы работают отдельно.</p>}
  <div className="sb-overview-block">
   <div className="sb-overview-heading"><h3>Платформа в цифрах</h3><button type="button" className="sb-overview-link" onClick={()=>onNavigate({section:'analytics'})}><ChartNoAxesCombined size={17} aria-hidden="true"/>Подробная аналитика</button></div>
   <div className="sb-overview-metrics">
    {metrics.map(({title,hint,key,icon:Icon})=><article key={key} className="sb-overview-metric"><Icon size={20} aria-hidden="true"/><h4>{title}</h4>
     <p className="sb-overview-value">{analytics.state==='ready'?count.format(analytics.data.metrics[key]):analytics.state==='unavailable'?'Нет данных':'…'}</p><p>{hint}</p></article>)}
   </div>
  </div>
  <div className="sb-overview-body">
   <div className="sb-overview-block"><h3>Требуют внимания</h3><ul className="sb-overview-list">
    {queues.map(({title,hint,value,destination})=><li key={title}><button type="button" onClick={()=>onNavigate(destination)}>
     <span><strong>{title}</strong><small>{hint}</small></span>
     <span className="sb-overview-queue" data-active={value.state==='ready'&&value.data.count>0}>
      {value.state==='ready'?count.format(value.data.count)+(value.data.more?'+':''):value.state==='unavailable'?'Нет данных':'…'}
     </span><ArrowRight size={17} aria-hidden="true"/>
    </button></li>)}
   </ul></div>
   <div className="sb-overview-block"><h3>Быстрые действия</h3><ul className="sb-overview-shortcuts">
    {shortcuts.map(({title,hint,section,icon:Icon})=><li key={section}><button type="button" onClick={()=>onNavigate({section})}>
     <Icon size={18} aria-hidden="true"/><span><strong>{title}</strong><small>{hint}</small></span><ArrowRight className="sb-overview-shortcut-arrow" size={16} aria-hidden="true"/>
    </button></li>)}
   </ul></div>
  </div>
 </section>;
}
