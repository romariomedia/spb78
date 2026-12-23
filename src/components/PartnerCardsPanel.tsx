import {validPartnerCityPoint} from '../../shared/partner-city-point.js';
import {PartnerHelpButton} from './PartnerGuideModal';
import {stageImage} from '../stage/deviceTestImage';
import {RussianClientError} from '../services/russianSessionTransport';
import {PartnerVideoDrafts} from './PartnerVideoDrafts';
import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,Image,Trash2,Upload,ChevronLeft,CheckCircle2,Store,MapPin,Clock,Phone} from 'lucide-react';
import {createPartnerPreviewCache,type PartnerPreviewCache} from '../services/partnerPreviewCache';
import {partnerCardVideoIds,type PartnerCard,type RussianBusinessClient} from '../services/russianBusiness';
const PartnerLocationPicker=lazy(()=>import('./PartnerLocationPicker'));
type Media={type:'image'|'video';url:string};
const fields={venue:[['name','Название',160],['sports','Виды спорта (через запятую)',740],['amenities','Удобства (через запятую)',1600],['description','Описание',3000],['priceText','Стоимость услуг',180],['phone','Телефон',80],['hours','График работы',180],['website','Сайт',1800]],massage:[['name','Название',100],['description','Описание',5000],['services','Услуги',2000],['priceText','Стоимость услуг',1500],['phone','Телефон',40],['hours','График работы',300],['bookingUrl','Ссылка на запись',1800]]} as const;
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
const pointStrings=(row:PartnerCard)=>{const p=row.card.coordinates as {lat?:unknown;lng?:unknown}|undefined;return {lat:typeof p?.lat==='number'?String(p.lat):'',lng:typeof p?.lng==='number'?String(p.lng):''};};
const text=(v:unknown)=>typeof v==='string'?v:Array.isArray(v)?v.filter(x=>typeof x==='string').join(', '):'';
function mediaFor(row:PartnerCard):Media[]{
 if(row.subjectType==='venue')return Array.isArray(row.card.photos)?row.card.photos.filter((v):v is string=>typeof v==='string').map(url=>({type:'image',url})):[];
 return Array.isArray(row.card.media)?row.card.media.filter((m):m is Media=>!!m&&(m.type==='image'||m.type==='video')&&typeof m.url==='string'):[];
}
const safeLocal=(url:string)=>/^\/(?:venues|venue-covers|media\/massage|leisure|catalog-photos)\/[a-zA-Z0-9_/-]+\.(?:webp|jpe?g|png)$/i.test(url)&&!url.includes('//');
const statusLabel=(r:PartnerCard)=>r.visibility==='paused'?'Приостановлена':r.visibility==='archived'?'В архиве':r.visibility==='expired'?'Скрыта: размещение истекло':r.published?'Опубликована':'Черновик';
const day=(v:string)=>new Date(v).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'});
function PartnerPhoto({source,row,url,cover=false,active,cache}:{source:RussianBusinessClient;row:PartnerCard;url:string;cover?:boolean;active:boolean;cache:PartnerPreviewCache}){
 const [src,setSrc]=useState(''),[failed,setFailed]=useState(false),[visible,setVisible]=useState(false);
 const host=useRef<HTMLSpanElement>(null);
 useEffect(()=>{
  if(!active){setVisible(false);return;}
  if(typeof IntersectionObserver==='undefined'){setVisible(true);return;}
  const node=host.current;if(!node)return;
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisible(true);observer.disconnect();}},{rootMargin:'120px'});
  observer.observe(node);return()=>observer.disconnect();
 },[active,url]);
 const subjectType=row.subjectType,subjectId=row.subjectId,revision=row.revision,editable=row.editable;
 const latest=useRef(row);latest.current=row;
 useEffect(()=>{const c=new AbortController();let owned='';setSrc('');setFailed(false);
  if(!active||!visible)return;
  const asset=/^\/catalog-photos\/asset-([a-f0-9]{64})\.webp$/.exec(url)?.[1];
  const key=JSON.stringify([source.scopeKey,subjectType,subjectId,revision,asset]);
  const show=(blob:Blob)=>{if(!c.signal.aborted){owned=URL.createObjectURL(blob);setSrc(owned);}};
  if(asset&&editable){
   const hit=cache.get(key);
   if(hit)show(hit);
   else source.previewCardPhoto(latest.current,asset,c.signal).then(blob=>{if(!c.signal.aborted){cache.put(key,blob);show(blob);}}).catch(()=>{if(!c.signal.aborted&&safeLocal(url))setSrc(stageImage(url));});
  }else if(safeLocal(url))setSrc(stageImage(url));
  return()=>{c.abort();if(owned)URL.revokeObjectURL(owned);};
 },[source,subjectType,subjectId,revision,editable,url,active,visible,cache]);
 return <span ref={host} className="sb-business-photo-host">{src&&!failed?<img className="sb-business-photo" loading="lazy" decoding="async" src={src} alt={cover?'Обложка':''} onError={()=>setFailed(true)}/>:<Image size={cover?32:20}/>}</span>;
}
export function PartnerCardsPanel({source,active=true,onBusyChange}:{source:RussianBusinessClient;active?:boolean;onBusyChange?:(busy:boolean)=>void}){
 const [data,setData]=useState<Awaited<ReturnType<RussianBusinessClient['cards']>>|null>(null),[row,setRow]=useState<PartnerCard|null>(null),[draft,setDraft]=useState<Record<string,string>>({}),[media,setMedia]=useState<Media[]>([]),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[section,setSection]=useState<'details'|'media'|'preview'>('details'),[previewIndex,setPreviewIndex]=useState(0),[rev,setRev]=useState(0),[uploadStatus,setUploadStatus]=useState('');
 const [libraryOpen,setLibraryOpen]=useState(false),[libraryRev,setLibraryRev]=useState(0),[library,setLibrary]=useState<Awaited<ReturnType<RussianBusinessClient['listCardPhotos']>>|null>(null),[libraryError,setLibraryError]=useState(''),[conflict,setConflict]=useState(false);
 const [location,setLocation]=useState({lat:'',lng:''}),[pinOpen,setPinOpen]=useState(false);
 const [videoIds,setVideoIds]=useState<string[]>([]),[videoBusy,setVideoBusy]=useState(false);
 const blocked=busy||videoBusy;
 useEffect(()=>{onBusyChange?.(blocked);return()=>onBusyChange?.(false);},[blocked,onBusyChange]);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 const [cache]=useState(()=>createPartnerPreviewCache());
 useEffect(()=>()=>cache.clear(),[cache]);
 useEffect(()=>{if(!active)cache.clear();},[active,cache]);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 useEffect(()=>{const c=new AbortController();setLoading(true);setError('');source.cards(c.signal).then(r=>{if(!c.signal.aborted)setData(r);}).catch(()=>{if(!c.signal.aborted)setError('Не удалось загрузить карточки. Возможно, самостоятельное редактирование пока не подключено.');}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();},[source,rev]);
 useEffect(()=>{if(!active||section!=='media'||!libraryOpen||!row?.editable||!data?.photoLibraryEnabled)return;const controller=new AbortController();setLibrary(null);setLibraryError('');source.listCardPhotos(row,controller.signal).then(result=>{if(!controller.signal.aborted)setLibrary(result);}).catch(()=>{if(!controller.signal.aborted)setLibraryError('Не удалось загрузить фототеку.');});return()=>controller.abort();},[source,row,active,section,libraryOpen,libraryRev,data?.photoLibraryEnabled]);
 function open(item:PartnerCard){setLibraryOpen(false);setLibrary(null);setConflict(false);setRow(item);setLocation(pointStrings(item));setPinOpen(false);setDraft(Object.fromEntries(fields[item.subjectType].map(([key])=>[key,text(item.card[key])])));setMedia(mediaFor(item));setVideoIds(partnerCardVideoIds(item.card));setSection('details');setPreviewIndex(0);setError('');setNotice('');}
 const fixed=!!row?.city&&(row.subjectType==='venue'||row.card.providerType==='salon');
 const coords=location.lat.trim()&&location.lng.trim()?{lat:Number(location.lat.replace(',','.')),lng:Number(location.lng.replace(',','.'))}:null;
 const pointValid=!!row?.city&&validPartnerCityPoint(row.city,coords),pointDirty=!!row&&fixed&&JSON.stringify(location)!==JSON.stringify(pointStrings(row));
 const dirty=!!row&&(pointDirty||fields[row.subjectType].some(([k])=>(draft[k]??'')!==text(row.card[k]))||JSON.stringify(media)!==JSON.stringify(mediaFor(row))||JSON.stringify(videoIds)!==JSON.stringify(partnerCardVideoIds(row.card)));
 function canDiscard(){return !dirty||window.confirm('Есть несохранённые изменения. Закрыть редактор без сохранения?');}
 useEffect(()=>{if(!dirty&&!blocked)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty,blocked]);
 async function upload(files:File[]){
  const c=life.current;if(!c||!row?.editable||conflict||videoBusy||lock.current||!files.length)return;
  if(files.length>8-media.length){setError('В карточке может быть не более 8 медиафайлов.');return;}
  if(files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||!f.size||f.size>10*1024*1024)){setError('Выберите JPEG, PNG или WebP до 10 МБ каждый.');return;}
  lock.current=true;setBusy(true);setError('');setNotice('');
  let added=0;
  try{for(let i=0;i<files.length;i++){
   setUploadStatus('Загружаем фото '+(i+1)+' из '+files.length+'…');
   const photo=await source.uploadCardPhoto(row,files[i]!,c.signal);
   if(c.signal.aborted)return;
   setMedia(prev=>prev.some(m=>m.url===photo.path)?prev:[...prev,{type:'image',url:photo.path}]);added++;
  }setNotice('Фотографии загружены. Сохраните карточку, чтобы применить изменения.');}
  catch{if(!c.signal.aborted)setError('Не удалось загрузить все фотографии. Успешные загрузки сохранены в редакторе ('+added+').');}
  finally{lock.current=false;if(!c.signal.aborted){setBusy(false);setUploadStatus('');setLibraryRev(n=>n+1);}}
 }
 function move(i:number,step:number){setMedia(prev=>{const next=[...prev],j=i+step;if(j<0||j>=next.length)return prev;[next[i],next[j]]=[next[j]!,next[i]!];return next;});}
 async function save(published:boolean){
  const c=life.current;if(!c||!row?.editable||conflict||videoBusy||lock.current)return;
  if(pointDirty&&(location.lat.trim()||location.lng.trim())&&!pointValid){setError('Выберите координаты в городе размещения.');return;}
  if(published&&row.requiredComplete&&fixed&&!pointValid){setError('Перед публикацией укажите точку объекта на карте.');return;}
  if(!draft.name?.trim()){setError('Укажите название карточки.');return;}
  if(published&&row.subjectType==='massage'&&((draft.description??'').trim().length<10||!draft.priceText?.trim()||!draft.bookingUrl?.trim())){setError('Для публикации заполните описание, стоимость и ссылку на запись.');return;}
  lock.current=true;setBusy(true);setError('');setNotice('');
  try{
   const changes:Record<string,unknown>={};if(pointDirty)changes.coordinates=coords;for(const [k] of fields[row.subjectType])if(draft[k]!==text(row.card[k]))changes[k]=k==='sports'||k==='amenities'?(draft[k]??'').split(',').map(x=>x.trim()).filter(Boolean):draft[k]??'';
   if(JSON.stringify(media)!==JSON.stringify(mediaFor(row)))changes[row.subjectType==='venue'?'photos':'media']=row.subjectType==='venue'?media.map(m=>m.url):media;
   if(data?.videoPublicationEnabled&&JSON.stringify(videoIds)!==JSON.stringify(partnerCardVideoIds(row.card)))changes.partnerVideoIds=videoIds;
   const next=await source.saveCard(row,changes,published,c.signal);
   if(!c.signal.aborted){setData(prev=>prev?{...prev,items:prev.items.map(x=>x.subjectType===next.subjectType&&x.subjectId===next.subjectId?next:x)}:prev);open(next);setNotice(published?(next.visibility==='expired'?'Изменения сохранены. Карточка скрыта до продления размещения.':'Изменения сохранены в карточке городского каталога.'):'Карточка сохранена без публикации.');}
  }catch(e){if(!c.signal.aborted){if(e instanceof RussianClientError&&e.code==='SOCIAL_PARTNER_STALE'){setConflict(true);setError('Карточка изменилась. Черновик сохранён. Перед новой попыткой скопируйте нужные правки и обновите список.');}else setError((e instanceof RussianClientError?e.message:'Не удалось сохранить карточку.')+' Черновик остался в редакторе.');}}finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 const images=media.filter(m=>m.type==='image'),selectedPhoto=images[Math.min(previewIndex,Math.max(0,images.length-1))];
 const checks=[{label:'Название',ok:!!draft.name?.trim()},{label:'Описание',ok:(draft.description??'').trim().length>=10},{label:'Стоимость',ok:!!draft.priceText?.trim()},{label:'Контакты',ok:!!(draft.phone?.trim()||draft.website?.trim()||draft.bookingUrl?.trim())},{label:'Фотографии',ok:images.length>0},...(fixed?[{label:'Точка на карте',ok:pointValid}]:[])];
 const completed=checks.filter(x=>x.ok).length;
 return <div className="sb-business-stack">
  <header className="sb-business-heading"><h3>Мои карточки</h3><button className="sb-profile-outline" disabled={blocked||loading} onClick={()=>{if(canDiscard()){cache.clear();setRow(null);setRev(x=>x+1);}}}>Обновить</button></header>
  {data&&!row&&<div className="sb-business-pilot"><p className="sb-business-eyebrow">ПИЛОТНЫЙ ПЕРИОД</p><strong>{data.pilotActive?'Бесплатное базовое размещение активно':Date.now()<Date.parse(data.pilotFrom)?'Бесплатное размещение начнётся 1 января':'Пилотный период завершён'}</strong><p className="sb-business-muted">С {day(data.pilotFrom)} по {day(new Date(Date.parse(data.pilotUntil)-1).toISOString())} включительно (МСК).</p><p className="sb-business-muted">Редактирование карточек доступно и после пилота. Реклама согласовывается отдельно.</p></div>}
  {loading&&<p role="status" className="sb-business-muted">Загружаем карточки…</p>}{error&&<p role="alert">{error}</p>}{notice&&<p role="status" className="sb-business-success"><CheckCircle2 size={16}/>{notice}</p>}
  {!row&&data?.items.length===0&&<div className="sb-business-empty"><Store size={32}/><strong>У вас пока нет карточек</strong><p className="sb-business-muted">В разделе «Добавить бизнес» подайте заявку на площадку или услуги восстановления. После одобрения здесь появится карточка.</p></div>}
  {!row&&data?.items.map(x=>{const cover=mediaFor(x).find(m=>m.type==='image');return <article key={x.subjectType+':'+x.subjectId} className="sb-business-list-card"><div className="sb-business-list-cover">{cover?<PartnerPhoto source={source} active={active} cache={cache} row={x} url={cover.url}/>:<Store size={25}/>}</div><div className="sb-business-list-info"><span className="sb-business-muted">{x.subjectType==='venue'?'Спортивная площадка':'Wellness'}</span><strong>{text(x.card.name)}</strong><span className="sb-business-status" data-published={x.published}>{statusLabel(x)}</span><button className="sb-business-link" disabled={blocked} onClick={()=>open(x)}>{x.editable?'Редактировать':'Посмотреть'} →</button></div></article>;})}
  {row&&<div className="sb-business-stack">
   <div className="sb-business-heading"><button className="sb-business-link" disabled={blocked} onClick={()=>{if(canDiscard())setRow(null);}}><ChevronLeft size={18}/>К списку</button><span className="sb-business-status" data-published={row.published}>{statusLabel(row)}</span></div>
   {!row.editable&&<p className="sb-business-muted">Размещение приостановлено или архивировано администратором. Изменять карточку можно после восстановления доступа.</p>}<h3 className="sb-business-editor-title">{draft.name||'Редактор карточки'}</h3>
   <div className="sb-business-pilot"><div className="sb-business-heading"><strong>Заполнение карточки</strong><small>{completed} из {checks.length}</small></div><progress className="sb-business-progress" value={completed} max={checks.length}/><p className="sb-business-muted">{checks.filter(x=>!x.ok).length?'Рекомендуем заполнить: '+checks.filter(x=>!x.ok).map(x=>x.label.toLowerCase()).join(', ')+'.':'Все основные сведения заполнены.'}</p></div>
   <nav className="sb-business-editor-nav" aria-label="Разделы редактора">{([{id:'details',name:'Информация'},{id:'media',name:'Медиа'},{id:'preview',name:'Предпросмотр'}] as const).map(x=><button key={x.id} aria-pressed={section===x.id} disabled={blocked} onClick={()=>{setSection(x.id);setPreviewIndex(0);}}>{x.name}</button>)}</nav>
   <PartnerHelpButton step={section==='media'?'partnerMedia':section==='preview'?'partnerPublish':'partnerCards'}/>{section==='details'&&<PartnerHelpButton step="partnerPrices" label="Как указать стоимость"/>}{section==='details'&&<fieldset disabled={blocked||!row.editable} className="sb-business-fields">{fields[row.subjectType].map(([k,label,max])=><label key={k} className="sb-business-field"><span>{label}{k==='name'?' *':''}</span>{k==='priceText'&&<><small>Цена меняется непосредственно в карточке «Города» при сохранении.</small></>}{k==='description'||k==='services'?<><textarea className={field} rows={5} maxLength={max} value={draft[k]??''} onChange={e=>setDraft(p=>({...p,[k]:e.target.value}))}/><small>{(draft[k]??'').length}/{max}</small></>:<input className={field} maxLength={max} value={draft[k]??''} onChange={e=>setDraft(p=>({...p,[k]:e.target.value}))}/>}</label>)}{fixed&&row.city&&<div className="sb-business-surface sb-business-stack"><h4>Расположение на карте</h4><p className="sb-business-muted">Адрес из заявки: {text(row.card.address)}. Для нового адреса оформите отдельную заявку. Укажите точку этого объекта, чтобы посетители нашли его на карте.</p><div className="sb-business-location-fields"><label>Широта<input className={field} inputMode="decimal" value={location.lat} maxLength={14} onChange={e=>setLocation(p=>({...p,lat:e.target.value}))}/></label><label>Долгота<input className={field} inputMode="decimal" value={location.lng} maxLength={14} onChange={e=>setLocation(p=>({...p,lng:e.target.value}))}/></label></div><button type="button" className="sb-profile-outline" aria-expanded={pinOpen} onClick={()=>setPinOpen(v=>!v)}><MapPin size={16}/> {pinOpen?'Свернуть карту':'Выбрать точку на карте'}</button>{pinOpen&&<Suspense fallback={<p role="status">Загружаем карту…</p>}><PartnerLocationPicker city={row.city} point={pointValid?coords:null} onPick={p=>{if(blocked||!row.editable)return;if(validPartnerCityPoint(row.city,p)){setLocation({lat:String(p.lat),lng:String(p.lng)});setError('');}else setError('Выберите точку в городе размещения.');}}/></Suspense>}{pointValid&&<p className="sb-business-success">Точка указана. Чтобы применить, сохраните карточку.</p>}</div>}</fieldset>}
   {section==='media'&&<div className="sb-business-stack"><div className="sb-business-heading"><h4>Фотографии и медиа</h4><small>{media.length}/8</small></div><p className="sb-business-muted">Первая фотография — обложка. Выбирайте чёткие горизонтальные фото. JPEG, PNG, WebP до 10 МБ.</p>
    <div className="sb-business-media-grid">{media.map((m,i)=><article key={m.type+':'+m.url+':'+i} className="sb-business-media-tile"><div className="sb-business-media-frame">{m.type==='image'?<PartnerPhoto source={source} active={active} cache={cache} row={row} url={m.url}/>:<Image size={28}/>}<span>{i===media.findIndex(v=>v.type==='image')?'Обложка':m.type==='image'?'Фото '+(i+1):'Видео'}</span></div><div className="sb-business-media-actions">{i>0&&m.type==='image'&&<button disabled={blocked||!row.editable} className="sb-business-cover-action" onClick={()=>setMedia(p=>[p[i]!,...p.filter((_,j)=>j!==i)])}>На обложку</button>}<button aria-label={'Переместить выше '+(i+1)} disabled={blocked||!row.editable||i===0} onClick={()=>move(i,-1)}><ArrowUp size={16}/></button><button aria-label={'Переместить ниже '+(i+1)} disabled={blocked||!row.editable||i===media.length-1} onClick={()=>move(i,1)}><ArrowDown size={16}/></button><button aria-label={'Убрать медиа '+(i+1)} disabled={blocked||!row.editable} onClick={()=>setMedia(p=>p.filter((_,j)=>j!==i))}><Trash2 size={16}/></button></div></article>)}
    {row.editable&&media.length<8&&<label className="sb-business-upload"><Upload size={23}/><strong>Добавить фото</strong><small>Из галереи</small><input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sb-business-file-input" disabled={blocked||conflict} onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value='';void upload(files);}}/></label>}</div>
    {data?.photoLibraryEnabled&&row.editable&&<section className="sb-business-stack"><div className="sb-business-heading"><h4>Фототека карточки</h4><button className="sb-profile-outline" disabled={blocked} aria-expanded={libraryOpen} onClick={()=>setLibraryOpen(x=>!x)}>{libraryOpen?'Свернуть':'Открыть'}</button></div>{libraryOpen&&<><p className="sb-business-muted">Используйте ранее загруженные фото без повторной загрузки. Лимит хранения — 24 изображения, в карточке — до 8 медиа. Для откреплённых материалов предусмотрен резервный срок 30 дней; автоматическое удаление пока не подключено.</p>{libraryError&&<p role="alert">{libraryError}</p>}{!library&&!libraryError&&<p role="status">Загружаем фототеку…</p>}{library&&<><p className="sb-business-muted">{library.items.length}/{library.limit} · {(library.items.reduce((n,x)=>n+x.bytes,0)/1048576).toFixed(2)} МБ</p><div className="sb-business-media-grid">{library.items.map(photo=>{const selected=media.some(m=>m.url===photo.path);return <article key={photo.id} className="sb-business-media-tile"><div className="sb-business-media-frame"><PartnerPhoto source={source} row={row} url={photo.path} active={active&&libraryOpen} cache={cache}/><span>{selected?'В редакторе':photo.attached?'В сохранённой карточке':'В фототеке'}</span></div><p className="text-xs">{photo.width} × {photo.height} · {Math.ceil(photo.bytes/1024)} КБ</p><button className="sb-profile-outline" disabled={blocked||conflict||selected||media.length>=8} onClick={()=>setMedia(prev=>prev.length>=8||prev.some(m=>m.url===photo.path)?prev:[...prev,{type:'image',url:photo.path}])}>{selected?'Добавлено':'Прикрепить'}</button></article>;})}</div>{library.items.length===0&&<p className="sb-business-muted">В фототеке пока нет загруженных изображений.</p>}</>}<button className="sb-business-link" disabled={blocked} onClick={()=>setLibraryRev(n=>n+1)}>Обновить фототеку</button></>}</section>}
    {uploadStatus&&<p role="status" className="sb-business-muted">{uploadStatus}</p>}{data?.videoDraftsEnabled&&row.editable&&<PartnerVideoDrafts key={row.subjectType+':'+row.subjectId} source={source} row={row} active={active} disabled={busy||conflict} publicationEnabled={!!data.videoPublicationEnabled} attachedIds={videoIds} onAttachmentsChange={setVideoIds} onBusyChange={setVideoBusy}/>}</div>}
   {section==='preview'&&<div className="sb-business-stack"><p className="sb-business-muted">Предпросмотр содержимого карточки. Изменения ещё не опубликованы.</p>{videoIds.length>0&&<p className="sb-business-muted">Прикреплено видео: {videoIds.length}. Воспроизведение доступно во вкладке «Медиа».</p>}<article className="sb-business-preview"><div className="sb-business-preview-cover">{selectedPhoto?<PartnerPhoto source={source} active={active} cache={cache} row={row} url={selectedPhoto.url} cover/>:<Image size={36}/>}</div>{images.length>1&&<div className="sb-business-preview-controls"><button aria-label="Предыдущая фотография" disabled={previewIndex===0} onClick={()=>setPreviewIndex(i=>i-1)}>←</button><small>{previewIndex+1} / {images.length}</small><button aria-label="Следующая фотография" disabled={previewIndex>=images.length-1} onClick={()=>setPreviewIndex(i=>i+1)}>→</button></div>}<div className="sb-business-preview-body"><span className="sb-business-eyebrow">{row.subjectType==='venue'?'СПОРТИВНАЯ ПЛОЩАДКА':'WELLNESS'}</span><h3>{draft.name}</h3>{text(row.card.address)&&<p className="sb-business-meta"><MapPin size={15}/>{text(row.card.address)}</p>}<strong className="sb-business-price">{draft.priceText||'Стоимость не указана'}</strong><p className="sb-business-description">{draft.description||'Описание не заполнено'}</p>{draft.services&&<p className="sb-business-description">{draft.services}</p>}{draft.hours&&<p className="sb-business-meta"><Clock size={15}/>{draft.hours}</p>}{draft.phone&&<p className="sb-business-meta"><Phone size={15}/>{draft.phone}</p>}</div></article></div>}
   {row.editable&&<div className="sb-business-save">{row.mayPublish===false&&<p className="sb-business-muted">{row.subjectType==='massage'&&row.card.providerType==='private'?'Частного специалиста публикует администратор после проверки согласия на публичное размещение. Подготовьте черновик и фотографии.':'Для публикации необходимо завершить проверку доступа администратором.'}</p>}<p className="sb-business-muted">{dirty?'Есть несохранённые изменения':'Все изменения сохранены'}</p>{row.mayPublish!==false&&<button className="sb-business-primary" disabled={blocked||conflict||row.published&&!dirty} onClick={()=>void save(true)}>{busy?'Обработка…':row.published?'Сохранить изменения':'Опубликовать карточку'}</button>}<button className="sb-profile-outline" disabled={blocked||conflict||!row.published&&!dirty} onClick={()=>{if(!row.published||window.confirm('Сохранить изменения и снять карточку с публикации?'))void save(false);}}>{row.published?'Снять с публикации':'Сохранить черновик'}</button></div>}
  </div>}
 </div>;
}
