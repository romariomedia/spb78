import {useBackLayer} from '../hooks/useMobileNavigation';
import {createPortal} from 'react-dom';
import {Modal} from '../components/Modal';
import {PlacesSectionView} from '../components/PlacesSectionView';
import {DistrictSelect} from '../components/DistrictSelect';
import {useSportsCatalog} from './StagePresentation';
import {StageGuide} from './StageGuide';
import type {StageRunView} from './StageRun';
import {StageTrainingCard,TrainingSportHeader,TrainingFacts,TrainingCapacity} from './StageTrainingCard';
import {androidTrainingLocationAvailable,nativeTrainingLocation} from '../services/nativeTrainingLocation';
import {RussianClientError} from '../services/russianSessionTransport';
import {useStageVisibleRefresh} from './useStageVisibleRefresh';
import {StageCityReport} from './StageCityReport';
import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import {CalendarDays,MapPin,Users,ChevronRight,CalendarPlus,MessageCircle,RefreshCw,Dumbbell,CalendarClock,ClipboardCheck,ArrowLeft,Check,History,Footprints,Bike,List,Map as MapIcon} from 'lucide-react';
import {EliteActivityScope,EliteActivityEmpty} from '../components/EliteActivityFilters';
import type {ActivityScope,ActivitySource} from '../lib/eliteActivity';
import type {RussianAccount} from '../services/russianAuth';
import type {RussianModules} from '../services/russianModules';
import type {GroupCursor,TrainingDraft} from '../services/russianTrainings';
import type {SportVenue} from '../lib/venues';
import {trainingStart,cityFromRecord,cityFromPoint,CITIES} from '../../shared/cities.js';
import {getDistrict} from '../../shared/districts.js';
const StageTrainingMap=lazy(()=>import('./StageTrainingMap'));
type T=Awaited<ReturnType<RussianModules['trainings']['list']>>[number];
type M=Awaited<ReturnType<RussianModules['trainings']['messages']>>['messages'][number];
const errorText=(e:unknown)=>e instanceof RussianClientError&&['TRAINING_ATTESTATION_REQUIRED','TRAINING_ATTESTATION_INVALID','TRAINING_ATTESTATION_UNAVAILABLE'].includes(e.code)?'Не удалось подтвердить подлинность приложения. Повторите попытку в официальном приложении или обратитесь в поддержку. Аккаунт не заблокирован.':e instanceof RussianClientError&&['TRAINING_CHALLENGE_REQUIRED','TRAINING_CHALLENGE_INVALID'].includes(e.code)?'Время подтверждения истекло или запрос уже использован. Нажмите «Я на месте» повторно.':e instanceof RussianClientError&&e.code==='TRAINING_LOCATION_MOCKED'?'Android сообщил о тестовом местоположении. Отключите подмену геолокации и повторите отметку. Аккаунт не заблокирован.':e instanceof RussianClientError&&e.code==='TRAINING_LOCATION_EVIDENCE_INVALID'?'Не удалось подтвердить свежую точную геолокацию. Повторите отметку.':e instanceof RussianClientError&&e.code==='TRAINING_CHECKIN_WINDOW'?'Подтвердите присутствие на площадке в течение часа до начала или первых 90 минут тренировки.':e instanceof RussianClientError&&e.code==='TRAINING_TOO_SHORT'?'Для зачёта требуется не менее 15 минут после начала и подтверждения присутствия. Если тренировка закончилась раньше, она не засчитывается.':e instanceof RussianClientError&&e.code==='TRAINING_LOCATION_CONFLICT'?'Недавнее подтверждение в другом месте не согласуется с текущим. Повторите позднее или обратитесь в поддержку.':e instanceof RussianClientError&&e.code==='TRAINING_NOT_STARTED'?'Тренировку можно завершить только после её начала.':e instanceof RussianClientError&&e.code==='TRAINING_CHECKIN_LOCKED'?'Нельзя изменить время или место после подтверждения присутствия участником.':e instanceof RussianClientError&&e.code==='TRAINING_FULL'?'Свободных мест больше нет. Обновите список.':e instanceof RussianClientError&&e.code==='TRAINING_CREATE_LIMIT'?'Лимит защиты от спама: до 20 новых тренировок за 24 часа. Попробуйте позже.':e instanceof Error?e.message:'Не удалось выполнить запрос.';
const merge=(a:T[],b:T[])=>[...new Map([...a,...b].map(x=>[x.id,x])).values()];
function position(signal:AbortSignal):Promise<GeolocationPosition>{
 return new Promise((resolve,reject)=>{
  if(signal.aborted||!navigator.geolocation){reject(Error('Геолокация недоступна.'));return;}
  const abort=()=>reject(new DOMException('Запрос отменён','AbortError'));
  signal.addEventListener('abort',abort,{once:true});
  navigator.geolocation.getCurrentPosition(p=>{signal.removeEventListener('abort',abort);if(!signal.aborted)resolve(p);},()=>{signal.removeEventListener('abort',abort);reject(Error('Не удалось определить местоположение.'));},{enableHighAccuracy:true,maximumAge:0,timeout:15000});
 });
}
const initial:TrainingDraft={title:'',sport:'',description:'',participantsMax:10,lat:NaN,lng:NaN,dateKey:'',time:'',address:'',participantGender:'any',level:'amateur'};
const trainingSteps=[
 {name:'Тренировка',title:'Соберите свою команду',hint:'Выберите вид спорта и придумайте название, по которому участники сразу поймут, что их ждёт.',Icon:Dumbbell},
 {name:'Место',title:'Где встречаемся?',hint:'Выберите площадку из каталога или укажите своё место. Точка встречи поможет участникам найти вас.',Icon:MapPin},
 {name:'Время',title:'Назначьте время',hint:'Укажите дату и местное время города, в котором пройдёт тренировка.',Icon:CalendarClock},
 {name:'Команда',title:'Кого ждём на тренировке?',hint:'Определите количество мест, уровень подготовки и расскажите участникам, как будет проходить тренировка.',Icon:Users},
 {name:'Проверка',title:'Всё готово к старту?',hint:'Проверьте детали перед сохранением. По ним участники будут выбирать тренировку.',Icon:ClipboardCheck}
] as const;
export function StageActivity({account,modules,initialVenue,onVenueConsumed,initialCreate=false,initialTool,onToolConsumed,initialTrainingId,onGuardChange,dock,onOpenRun}:{account:RussianAccount;modules:RussianModules;initialVenue?:SportVenue|null;onVenueConsumed?:()=>void;initialCreate?:boolean;initialTool?:'run'|'history';onToolConsumed?:()=>void;initialTrainingId?:string;onGuardChange?:(state:{dirty:boolean;busy:boolean})=>void;dock:HTMLDivElement|null;onOpenRun:(view:StageRunView)=>boolean}){
 const catalogSports=useSportsCatalog();
 const [rows,setRows]=useState<T[]>([]),[scope,setScope]=useState<ActivityScope>('all'),[source,setSource]=useState<ActivitySource>('all'),[mine,setMine]=useState(false),[selected,setSelected]=useState(initialTrainingId??''),[form,setForm]=useState<'create'|'edit'|null>(initialVenue||initialCreate?'create':null),[draft,setDraft]=useState<TrainingDraft>(()=>initialVenue?{...initial,sport:initialVenue.sports[0]??'',address:initialVenue.address,lat:initialVenue.coordinates?.lat??NaN,lng:initialVenue.coordinates?.lng??NaN,venueId:initialVenue.id,venueName:initialVenue.name,venueRentalConfirmed:false}:initial),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[chat,setChat]=useState(false),[archived,setArchived]=useState(false),[messages,setMessages]=useState<M[]>([]),[cursor,setCursor]=useState<GroupCursor|null>(null),[text,setText]=useState('');
 const city=cityFromRecord({locationName:account.city});
 const [trainingSport,setTrainingSport]=useState(''),[trainingView,setTrainingView]=useState<'list'|'map'>('list');
 const [placePicker,setPlacePicker]=useState(false),[runChooser,setRunChooser]=useState(initialTool==='run'),[historyChooser,setHistoryChooser]=useState(initialTool==='history');
 useEffect(()=>{if(initialTool)onToolConsumed?.();},[initialTool]);
 const [step,setStep]=useState(0),[stepError,setStepError]=useState('');
 const wizardHeading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{if(!form)return;const h=wizardHeading.current;h?.closest('.sb-stage-modal-body')?.scrollTo({top:0,behavior:'auto'});h?.focus({preventScroll:true});},[step,form]);
 useEffect(()=>{if(error&&form)wizardHeading.current?.closest('.sb-stage-modal-body')?.scrollTo({top:0,behavior:'auto'});},[error,form]);
 const [venueSports,setVenueSports]=useState<string[]>(initialVenue?.sports??[]);
 function chooseVenue(v:SportVenue){
  if(v.status==='restricted')return;
  setVenueSports(v.sports);
  setDraft(d=>({...d,venueId:v.id,venueName:v.name,address:v.address,districtId:'',sport:v.sports.includes(d.sport)?d.sport:v.sports[0]??'',lat:v.coordinates?.lat??NaN,lng:v.coordinates?.lng??NaN,venueRentalConfirmed:false}));
  setPlacePicker(false);setStepError('');
 }
 function clearVenue(){
  setVenueSports([]);
  setDraft(d=>({...d,venueId:'',venueName:'',venueRentalConfirmed:false,address:'',lat:NaN,lng:NaN,districtId:''}));
 }
 const [refreshFailed,setRefreshFailed]=useState(false);
 const generation=useRef(0),background=useRef<AbortController|null>(null);
 const life=useRef<AbortController|null>(null),lock=useRef(false),createKey=useRef<string|null>(null),messageKey=useRef<{id:string;key:string;text:string}|null>(null);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[modules]);
 const dirty=!!form||!!text.trim()||!!createKey.current||!!messageKey.current;
 useEffect(()=>{onGuardChange?.({dirty,busy});return()=>onGuardChange?.({dirty:false,busy:false});},[dirty,busy,onGuardChange]);
 useEffect(()=>{if(!dirty&&!busy)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty,busy]);
 async function act(fn:(s:AbortSignal)=>Promise<void>){const c=life.current;if(!c||lock.current)return;generation.current++;background.current?.abort();lock.current=true;setBusy(true);setError('');setNotice('');try{await fn(c.signal);}catch(e){if(!c.signal.aborted)setError(errorText(e));}finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}}
 async function load(s:AbortSignal){
  const me=await modules.social.profile(s);
  const [active,history,detail]=await Promise.all([modules.trainings.list(me.cityId,false,s),modules.trainings.list(me.cityId,true,s),initialTrainingId?modules.trainings.detail(me.cityId,initialTrainingId,s):Promise.resolve(null)]);
  if(!s.aborted){const all=merge(merge(active,history).filter(t=>t.id!==initialTrainingId),detail?[detail]:[]);setRows(all);setLoaded(true);if(initialTrainingId&&!all.some(t=>t.id===initialTrainingId))setError('Тренировка больше недоступна.');}
 }
 useEffect(()=>{const c=new AbortController();lock.current=true;setBusy(true);void load(c.signal).catch(e=>{if(!c.signal.aborted)setError(errorText(e));}).finally(()=>{if(!c.signal.aborted){lock.current=false;setBusy(false);}});return()=>{c.abort();lock.current=false;};},[modules]);
 useEffect(()=>{if(initialVenue)onVenueConsumed?.();},[initialVenue,onVenueConsumed]);
 useStageVisibleRefresh(loaded&&!form&&!chat,modules.scopeKey+':trainings',30000,async outer=>{
  if(lock.current||createKey.current||messageKey.current)return;
  const epoch=generation.current,c=new AbortController();background.current=c;
  const abort=()=>c.abort();if(outer.aborted)abort();else outer.addEventListener('abort',abort,{once:true});
  try{const me=await modules.social.profile(c.signal);const [active,history,detail]=await Promise.all([modules.trainings.list(me.cityId,false,c.signal),modules.trainings.list(me.cityId,true,c.signal),selected?modules.trainings.detail(me.cityId,selected,c.signal):Promise.resolve(null)]);
   if(!c.signal.aborted&&epoch===generation.current&&!lock.current){setRows(merge(merge(active,history).filter(t=>t.id!==selected),detail?[detail]:[]));setRefreshFailed(false);}
  }catch{if(!c.signal.aborted&&epoch===generation.current)setRefreshFailed(true);}
  finally{outer.removeEventListener('abort',abort);if(background.current===c)background.current=null;}
 });
 const current=rows.find(t=>t.id===selected),joined=current?.participantIds.includes(account.uid)===true,owner=current?.createdBy===account.uid&&!current.isOfficial;
 const replace=(t:T)=>setRows(old=>merge(old,[t]));
 function open(t:T){if(lock.current||messageKey.current){setError('Подтвердите отправку сообщения перед сменой тренировки.');return;}generation.current++;background.current?.abort();setSelected(t.id);setForm(null);setChat(false);setMessages([]);setCursor(null);setText('');}
 function begin(t?:T){if(lock.current||createKey.current||messageKey.current)return;generation.current++;background.current?.abort();setDraft(t?{title:t.title,sport:t.sport,description:t.description,participantsMax:t.participantsMax,lat:t.lat,lng:t.lng,dateKey:t.dateKey,time:t.time,address:t.address,districtId:t.districtId,participantGender:t.participantGender as TrainingDraft['participantGender'],level:t.level as TrainingDraft['level'],venueId:t.venueId,venueName:t.venueName,venueRentalConfirmed:t.venueRentalConfirmed}:{...initial});setVenueSports([]);setStep(0);setStepError('');setError('');setForm(t?'edit':'create');}
 function change<K extends keyof TrainingDraft>(k:K,v:TrainingDraft[K]){setStepError('');setDraft(d=>({...d,[k]:v,...(d.venueId&&['dateKey','time','sport','lat','lng'].includes(k)?{venueRentalConfirmed:false}:{}),...(k==='address'&&v!==d.address?{lat:NaN,lng:NaN}:{})}));}
 function closeWizard(){if(!busy&&!createKey.current&&!placePicker&&window.confirm('Закрыть форму без сохранения изменений?'))setForm(null);}
 function backWizard(){if(step>0&&!busy&&!createKey.current&&!placePicker)goStep(step-1);else closeWizard();}
 useBackLayer(!!form&&step>0,backWizard,110);
 function goStep(value:number){setStepError('');setError('');setStep(value);}
 function validateStep(i:number){
  if(i===0){if(!draft.sport.trim())return 'Выберите вид спорта.';if(draft.title.trim().length<2)return 'Укажите название (от 2 символов).';}
  if(i===1){if(!Number.isFinite(draft.lat)||!Number.isFinite(draft.lng)||Math.abs(draft.lat)>90||Math.abs(draft.lng)>180)return 'Укажите точку встречи: выберите площадку, GPS или координаты.';if((cityFromPoint(draft.lat,draft.lng)||'spb')!==city)return 'Точка встречи должна соответствовать выбранному городу.';}
  if(i===2&&!Number.isFinite(trainingStart(draft)))return 'Укажите корректные дату и время.';
  if(i===3&&(!Number.isInteger(draft.participantsMax)||draft.participantsMax<2||draft.participantsMax>100))return 'Укажите от 2 до 100 мест.';
  if(i===4&&draft.venueId&&!draft.venueRentalConfirmed)return 'Подтвердите согласование условий посещения площадки.';
  return '';
 }
 function nextStep(){const issue=validateStep(step);if(issue){setStepError(issue);return;}goStep(step+1);}
 function publish(){for(let i=0;i<5;i++){const issue=validateStep(i);if(issue){setStep(i);setStepError(issue);return;}}save();}
 const StepIcon=trainingSteps[step]!.Icon;
 function save(){const value={...draft};void act(async s=>{if(form==='edit'&&current){const t=await modules.trainings.update(current.id,value,s);if(!s.aborted)replace(t);}else{createKey.current??=crypto.randomUUID();const t=await modules.trainings.create(value,createKey.current,s);if(!s.aborted){createKey.current=null;replace(t);setSelected(t.id);}}if(!s.aborted){setForm(null);setNotice('Тренировка сохранена сервером.');}});}
 async function loadChat(id:string,s:AbortSignal,before:GroupCursor|null=null){
  const r=await modules.trainings.messages(id,before,s);
  if(!before&&r.readThroughId&&!s.aborted&&document.visibilityState==='visible'){try{await modules.trainings.read(id,r.readThroughId,s);}catch{if(!s.aborted)setError('Не удалось обновить отметку прочтения.');}}
  if(!s.aborted){setMessages(old=>before?[...new Map([...r.messages,...old].map(m=>[m.id,m])).values()]:r.messages);setCursor(r.nextCursor);setArchived(r.archived);setChat(true);}
 }
 function send(){if(!current||!text.trim()||archived)return;const value=messageKey.current??{id:current.id,key:crypto.randomUUID(),text:text.trim()};if(value.id!==current.id||value.text!==text.trim())return;messageKey.current=value;void act(async s=>{const m=await modules.trainings.sendMessage(value.id,value.key,value.text,s);if(!s.aborted){messageKey.current=null;setText('');setMessages(old=>[...new Map([...old,m].map(x=>[x.id,x])).values()]);}});}
 function backTraining(toList=false){if(lock.current||messageKey.current){setError('Сначала подтвердите отправку сообщения.');return;}if(text.trim()&&!window.confirm('Выйти из чата без сохранения сообщения?'))return;setText('');setChat(false);setMessages([]);setCursor(null);if(!chat||toList)setSelected('');}
 useBackLayer(!!selected||mine,()=>{if(selected)backTraining();else if(!busy)resetTrainingFilters();},20);
 const sportOptions=[...new Set([...catalogSports.filter(s=>s!=='Активный отдых'),...rows.map(t=>t.sport).filter(Boolean),...(trainingSport?[trainingSport]:[])])];
 function resetTrainingFilters(){setMine(false);setScope('all');setSource('all');setTrainingSport('');}
 const filtered=rows.filter(t=>(!trainingSport||t.sport===trainingSport)&&(!mine||t.participantIds.includes(account.uid))&&(source==='all'||(source==='official')===t.isOfficial)&&(scope==='all'||(scope==='history'?t.status!=='active':t.status==='active'))).sort((a,b)=>a.status==='active'&&b.status!=='active'?-1:b.status==='active'&&a.status!=='active'?1:trainingStart(a)-trainingStart(b));
 return <section className="panel stage-activity-panel"><header className="sb-activity-header stage-activity-heading"><div><div className="sb-activity-kicker">SPORTBUDDY<span>78</span> / PERFORMANCE</div><h1 className="sb-elite-heading">АКТИВНОСТЬ</h1></div><button type="button" className="stage-activity-refresh" aria-label="Обновить" disabled={busy||!!form||!!createKey.current||!!messageKey.current} onClick={()=>void act(load)}><RefreshCw size={20}/></button></header>
 {!form&&!current&&<StageGuide id="activity"/>}
 {!form&&error&&<p role="alert">{error}</p>}{refreshFailed&&<p role="status" className="muted">Автоматическое обновление временно недоступно. Показаны последние подтверждённые данные.</p>}{notice&&<p role="status">{notice}</p>}
 {dock&&createPortal(<div className="stage-activity-dock" role="group" aria-label="Быстрые действия активности">
 <button type="button" className="stage-dock-side" disabled={busy||!!form||!!createKey.current||!!messageKey.current} onClick={()=>setHistoryChooser(true)}><History size={22} aria-hidden/><span>Моя история</span></button>
 <button type="button" className="stage-dock-run" aria-label="RUN — начать пробежку или велопрогулку" disabled={busy||!!form||!!createKey.current||!!messageKey.current} onClick={()=>setRunChooser(true)}><span className="stage-dock-run-circle"><Footprints size={22} aria-hidden/><strong>RUN</strong></span><small>Бег / Вело</small></button>
 <button type="button" className="stage-activity-create stage-dock-side" disabled={busy||!!form||!!createKey.current||!!messageKey.current} onClick={()=>begin()}><CalendarPlus size={22} aria-hidden/><span>Создать тренировку</span></button>
 </div>,dock)}
 {runChooser&&<Modal portal variant="elite" isOpen title="SB78 RUN / BIKE" onClose={()=>setRunChooser(false)}><div className="stage-activity-choice"><button type="button" className="sb-elite-action" onClick={()=>{if(onOpenRun('start'))setRunChooser(false);}}><Footprints size={25}/><span><strong>Начать пробежку</strong><small>Перейти к GPS и выбору трассы</small></span><ChevronRight size={18}/></button><button type="button" onClick={()=>{if(onOpenRun('bike'))setRunChooser(false);}}><Bike size={25}/><span><strong>Велопрогулка</strong><small>Дистанция, время и скорость</small></span><ChevronRight size={18}/></button></div></Modal>}
 {historyChooser&&<Modal portal variant="elite" isOpen title="Моя история" onClose={()=>setHistoryChooser(false)}><div className="stage-activity-choice"><button type="button" onClick={()=>{if(onOpenRun('routes'))setHistoryChooser(false);}}><Footprints size={25}/><span><strong>Пробежки и велопрогулки</strong><small>Сохранённые GPS-активности и маршруты</small></span><ChevronRight size={18}/></button><button type="button" onClick={()=>{if(text.trim()&&!window.confirm('Закрыть чат без сохранения сообщения?'))return;setSelected('');setChat(false);setText('');setMine(true);setScope('history');setSource('all');setTrainingSport('');setTrainingView('list');setHistoryChooser(false);window.scrollTo(0,0);}}><Dumbbell size={25}/><span><strong>Мои тренировки</strong><small>Завершённые и отменённые</small></span><ChevronRight size={18}/></button></div></Modal>}
 {form?<Modal portal fullScreenOnMobile variant="elite" isOpen title={form==='create'?'Создать тренировку':'Редактировать тренировку'} onClose={closeWizard}
 footer={<div className="stage-wizard-footer">{stepError&&<p role="alert">{stepError}</p>}<div className="stage-wizard-nav">
 <button className="stage-wizard-back" disabled={busy||!!createKey.current} onClick={()=>step===0?closeWizard():goStep(step-1)}>{step===0?'Отмена':<><ArrowLeft size={18}/> Назад</>}</button>
 {step<4?<button className="stage-training-save stage-wizard-next" disabled={busy} onClick={nextStep}>Далее<ChevronRight size={20}/></button>:<button className="stage-training-save stage-wizard-next" disabled={busy} onClick={publish}><Check size={20}/>{createKey.current?'Повторить отправку':form==='create'?'Создать тренировку':'Сохранить'}</button>}</div></div>}>
 <div className="stage-training-editor stage-training-wizard">
 <div className="stage-wizard-progress" aria-label={`Шаг ${step+1} из ${trainingSteps.length}`}><div className="stage-wizard-progress-label"><strong>Шаг {step+1} из {trainingSteps.length}</strong><span>{trainingSteps[step]!.name}</span></div><div className="stage-wizard-progress-track" aria-hidden="true">{trainingSteps.map((item,i)=><span key={item.name} data-progress={i<=step?'complete':'pending'}/>)}</div></div>
 <div className={'stage-wizard-banner stage-wizard-banner-'+step}><div className="stage-wizard-symbol"><StepIcon size={28}/></div><h2 ref={wizardHeading} className="sb-elite-heading" tabIndex={-1}>{trainingSteps[step]!.title}</h2><p>{trainingSteps[step]!.hint}</p></div>
 {error&&<p role="alert">{error}</p>}
 <fieldset className="stage-wizard-fields" disabled={busy||!!createKey.current}>
 {step===0&&<><label>Вид спорта<select aria-label="Вид спорта" value={draft.sport} onChange={e=>change('sport',e.target.value)}><option value="">Выберите вид спорта</option>{[...new Set([...(draft.venueId&&venueSports.length?venueSports:catalogSports.filter(s=>s!=='Активный отдых')),...(draft.sport?[draft.sport]:[])])].map(s=><option key={s}>{s}</option>)}</select></label>
 <label>Название<input placeholder="Например, футбол после работы" value={draft.title} maxLength={120} onChange={e=>change('title',e.target.value)}/></label></>}
 {step===1&&<><p className="stage-wizard-city"><MapPin size={16}/> <strong>{CITIES[city].name}</strong></p><div className="stage-training-location">
 <button type="button" className="stage-venue-select" onClick={()=>setPlacePicker(true)}><MapPin size={22}/><span><strong>{draft.venueId?'Заменить площадку':'Выбрать площадку из каталога'}</strong><small>Площадки и клубы · {CITIES[city].name}</small></span><ChevronRight size={18}/></button>
 {draft.venueId&&<div className="stage-training-selected"><strong>{draft.venueName}</strong><small>Вид спорта: {draft.sport||"Выберите вид спорта на первом шаге"}</small><button type="button" onClick={clearVenue}>Убрать площадку · указать своё место</button></div>}
 </div><DistrictSelect city={city} value={draft.districtId??''} onChange={d=>change('districtId',d)} label="Район места встречи"/><label>Адрес<input value={draft.address??''} readOnly={!!draft.venueId} placeholder="Улица, дом или место встречи" maxLength={300} onChange={e=>change('address',e.target.value)}/></label><div className="stage-training-location"><strong>Точка встречи</strong>
 <p className="muted">{Number.isFinite(draft.lat)&&Number.isFinite(draft.lng)?((cityFromPoint(draft.lat,draft.lng)||'spb')===city?'Точка встречи задана.':'Координаты не совпадают с городом тренировки. Выберите другую точку.'): draft.venueId?'У площадки пока нет координат. Укажите точку встречи.':'Укажите точку встречи для участников.'}</p>
 <p className="muted">Указанные координаты относятся к месту тренировки. Используйте GPS, только если уже находитесь на месте.</p>
 <button type="button" onClick={()=>void act(async s=>{const p=await position(s);if(!s.aborted){if((cityFromPoint(p.coords.latitude,p.coords.longitude)||'spb')!==city)throw Error('Местоположение не совпадает с городом тренировки.');setDraft(d=>({...d,lat:p.coords.latitude,lng:p.coords.longitude,venueRentalConfirmed:false}));setStepError('');}})}>Использовать текущее местоположение</button>
 <details><summary>Указать координаты вручную</summary><div className="stage-coordinates"><label>Широта<input type="number" step="any" min="-90" max="90" value={Number.isFinite(draft.lat)?draft.lat:''} onChange={e=>change('lat',e.target.value===''?NaN:Number(e.target.value))}/></label><label>Долгота<input type="number" step="any" min="-180" max="180" value={Number.isFinite(draft.lng)?draft.lng:''} onChange={e=>change('lng',e.target.value===''?NaN:Number(e.target.value))}/></label></div></details>
 </div></>}
 {step===2&&<><div className="stage-wizard-city"><CalendarClock size={19}/><strong>{CITIES[city].name} · UTC{CITIES[city].offset}</strong></div><label>Дата<input type="date" value={draft.dateKey} onChange={e=>change('dateKey',e.target.value)}/></label><label>Время по городу тренировки<input type="time" value={draft.time} onChange={e=>change('time',e.target.value)}/></label></>}
 {step===3&&<><label>Мест<input type="number" min={2} max={100} value={draft.participantsMax} onChange={e=>change('participantsMax',Number(e.target.value))}/></label><label>Участники<select value={draft.participantGender} onChange={e=>change('participantGender',e.target.value as TrainingDraft['participantGender'])}><option value="any">Все</option><option value="male">Мужчины</option><option value="female">Женщины</option></select></label><label>Уровень<select value={draft.level} onChange={e=>change('level',e.target.value as TrainingDraft['level'])}><option value="amateur">Начинающие</option><option value="semi-pro">Любители+</option><option value="pro">Профи</option></select></label><label>Описание<textarea aria-label="Описание" placeholder="Формат, инвентарь, пожелания к участникам…" value={draft.description} maxLength={2000} onChange={e=>change('description',e.target.value)}/></label></>}
 {step===4&&<>
 <article className="stage-wizard-preview"><TrainingSportHeader sport={draft.sport} title={draft.title} preview/>
 <div className="stage-wizard-summary-row"><MapPin size={21}/><div><small>Место</small><strong>{draft.venueName||draft.address||'Точка встречи'}</strong>{draft.venueName&&<p>{draft.address}</p>}<p>{CITIES[city].name}{draft.districtId&&getDistrict(draft.districtId)?' · '+getDistrict(draft.districtId)?.name:''}</p></div></div>
 <div className="stage-wizard-summary-row"><CalendarDays size={21}/><div><small>Дата и время</small><strong>{draft.dateKey.split('-').reverse().join('.')} · {draft.time}</strong><p>Местное время города</p></div></div>
 <div className="stage-wizard-summary-row"><Users size={21}/><div><small>Команда</small><strong>{draft.participantsMax} мест · {draft.participantGender==='male'?'Мужчины':draft.participantGender==='female'?'Женщины':'Все'}</strong><p>{draft.level==='pro'?'Профи':draft.level==='semi-pro'?'Любители+':'Начинающие'}</p></div></div>
 {draft.description.trim()&&<div className="stage-wizard-preview-description"><small>О тренировке</small><p className="bodytext">{draft.description}</p></div>}</article>
 {draft.venueId&&<p className="stage-wizard-note">SportBuddy не бронирует площадку автоматически. Согласуйте время и условия с площадкой.</p>}
 {draft.venueId&&<label className="check"><input type="checkbox" checked={draft.venueRentalConfirmed===true} onChange={e=>change('venueRentalConfirmed',e.target.checked)}/>Условия аренды или посещения {draft.venueName} на выбранное время согласованы. Я сообщу их участникам.</label>}</>}
 </fieldset>
 {placePicker&&createPortal(<div className="stage-places" role="dialog" aria-modal="true" aria-label="Выбор площадки"><PlacesSectionView isOpen city={city} eliteMode selectionMode mapEnabled={false} requireTileConsent catalogSource={modules.places} onClose={()=>setPlacePicker(false)} onCreateTraining={chooseVenue}/></div>,document.body)}{createKey.current&&<p className="stage-wizard-note">Результат не подтверждён. Повтор с тем же ID не создаст вторую тренировку.</p>}</div></Modal>:
 current?<article className="stage-training-detail"><button className="stage-training-back" disabled={busy||!!messageKey.current} onClick={()=>backTraining(true)}><ArrowLeft size={18}/><span>К тренировкам</span></button>
 <div className="stage-training-detail-summary"><TrainingSportHeader sport={current.sport} title={current.title} official={current.isOfficial}/><div className="stage-training-card-body"><TrainingFacts training={current} full/><TrainingCapacity training={current} uid={account.uid}/></div></div>
 <section className="stage-training-description"><h3>О тренировке</h3><div className="stage-training-detail-tags"><span>{current.level==='pro'?'Профи':current.level==='semi-pro'?'Любители+':'Начинающие'}</span><span>{current.participantGender==='male'?'Мужчины':current.participantGender==='female'?'Женщины':'Для всех'}</span></div>{current.description.trim()&&<p className="bodytext">{current.description}</p>}</section>
 {current.status==='active'&&<StageGuide id="joinTraining"/>}
 {current.status==='active'&&<div className="stage-training-actions">{!owner&&<button className={joined?'stage-training-secondary':'stage-training-primary'} disabled={busy||!!messageKey.current||(!joined&&(current.participantIds.length>=current.participantsMax||trainingStart(current)<=Date.now()))} onClick={()=>void act(async s=>{const r=await modules.trainings.membership(current.id,!joined,s);if(!s.aborted){replace({...current,participantIds:r.participantIds});if(!r.joined){setChat(false);setMessages([]);setCursor(null);}}})}>{joined?'Отменить запись':'Записаться'}</button>}{joined&&<button className="stage-training-primary" disabled={busy} onClick={()=>void act(async s=>{const proof=await modules.trainings.checkinChallenge(current.id,s);if(s.aborted)return;const {challenge,appProofRequired}=proof;let r;if(androidTrainingLocationAvailable()){const p=await nativeTrainingLocation(s,current.id,proof);if(s.aborted)return;r=await modules.trainings.checkin(current.id,challenge,p.lat,p.lng,s,p.evidence,p.attestation);}else{if(appProofRequired)throw Error('Для этой проверки требуется официальное приложение Android.');const p=await position(s);if(!Number.isFinite(p.coords.accuracy)||p.coords.accuracy>100)throw Error('Недостаточная точность GPS. Повторите на открытом месте.');r=await modules.trainings.checkin(current.id,challenge,p.coords.latitude,p.coords.longitude,s);}if(!s.aborted)setNotice('Присутствие подтверждено · '+r.distanceMeters+' м.');})}>Я на месте</button>}{owner&&<><button disabled={busy||!!messageKey.current||trainingStart(current)<=Date.now()} onClick={()=>begin(current)}>Редактировать</button><button disabled={busy||!!messageKey.current||trainingStart(current)>Date.now()} onClick={()=>{if(window.confirm('Завершить тренировку?'))void act(async s=>{const t=await modules.trainings.complete(current.id,s);if(!s.aborted){replace(t);setArchived(true);}});}}>Завершить</button><button disabled={busy||!!messageKey.current} onClick={()=>{if(window.confirm('Отменить тренировку?'))void act(async s=>{const t=await modules.trainings.cancel(current.id,s);if(!s.aborted){replace(t);setArchived(true);}});}} className="stage-training-danger">Отменить</button></>}</div>}
 {current.status==='completed'&&joined&&<button className="stage-training-primary" disabled={busy} onClick={()=>void act(async s=>{const r=await modules.trainings.credit(current.id,owner?'organizer-completion':'participant-completion',s);if(!s.aborted)setNotice('Подтверждённых тренировок: '+r.total);})}>Зачесть тренировку</button>}
 {joined&&<button className="stage-training-chat" disabled={busy} onClick={()=>void act(s=>loadChat(current.id,s))}><MessageCircle size={20}/><span>{chat?'Обновить чат':'Групповой чат'}</span><ChevronRight size={18}/></button>}
 {chat&&joined&&<div className="post"><h3>{archived?'Архив чата':'Групповой чат'}</h3>{cursor&&<button disabled={busy} onClick={()=>void act(s=>loadChat(current.id,s,cursor))}>Ранние сообщения</button>}{messages.map(m=><div key={m.id}><small>{m.senderId===account.uid?'Вы':'Участник'} · {new Date(m.createdAt).toLocaleString('ru-RU')}</small><p className="bodytext">{m.text}</p>{m.senderId!==account.uid&&<StageCityReport modules={modules} meetingId={current.id} messageId={m.id} source="training"/>}</div>)}{!archived&&current.status==='active'&&<><textarea aria-label="Сообщение группы" maxLength={2000} disabled={busy||!!messageKey.current} value={text} onChange={e=>setText(e.target.value)}/><button disabled={busy||!text.trim()} onClick={send}>{messageKey.current?'Повторить отправку':'Отправить'}</button></>}</div>}</article>:
 <>
  <EliteActivityScope scope={scope} onChange={setScope} source={source} onSource={setSource}/>
  <div className="stage-training-controls">
   <label className="stage-training-sport-filter">Вид спорта
    <select value={trainingSport} onChange={e=>setTrainingSport(e.target.value)}>
     <option value="">Все виды спорта</option>
     {sportOptions.map(s=><option key={s}>{s}</option>)}
    </select>
   </label>
   <label className="check"><input type="checkbox" checked={mine} onChange={e=>setMine(e.target.checked)}/>Мои тренировки</label>
   <div className="sb-elite-segments stage-training-view" role="group" aria-label="Вид каталога тренировок">
    <button type="button" aria-pressed={trainingView==='list'} onClick={()=>setTrainingView('list')}><List size={17} aria-hidden/>Список</button>
    <button type="button" aria-pressed={trainingView==='map'} onClick={()=>setTrainingView('map')}><MapIcon size={17} aria-hidden/>Карта</button>
   </div>
  </div>
  {loaded&&!filtered.length&&<EliteActivityEmpty title="Нет тренировок" description="По выбранным условиям ничего не найдено." onReset={resetTrainingFilters}/>}
  {
   trainingView==='map'?loaded?<Suspense fallback={<p role="status">Загрузка карты…</p>}>
    <StageTrainingMap city={city} trainings={filtered} disabled={busy} onOpen={t=>{open(t);window.scrollTo(0,0);}}/>
   </Suspense>:busy?<p role="status">Загрузка тренировок…</p>:null:
   <div className="stage-training-list">{filtered.map(t=><StageTrainingCard key={t.id} training={t} uid={account.uid} disabled={busy} onOpen={()=>open(t)}/>)}</div>}
 </>}
 </section>;
}
