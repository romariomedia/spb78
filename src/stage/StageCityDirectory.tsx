import './stageCityCatalog.css';
import {backLayers,useBackLayer} from '../hooks/useMobileNavigation';
import {revealStageCatalog} from './stageCatalogScroll';
import {CityArtworkCredit} from '../components/CityArtworkCredit';
import {stageImage} from './deviceTestImage';
import {newEventPoster} from '../../shared/new-event-poster.js';
import {CatalogPhotoGallery} from '../components/CatalogPhotoGallery';
import {CatalogContacts,CatalogDescription} from '../components/CatalogPresentation';
import {CityEventCardView} from '../components/CityEventCardView';
import {ParticipantAvatar,StageCityMeetings} from './StageCityMeetings';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,ArrowUpRight,CalendarDays,MapPin,Star,Clock3} from 'lucide-react';
import type {DirectoryCard,DirectoryKind} from '../../shared/city-directory-policy.js';
import type {CityId} from '../../shared/cities.js';
import type {RussianModules} from '../services/russianModules';
const displayDate=(date='')=>/^\d{4}-\d{2}-\d{2}$/.test(date)?date.split('-').reverse().join('.'):date;
const timeLabel=(item:DirectoryCard)=>item.city==='khb'?'ХБК':'МСК';
const title={destination:'Активный отдых',rink:'Катки',event:'Спортивная афиша'};
const region={spb:'Санкт-Петербург',lo:'Ленинградская область',karelia:'Карелия',khb:'Хабаровск и край'};
const eventFilters=['Все','Хоккей','Футбол','Баскетбол','Волейбол','Медиалиги'] as const;
function Cover({item,hero=false}:{item:DirectoryCard;hero?:boolean}){
 const [failed,setFailed]=useState(false);

 return <div className={"sb-directory-cover relative overflow-hidden bg-slate-800 "+(hero?"aspect-[16/11]":"aspect-[16/10]")}>{item.photo&&!failed?<img src={stageImage(item.photo)} alt={item.photo.includes('/editorial-')?'Тематическая иллюстрация SB78':item.title} loading="lazy" decoding="async" className="h-full w-full object-cover" onError={()=>setFailed(true)}/>:<div className="sb-directory-no-photo flex h-full items-center justify-center text-slate-400">Фото временно недоступно</div>}<div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-transparent to-slate-950/10"/>{item.photo.includes('/editorial-')&&<span className="sb-catalog-gallery-illustration absolute top-3 left-3 rounded-full bg-slate-950/85 px-2.5 py-1 text-[10px] font-bold text-white">Иллюстрация SB78</span>}<div className="sb-directory-cover-title absolute bottom-4 left-4 right-4"><p className="text-[10px] uppercase tracking-[.18em] text-lime-200">{item.region?region[item.region]:item.league||item.sport}</p><h3 className="text-xl mt-1 font-bold tracking-tight text-white">{item.title}</h3></div></div>;
}
function StageEventPoster({item,index}:{item:DirectoryCard;index:number}){
 const url=newEventPoster(item.photo),[error,setError]=useState(false),[attempt,setAttempt]=useState(0);
 useEffect(()=>{setError(false);setAttempt(0);},[url]);
 useEffect(()=>{if(!error||attempt>=2)return;const timer=setTimeout(()=>{setAttempt(n=>n+1);setError(false);},800*(attempt+1)+index*80);return()=>clearTimeout(timer);},[error,attempt,index]);
 return <div className="sb-city-event-poster">{url&&!error?<img key={attempt} src={stageImage(url)} alt={'Афиша: '+item.title} loading={index<2?'eager':'lazy'} decoding="async" onError={()=>setError(true)}/>:<div className="sb-city-event-fallback"><CalendarDays size={28}/><span>{item.league||item.sport||'Спортивное событие'}</span><strong>{item.title}</strong><small>{displayDate(item.dateKey)} · {item.time} {timeLabel(item)}</small></div>}</div>;
}
export function StageEventCard({item,modules,index,onOpen}:{item:DirectoryCard;modules:RussianModules;index:number;onOpen:()=>void}){
 type Meeting=Awaited<ReturnType<RussianModules['cityMeetings']['list']>>['meetings'][number];
 const [meeting,setMeeting]=useState<Meeting|null>(null),[loaded,setLoaded]=useState(false),[failed,setFailed]=useState(false);
 const host=useRef<HTMLDivElement>(null);
 useEffect(()=>{const c=new AbortController();let started=false;let observer:IntersectionObserver|undefined;
 const load=()=>{if(started||c.signal.aborted)return;started=true;observer?.disconnect();modules.cityMeetings.list('event',item.id,c.signal).then(r=>{if(!c.signal.aborted){setMeeting(r.meetings.find(m=>m.kind==='event')??null);setLoaded(true);}}).catch(()=>{if(!c.signal.aborted)setFailed(true);});};
 if(host.current&&typeof IntersectionObserver!=='undefined'){observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))load();},{rootMargin:'100px'});observer.observe(host.current);}else load();
 return()=>{observer?.disconnect();c.abort();};},[modules,item.id]);
 const people=meeting?.participants??[],count=meeting?.count??0;
 const summary=loaded?<button type="button" className="sb-city-event-participants flex items-center gap-2 text-left text-[11px] text-slate-300" onClick={onOpen} aria-label={'Участники события: '+count}><span className="sb-city-event-avatars flex -space-x-2">{people.slice(0,5).map(p=><ParticipantAvatar key={p.id} modules={modules} person={p}/>)}{count>Math.min(5,people.length)&&<span className="inline-flex h-9 w-9 items-center justify-center rounded-full border-2 border-slate-950 bg-slate-800">+{count-Math.min(5,people.length)}</span>}</span><span>{count?count+' идут':'Пока никто не записался'}</span></button>:failed?<span className="text-[11px] text-slate-400">Участники временно недоступны</span>:undefined;
 return <div ref={host}><CityEventCardView event={item} whenLabel={`${displayDate(item.dateKey)} · ${item.time} ${timeLabel(item)}`} cover={<button type="button" className="sb-city-event-cover-button" aria-label={'Подробнее: '+item.title} onClick={onOpen}><StageEventPoster key={item.id} item={item} index={index}/></button>} onOpenDetails={onOpen} isMedia={item.isMediaLeague} ticketUrl={item.isMediaLeague?'':item.ticketUrl} organizerUrl={item.isMediaLeague?item.organizerUrl:undefined} actionLabel="Подробнее / Иду" onAttend={onOpen} joined={meeting?.joined??false} participants={summary}/></div>;
}
export function StageCityDirectory({modules,city,kind,initialId,onClose,embedded=false}:{modules:RussianModules;city:CityId;kind:DirectoryKind;initialId?:string;onClose:()=>void;embedded?:boolean}){
 const host=useRef<HTMLElement>(null);
 const [items,setItems]=useState<DirectoryCard[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0),[selected,setSelected]=useState<string|undefined>(initialId),[query,setQuery]=useState(''),[regionFilter,setRegionFilter]=useState<'all'|'spb'|'lo'|'karelia'|'khb'>('all'),[eventFilter,setEventFilter]=useState<typeof eventFilters[number]>('Все'),[days,setDays]=useState<7|30>(30);
 useEffect(()=>{const c=new AbortController();setItems([]);setLoading(true);setError('');Promise.all([modules.cityDirectory.list(kind,city,c.signal),kind==='event'&&initialId?modules.cityDirectory.eventDetail(initialId,c.signal,city).catch(()=>null):Promise.resolve(null)]).then(([r,detail])=>{if(!c.signal.aborted)setItems(detail?[...r.filter(x=>x.id!==detail.id),detail]:initialId&&kind==='event'?r.filter(x=>x.id!==initialId):r);}).catch(()=>{if(!c.signal.aborted)setError('Не удалось загрузить каталог.');}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();},[modules,kind,city,revision]);
 const filtered=useMemo(()=>items.filter(x=>(kind==='event'?(x.city===city||!x.city)&&(!x.eventStatus||x.eventStatus==='published')&&(x.startsAt??0)>Date.now()&&(x.startsAt??0)<=Date.now()+days*86400000&&(eventFilter==='Все'||(eventFilter==='Медиалиги'?x.isMediaLeague:x.sport===eventFilter)):regionFilter==='all'||x.region===regionFilter)&&[x.title,x.address,x.searchText].join(' ').toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru'))),[items,query,kind,city,regionFilter,eventFilter,days]);
 const item=items.find(x=>x.id===selected&&(kind!=='event'||(x.startsAt??0)>Date.now()||x.eventStatus==='cancelled'||x.eventStatus==='completed'||x.id===initialId));
 useEffect(()=>{if(embedded)revealStageCatalog(host.current);else window.scrollTo({top:0,behavior:'instant'});},[selected,embedded]);
 const closeDetail=()=>embedded?onClose():setSelected(undefined);
 useBackLayer(!!selected,closeDetail,20);
 return <section ref={host} className="stage-directory space-y-4 pb-6"><button type="button" onClick={selected?()=>{backLayers.closeTop();}:onClose}><ArrowLeft size={16}/> {embedded?'К афише на главной':selected?'К каталогу':'Назад в город'}</button>{!item&&<><h2 className="sb-elite-heading">{title[kind]}</h2><p className="notice">{kind==='event'?'Афиша на ближайшие 30 дней. Билеты только у организатора. Отметка «Иду» не заменяет билет.':'Выберите, как провести время: на льду, на склоне или за городом.'}</p></>}{loading?<p role="status">Загружаем каталог…</p>:error?<div role="alert">{error} <button onClick={()=>setRevision(x=>x+1)}>Повторить</button></div>:item?<article className="sb-directory-detail overflow-hidden rounded-3xl border border-slate-700 bg-slate-900">{kind==='event'?<Cover key={item.id} item={{...item,photo:newEventPoster(item.photo)}} hero/>:<CatalogPhotoGallery key={item.id} title={item.title} photos={item.photos??(item.photo?[item.photo]:[])} localOnly fallback={<Cover item={item} hero/>}/>}<div className="sb-directory-detail-content space-y-4 p-4">
 {kind!=='event'?<>
 <div className="sb-catalog-identity">
  <div className="sb-catalog-name-row"><h3 className="sb-directory-name sb-elite-heading">{item.title}</h3>{typeof item.rating==='number'&&<div className="sb-catalog-rating"><strong><Star size={16} fill="currentColor"/>{item.rating.toFixed(1)}</strong>{item.reviews?<small>{item.reviews} оценок</small>:null}{item.ratingSource&&<a href={item.ratingSource} target="_blank" rel="noopener noreferrer">Источник</a>}</div>}</div>
  {item.address&&<p className="sb-catalog-meta"><MapPin size={18}/><span>{item.address}</span></p>}
  <div className="sb-catalog-chips"><span>{item.format}</span>{item.pace&&<span>Темп: {item.pace.toLowerCase()}</span>}</div>
  <CatalogContacts phone={item.phone} mapUrl={item.address?'https://yandex.ru/maps/?text='+encodeURIComponent(item.title+' '+item.address):undefined} website={item.website||item.source}/>
 </div>
 <div className="sb-catalog-facts">
  <div><h4 className="sb-catalog-fact-label">Стоимость посещения</h4><strong>{item.priceText||'Цена по запросу'}</strong>{item.priceSource&&<a className="sb-directory-source" href={item.priceSource} target="_blank" rel="noopener noreferrer">Источник цены <ArrowUpRight size={13}/></a>}{item.priceCheckedAt&&<small>Сверено {item.priceCheckedAt.split('-').reverse().join('.')}</small>}</div>
  {item.hours&&<div><h4 className="sb-catalog-fact-label"><Clock3 size={15}/> Часы работы</h4><strong>{item.hours}</strong></div>}
 </div>
 <CatalogDescription title={kind==='rink'?'На льду':'Что вас ждёт'} description={item.description}/>
 {(item.plan||item.access||item.checkedAt||item.photoCredit||item.seasonStatus)&&<section className="sb-catalog-before">
  <h4>Перед посещением</h4>
  {item.plan&&<p>{item.plan}</p>}{item.access&&<p>{item.access}</p>}
  {kind==='rink'&&item.seasonStatus&&item.seasonStatus!=='unknown'&&<p>Сезон: {item.seasonStatus==='open'?'открыт по данным каталога':item.seasonStatus==='closed'?'закрыт':'ожидается открытие'}. Уточните расписание.</p>}
  {item.checkedAt&&<small>Данные сверены {item.checkedAt.split('-').reverse().join('.')}</small>}
  {item.photoCredit&&<small>{item.photoCredit}</small>}
  {item.source&&item.source!==item.website&&<a className="sb-directory-source" href={item.source} target="_blank" rel="noopener noreferrer">Официальный источник <ArrowUpRight size={14}/></a>}
 </section>}
 </>:<>
 {item.eventStatus==='cancelled'&&<p role="status">Событие отменено. Чат участников доступен в архивном режиме.</p>}
 {item.eventStatus==='completed'&&<p role="status">Событие завершено. Афиша удалена из активного хранения, чат доступен участникам.</p>}
 <CatalogDescription title="О событии" description={item.description}/>
 {item.address&&<p className="sb-catalog-meta"><MapPin size={16}/><span>{item.address}</span></p>}
 {item.startsAt&&<p className="sb-catalog-meta"><CalendarDays size={16}/><span>{displayDate(item.dateKey)} · {item.time} {timeLabel(item)}</span></p>}
 <CatalogContacts phone={item.phone} mapUrl={item.address?'https://yandex.ru/maps/?text='+encodeURIComponent(item.address):undefined} website={item.source}/>
 {item.ticketUrl&&<a className="sb-catalog-contact" href={item.ticketUrl} target="_blank" rel="noopener noreferrer">Билеты <ArrowUpRight size={16}/></a>}
 {item.organizerUrl&&<a className="sb-catalog-contact" href={item.organizerUrl} target="_blank" rel="noopener noreferrer">Организатор <ArrowUpRight size={16}/></a>}
 </>}
 {(city==='spb'||kind==='event')&&<StageCityMeetings key={item.kind+':'+item.id} modules={modules} item={item}/>}</div></article>:<>{kind==='event'?<div className="flex items-center gap-2 overflow-x-auto no-scrollbar text-[11px] font-bold">{([7,30] as const).map(d=><button key={d} aria-pressed={days===d} onClick={()=>setDays(d)} className={`shrink-0 rounded-lg border px-2.5 py-1.5 ${days===d?'border-sky-400 bg-sky-400/15 text-sky-300':'border-slate-700 text-slate-400'}`}>{d} дней</button>)}{eventFilters.map(f=><button key={f} aria-pressed={eventFilter===f} onClick={()=>setEventFilter(f)} className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 ${eventFilter===f?'bg-sky-400 text-slate-950':'border border-slate-700 text-slate-300'}`}>{f}</button>)}</div>:<div className="sb-catalog-filter-chips flex flex-wrap gap-2">{(city==='khb'?(['all','khb'] as const):(['all','spb','lo','karelia'] as const)).map(r=><button key={r} aria-pressed={regionFilter===r} onClick={()=>setRegionFilter(r)} className={`min-h-11 rounded-xl px-3 text-xs border ${regionFilter===r?'border-lime-300/50 bg-lime-300/10 text-lime-200':'border-slate-700 text-slate-400'}`}>{r==='all'?'Все регионы':region[r]}</button>)}</div>}<input placeholder="Поиск по каталогу" aria-label="Поиск по каталогу" type="search" maxLength={100} value={query} onChange={e=>setQuery(e.target.value)}/>{selected&&!item&&<p role="status">Карточка недоступна.</p>}{filtered.length===0&&<div className="stage-empty" role="status">{items.length===0?<><p>{kind==='event'?'На ближайшие 30 дней пока нет опубликованных событий.':'В этом разделе пока нет опубликованных мест.'}</p><button onClick={()=>setRevision(x=>x+1)}>Обновить каталог</button></>:<><p>По выбранным условиям ничего не найдено.</p><button onClick={()=>{setQuery('');setRegionFilter('all');setDays(30);setEventFilter('Все');}}>Сбросить фильтры</button></>}</div>}<div className="sb-directory-grid grid gap-4 sm:grid-cols-2">{filtered.map((x,index)=>kind==='event'?<StageEventCard key={x.id} item={x} modules={modules} index={index} onOpen={()=>setSelected(x.id)}/>:<article key={x.id} className="sb-directory-list-card group overflow-hidden rounded-3xl border border-slate-700/70 bg-slate-900"><button className="block w-full text-left" onClick={()=>setSelected(x.id)}><Cover item={x}/></button><CityArtworkCredit path={x.photo} className="px-3 py-1"/><div className="sb-directory-list-content sb-city-list-body p-4 space-y-3">{x.startsAt&&<p className="text-sky-300">{x.dateKey} · {x.time} МСК</p>}<p className="sb-catalog-list-description text-sm text-slate-400">{x.description}</p><div className="sb-catalog-chips flex flex-wrap gap-2 text-xs text-lime-200"><span>{x.format}</span>{typeof x.rating==='number'&&<span className="text-amber-300">★ {x.rating.toFixed(1)}</span>}</div>{x.address&&<p className="sb-catalog-meta"><MapPin size={16}/><span>{x.address}</span></p>}<div className="sb-city-price"><small>Стоимость посещения</small><strong>{x.priceText||'Цена по запросу'}</strong></div><CatalogContacts phone={x.phone} mapUrl={x.address?'https://yandex.ru/maps/?text='+encodeURIComponent(x.title+' '+x.address):undefined} website={x.website||x.source}/><button className="sb-city-main-action sb-catalog-list-action min-h-11 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 w-full" onClick={()=>setSelected(x.id)}>О месте</button></div></article>)}</div></>}</section>;
}
