import {CITIES,cityId,type CityId} from '../../shared/cities.js';
import {InstallApp} from './InstallApp';
import {lazy,Suspense,useEffect,useState,type ReactNode} from 'react';
import {Activity,ArrowRight,CalendarDays,Compass,Dumbbell,Footprints,Gift,Heart,MapPin,MessageCircle,Route,ShieldCheck,Sparkles,Trophy,Users} from 'lucide-react';
import {BottomNav} from './BottomNav';
import {EntryBrand} from './EntryBrand';
import {Modal} from './Modal';
import type {TabType} from '../lib/types';
import {GuestItem,GuestSection,loadGuestCatalog} from '../services/guest';
import {isBetaActive} from '../lib/release';
const PlacesSection=lazy(()=>import('./PlacesSection').then(m=>({default:m.PlacesSection})));
const primary='sb-entry-primary';
const secondary='sb-entry-secondary';
type AuthMode='login'|'register';

function EmptyPanel({title,description,action}: {title:string;description:string;action?:ReactNode}){
 return <div className="sb-guest-empty"><Compass size={25} aria-hidden="true"/><div><h3>{title}</h3><p>{description}</p></div>{action}</div>;
}
function Catalog({section,onAction,city}:{section:GuestSection;onAction:()=>void;city:CityId}){
 const [items,setItems]=useState<GuestItem[]>([]),[busy,setBusy]=useState(true),[error,setError]=useState(''),[retry,setRetry]=useState(0),[selected,setSelected]=useState<GuestItem|null>(null),[search,setSearch]=useState('');
 useEffect(()=>{let active=true;const ctrl=new AbortController();const timeout=setTimeout(()=>ctrl.abort(),15000);setBusy(true);setError('');setItems([]);setSelected(null);setSearch('');
  loadGuestCatalog(section,ctrl.signal,city).then(rows=>{if(active)setItems(rows);}).catch(error=>{if(active)setError(error instanceof Error && error.name!=='AbortError'?error.message:'Не удалось загрузить каталог. Проверьте соединение и повторите попытку.');}).finally(()=>{clearTimeout(timeout);if(active)setBusy(false);});return()=>{active=false;clearTimeout(timeout);ctrl.abort();};
 },[section,retry,city]);
 const action=section==='massage'?'Записаться':section==='leisure'?'Собрать компанию':section==='partners'?'Воспользоваться предложением':'Присоединиться';
 const cityItems=items.filter(item=>cityId(item.city)===city);
 const filtered=cityItems.filter(item=>`${item.title} ${item.sport||''} ${item.address||''} ${item.label||''}`.toLowerCase().includes(search.trim().toLowerCase()));
 return <div className="sb-guest-catalog">
  {busy?<p role="status" className="sb-guest-loading">Загружаем предложения…</p>:error?<div role="alert" className="sb-entry-panel p-4"><p>{error}</p><button className={secondary+' mt-3'} onClick={()=>setRetry(v=>v+1)}>Повторить</button></div>:<>
  {!!cityItems.length&&<input aria-label="Поиск в каталоге" type="search" placeholder="Название, спорт или место" value={search} onChange={e=>setSearch(e.target.value)} className="sb-guest-search"/>}
  {!filtered.length?<EmptyPanel title={search?'Ничего не найдено':'Пока нет предложений'} description={search?'Попробуйте изменить запрос.':section==='massage'?'Раздел пополняется оздоровительными услугами.':section==='trainings'?'После регистрации можно создать свою тренировку и пригласить участников.':'Каталог пополняется — загляните позже.'}/>:<div className="sb-guest-catalog-grid">{filtered.map(item=><button key={item.id} onClick={()=>setSelected(item)} className="sb-guest-catalog-card">
   {item.photo&&<img src={item.photo} alt="" loading="lazy" decoding="async"/>}<div className="sb-guest-catalog-body"><span className="sb-entry-eyebrow">{item.label} {item.sport&&item.sport.toLowerCase()!==item.label?.toLowerCase()&&`· ${item.sport}`}</span><h3>{item.title}</h3>{item.date&&<p>{item.date} {item.time}</p>}{item.address&&<p><MapPin size={14}/> {item.address}</p>}{item.price&&<p className="sb-guest-price">{item.price}</p>}<span className="sb-guest-catalog-link">Подробнее <ArrowRight size={16}/></span></div>
  </button>)}</div>}</>}
  <Modal isOpen={!!selected} onClose={()=>setSelected(null)} title={selected?.title||'Подробнее'} maxWidth="lg" variant="elite">{selected&&<div className="space-y-4">{selected.photo&&<img src={selected.photo} alt={selected.title} className="w-full max-h-80 object-contain rounded-2xl"/>}<p className="text-emerald-300 text-sm">{selected.label} {selected.sport}</p><p className="text-sm">{selected.date} {selected.time}</p><p className="whitespace-pre-wrap text-sm leading-relaxed">{selected.description}</p>{selected.services&&<p className="whitespace-pre-wrap text-sm">{selected.services}</p>}{selected.address&&<p className="text-sm">{selected.address}</p>}{selected.price&&<p className="whitespace-pre-wrap text-emerald-300">{selected.price}</p>}<button className={primary+' w-full'} onClick={onAction}>{action}</button><p className="text-xs text-slate-400">Для этого войдите или создайте аккаунт. Просмотр доступен без регистрации.</p></div>}</Modal>
 </div>;
}
function GuestSectionHeading({title,subtitle,children}:{title:string;subtitle?:string;children?:ReactNode}){
 return <header className="sb-guest-section-heading"><div><p className="sb-entry-eyebrow">SPORTBUDDY78 · ОБЗОР</p><h1>{title}</h1>{subtitle&&<p>{subtitle}</p>}</div>{children&&<div className="sb-guest-heading-actions">{children}</div>}</header>;
}
function LockedSection({title,description,icon:Icon,features,action,onAction}:{title:string;description:string;icon:typeof Gift;features:{title:string;icon:typeof Gift}[];action:string;onAction:()=>void}){
 return <section className="sb-entry-panel sb-guest-locked"><div className="sb-guest-lock-icon"><Icon size={30}/></div><h2>{title}</h2><p>{description}</p><div className="sb-guest-feature-grid">{features.map(({title,icon:I})=><div key={title}><I size={21}/><span>{title}</span></div>)}</div><button className={primary+' w-full'} onClick={onAction}>{action}<ArrowRight size={17}/></button></section>;
}
export function GuestApp({onSignIn,initialTab='feed',city,onCity}:{city:CityId;onCity:(city:CityId)=>void;onSignIn:(tab:TabType,mode?:AuthMode,homeMode?:'overview'|'feed')=>void;initialTab?:TabType}){
 const [tab,setTab]=useState<TabType>(initialTab),[places,setPlaces]=useState(false),[leisure,setLeisure]=useState<'leisure'|'massage'>('leisure'),[feed,setFeed]=useState<'overview'|'events'|'partners'>('overview');
 useEffect(()=>setTab(initialTab),[initialTab]);
 const changeTab=(next:TabType)=>{setTab(next);if(next==='feed'&&tab!=='feed')setFeed('overview');window.scrollTo({top:0});};
 const homeMode=feed==='overview'?'overview':'feed';
 const signIn=()=>onSignIn(tab,'login',homeMode);
 const register=()=>onSignIn(tab,'register',homeMode);
 return <div className="sb-entry-shell sb-guest-shell sb-elite-shell min-h-[100dvh] pb-24">
  <header className="sb-entry-header sb-guest-header pt-safe"><EntryBrand/><div className="sb-guest-header-actions"><button type="button" aria-label="Войти" className={primary} onClick={signIn}>Войти <ArrowRight size={16}/></button></div></header>
  <main className="sb-guest-main">
   <label className="sb-entry-panel flex items-center justify-between gap-3 p-3 text-sm"><span className="flex items-center gap-2"><MapPin size={18}/> Город</span><select aria-label="Выбрать город" className="sb-guest-search" value={city} onChange={e=>{setPlaces(false);onCity(e.target.value as CityId);}}>{Object.values(CITIES).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   {tab==='feed'&&<>
    <div className="sb-entry-mode-switch sb-guest-switch"><button type="button" className="sb-entry-mode" aria-pressed={feed==='overview'} onClick={()=>setFeed('overview')}>Обзор</button><button type="button" className="sb-entry-mode" aria-pressed={feed!=='overview'} onClick={()=>setFeed('events')}>Лента и события</button></div>
    {feed==='overview'?<>
     <section className="sb-entry-photo sb-entry-guest-photo" aria-label="SportBuddy78 — спортивная экосистема">
      <img src="/elite/entry-guest-motion.webp" width={1200} height={675} alt="" decoding="async" fetchPriority="high"/><div className="sb-entry-photo-shade"/>
      <div className="sb-entry-photo-copy"><span className="sb-entry-eyebrow">SPORT · COMMUNITY · LIFESTYLE</span><h1>ТВОЙ СПОРТ.<br/><em>ТВОИ ЛЮДИ.</em></h1><p>Одна экосистема для активной жизни.</p></div>
     </section>
     <div className="sb-guest-intro"><p>Культ спорта и здоровых отношений. Открывай активности, находи единомышленников и двигайся к своим целям.</p><div className="sb-guest-cta-row"><button className={primary} onClick={register}>Создать аккаунт <ArrowRight size={17}/></button><button className={secondary} onClick={signIn}>Уже есть аккаунт</button></div>{isBetaActive()&&<p className="sb-entry-trial">Premium бесплатно до 31 декабря 2026 после регистрации.</p>}</div>
     <section className="sb-entry-panel sb-guest-explore"><h2>Выбери свой темп</h2><div className="sb-guest-quick-grid">{[{title:'Тренировки',icon:Dumbbell,action:()=>changeTab('trainings')},{title:'Маршруты',icon:Route,action:register},{title:'Места города',icon:MapPin,action:()=>setPlaces(true)},{title:'События',icon:CalendarDays,action:()=>setFeed('events')},{title:'Люди',icon:Users,action:()=>changeTab('discover')},{title:'Общение',icon:MessageCircle,action:()=>changeTab('chats')}].map(({title,icon:Icon,action})=><button type="button" key={title} onClick={action}><Icon size={22}/><span>{title}</span><ArrowRight size={14}/></button>)}</div></section>
     <section><div className="sb-guest-section-inline"><h2>Ближайшие активности</h2><button onClick={()=>changeTab('trainings')}>Все <ArrowRight size={15}/></button></div><Catalog city={city} section="trainings" onAction={signIn}/></section>
     <p className="sb-guest-region-note">Можно знакомиться с открытым каталогом без аккаунта. Доступные мероприятия и площадки зависят от региона; новые города будут подключаться постепенно.</p>
    </>:<>
     <GuestSectionHeading title="Лента и события" subtitle="Афиша и открытые предложения. Публикации и истории участников доступны после входа."/>
     <div className="sb-entry-mode-switch">{([['events','Афиша'],['partners','Партнёры']] as const).map(([id,label])=><button key={id} aria-pressed={feed===id} className="sb-entry-mode" onClick={()=>setFeed(id)}>{label}</button>)}</div>
     <Catalog city={city} key={feed+city} section={feed} onAction={signIn}/><button className={primary+' w-full'} onClick={register}>Присоединиться к сообществу <ArrowRight size={15}/></button>
    </>}
   </>}
   {tab==='trainings'&&<><GuestSectionHeading title="Активность" subtitle="Найди компанию для следующей тренировки. Место встречи и участники доступны после входа."><button className={secondary} onClick={()=>setPlaces(true)}>Места города</button><button className={primary} onClick={signIn}>Создать</button></GuestSectionHeading><div className="sb-guest-feature-grid sb-guest-action-grid"><button onClick={register}><Footprints size={22}/><span>SB78 RUN</span></button><button onClick={register}><Activity size={22}/><span>SB78 BIKE</span></button><button onClick={register}><Route size={22}/><span>Маршруты</span></button></div><Catalog city={city} section="trainings" onAction={signIn}/></>}
   {tab==='leisure'&&<><GuestSectionHeading title="Город" subtitle="Спортивная инфраструктура, активный отдых и восстановление."/><div className="sb-entry-mode-switch">{([['leisure','Активный отдых'],['massage','Восстановление']] as const).map(([id,label])=><button key={id} aria-pressed={leisure===id} className="sb-entry-mode" onClick={()=>setLeisure(id)}>{label}</button>)}</div><button className={secondary+' w-full'} onClick={()=>setPlaces(true)}><MapPin size={18}/> Спортивные площадки <ArrowRight size={15}/></button><Catalog city={city} key={leisure+city} section={leisure} onAction={signIn}/></>}
   {tab==='discover'&&<><GuestSectionHeading title="Люди" subtitle="Спортивные знакомства без навязчивости."/><LockedSection icon={Users} title="Найди своих" description="Выбирай общие интересы, знакомься с людьми своего темпа и собирай компанию для занятий. Анкеты участников доступны после входа." features={[{title:'Общие виды спорта',icon:Dumbbell},{title:'Люди рядом',icon:MapPin},{title:'Взаимная симпатия',icon:Heart}]} action="Найти компанию" onAction={register}/></>}
   {tab==='chats'&&<><GuestSectionHeading title="Общение" subtitle="Договоритесь о встрече и оставайтесь на связи."/><LockedSection icon={MessageCircle} title="От переписки до тренировки" description="Личные сообщения и групповые чаты. Переписка видна только участникам. Войди, чтобы продолжить." features={[{title:'Друзья и мэтчи',icon:Users},{title:'Групповые чаты',icon:MessageCircle},{title:'Совместные планы',icon:CalendarDays}]} action="Войти в аккаунт" onAction={signIn}/></>}
   {tab==='profile'&&<><GuestSectionHeading title="Профиль" subtitle="Твоя история спорта и достижения."/><LockedSection icon={Trophy} title="Начни свою спортивную историю" description="Сохраняй прогресс, интересы и активности. Создай личный профиль, чтобы находить людей и видеть результаты." features={[{title:'Медали и уровни',icon:Trophy},{title:'Твои тренировки',icon:Dumbbell},{title:'Спортивный ID',icon:ShieldCheck},{title:'Награды',icon:Sparkles}]} action="Создать профиль" onAction={register}/><button className={secondary+' w-full'} onClick={signIn}>Войти в существующий аккаунт</button></>}
   <div className="sb-entry-install"><InstallApp entryMode autoPromptEnabled={false}/></div>
  </main>
  <BottomNav activeTab={tab} onChangeTab={changeTab} elite/>
  {places&&<Suspense fallback={<div role="status" className="fixed inset-0 z-[80] bg-slate-950 grid place-items-center">Загружаем площадки…</div>}><PlacesSection city={city} isOpen guestMode onClose={()=>setPlaces(false)} onCreateTraining={signIn}/></Suspense>}
 </div>;
}
