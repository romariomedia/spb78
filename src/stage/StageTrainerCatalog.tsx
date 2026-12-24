import {useEffect,useRef,useState} from 'react';
import {useBackLayer} from '../hooks/useMobileNavigation';
import {BadgeCheck,CalendarDays,MapPin} from 'lucide-react';
import {TrainerPortraitCarousel,TrainerPortraitCard} from '../components/TrainerPortraitCarousel';
import './stageCityCatalog.css';
import {CatalogDescription} from '../components/CatalogPresentation';
import {TrainerLevelBadge,TrainerLevelGuide} from '../components/TrainerLevelBadge';
import type {RussianModules} from '../services/russianModules';
import type {TrainerBooking} from '../services/russianTrainers';
import {useStageTrainerTask} from './useStageTrainerTask';
type Level='all'|'start'|'pro';
type Trainer=Awaited<ReturnType<RussianModules['trainers']['catalog']>>['trainers'][number];
function TrainerPhoto({modules,id}:{modules:RussianModules;id:string}){
 const host=useRef<HTMLSpanElement>(null),[url,setUrl]=useState('');
 useEffect(()=>{
  const ctrl=new AbortController();let owned='',started=false;
  setUrl('');
  const load=()=>{if(started||ctrl.signal.aborted)return;started=true;modules.images.read(id,ctrl.signal).then(blob=>{if(!ctrl.signal.aborted){owned=URL.createObjectURL(blob);setUrl(owned);}}).catch(()=>{});};
  const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer?.disconnect();load();}},{rootMargin:'100px'});
  if(observer&&host.current)observer.observe(host.current);else load();
  return()=>{observer?.disconnect();ctrl.abort();if(owned)URL.revokeObjectURL(owned);};
 },[modules,id]);
 return <span ref={host} className="sb-trainer-private-photo">{url&&<img src={url} alt="" decoding="async" onError={()=>setUrl('')}/>}</span>;
}
export function StageTrainerCatalog({modules,uid,onBack,onBookings}:{modules:RussianModules;uid:string;onBack:()=>void;onBookings:()=>void}){
 const {busy,error,notice,setNotice,act}=useStageTrainerTask(modules);
 const [rows,setRows]=useState<Trainer[]>([]),[level,setLevel]=useState<Level>('all'),[cursor,setCursor]=useState<string|null>(null),[loaded,setLoaded]=useState(false),[selected,setSelected]=useState<Trainer|null>(null),[sport,setSport]=useState(''),[time,setTime]=useState(''),[note,setNote]=useState(''),[result,setResult]=useState<TrainerBooking|null>(null);
 async function load(s:AbortSignal,next:Level,append=false){const r=await modules.trainers.catalog(next,append?cursor:null,s);if(!s.aborted){setRows(old=>append?[...new Map([...old,...r.trainers].map(x=>[x.id,x])).values()]:r.trainers);setCursor(r.nextCursor);setLoaded(true);}}
 useEffect(()=>{void act(s=>load(s,'all'));},[modules]);
 useEffect(()=>{if(selected)window.scrollTo({top:0,behavior:'instant'});},[selected?.id]);
 useBackLayer(!!selected,()=>{if(!busy)setSelected(null);},20);
 function open(t:Trainer){setSelected(t);setSport(t.personalTrainer.sports[0]??'');setTime('');setNote('');setResult(null);}
 return <section className="panel space-y-3 sb-city-trainer-catalog"><button disabled={busy} onClick={onBack}>Назад в город</button><button disabled={busy} onClick={onBookings}>Мои заявки к тренерам</button><header className="sb-elite-card p-4"><BadgeCheck size={26}/><h2 className="sb-elite-heading">ПЕРСОНАЛЬНЫЕ ТРЕНЕРЫ</h2><p>Проверенные специалисты SportBuddy78. Общий каталог, город указан только с согласия тренера.</p></header><TrainerLevelGuide/>{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {selected?<article className="sb-elite-card sb-city-list-body p-4 space-y-3"><button disabled={busy} onClick={()=>setSelected(null)}>К каталогу</button><div className="sb-trainer-detail-head">{selected.avatarAssetId&&<div className="sb-trainer-detail-photo"><TrainerPhoto key={selected.avatarAssetId} modules={modules} id={selected.avatarAssetId}/></div>}<h3>{selected.name??'Тренер'}</h3></div><TrainerLevelBadge level={selected.personalTrainer.trainerLevel} details/><p className="sb-catalog-meta"><MapPin size={16}/><span>{selected.locationName||'Место согласуется с тренером'}</span></p><div className="sb-catalog-chips">{selected.personalTrainer.sports.map(s=><span key={s}>{s}</span>)}</div><div className="sb-city-price"><small>Стоимость занятия</small><strong>{selected.personalTrainer.hourlyRate===null?'Цена не указана':selected.personalTrainer.hourlyRate.toLocaleString('ru-RU')+' ₽ / 60 мин'}</strong></div><CatalogDescription title="О тренере" description={selected.personalTrainer.serviceDescription}/>
 {result?<div role="status"><h3>{result.status==='accepted'?'Заявка уже принята':'Заявка отправлена'}</h3><p>{result.trainerName} · {result.sport} · {result.hourlyRate.toLocaleString('ru-RU')} ₽ / 60 мин</p><p>{result.preferredTime}</p><button onClick={onBookings}>Открыть заявки</button></div>:selected.id!==uid&&selected.personalTrainer.hourlyRate!==null&&<fieldset disabled={busy}><label>Дисциплина<select value={sport} onChange={e=>setSport(e.target.value)}>{selected.personalTrainer.sports.map(x=><option key={x}>{x}</option>)}</select></label><label>Когда удобно заниматься<input value={time} maxLength={200} onChange={e=>setTime(e.target.value)} placeholder="День, время и часовой пояс"/></label><label>Цель и пожелания<textarea value={note} maxLength={600} onChange={e=>setNote(e.target.value)}/></label><p className="muted">Это заявка, не гарантированная бронь слота и не оплата. Дату, место и условия согласуйте после принятия.</p><button className="sb-elite-action" disabled={!sport||!time.trim()} onClick={()=>void act(async s=>{const r=await modules.trainers.book({trainerId:selected.id,sport,hourlyRate:selected.personalTrainer.hourlyRate!,preferredTime:time,note},s);if(!s.aborted){setResult(r);setNotice('Показаны фактические условия заявки, сохранённые сервером.');}})}><CalendarDays size={18}/>Отправить заявку</button></fieldset>}</article>:<>
 <div className="tabs">{(['all','start','pro'] as const).map(x=><button key={x} disabled={busy} aria-pressed={x===level} onClick={()=>{setLevel(x);setRows([]);setCursor(null);setLoaded(false);void act(s=>load(s,x));}}>{x==='all'?'Все':x==='start'?'Start · I':'Pro · II'}</button>)}</div><button disabled={busy} onClick={()=>void act(s=>load(s,level))}>{loaded?'Обновить каталог':'Показать тренеров'}</button>{loaded&&!rows.length&&<p>На этой странице пока нет доступных тренеров.</p>}
 {busy&&!loaded&&<p role="status">Загружаем тренеров…</p>}{rows.length>0&&<TrainerPortraitCarousel count={rows.length} resetKey={level}>{rows.map(t=><TrainerPortraitCard key={t.id} name={t.name??'Тренер'} sports={t.personalTrainer.sports} location={t.locationName} level={t.personalTrainer.trainerLevel} promoted={t.personalTrainer.isPromoted} hourlyRate={t.personalTrainer.hourlyRate} cover={t.avatarAssetId?<TrainerPhoto key={t.avatarAssetId} modules={modules} id={t.avatarAssetId}/>:undefined} onOpen={()=>open(t)} disabled={busy}/>)}</TrainerPortraitCarousel>}{cursor&&<button disabled={busy} onClick={()=>void act(s=>load(s,level,true))}>Ещё тренеры</button>}</>}
 </section>;
}
