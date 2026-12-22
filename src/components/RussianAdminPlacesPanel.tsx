import {parseRecoveryKinds,recoveryKinds,recoveryLabels} from '../../shared/recovery-catalog.js';
import {CatalogPhotoEditor} from './CatalogPhotoEditor';
import {useEffect,useRef,useState} from 'react';
import {RussianAdminError,type RussianAdminClient,type AdminPlace,type AdminPlaceType,type AdminPlaceCity,type AdminPlaceStatus} from '../services/russianAdmin';
type Props={source:RussianAdminClient;onExpired:()=>void;onGuardChange?:(blocked:boolean)=>void};
type Draft={subjectType:AdminPlaceType;subjectId:string;city:AdminPlaceCity;revision:number;archived:boolean;card:Record<string,unknown>};
const field='w-full min-w-0 max-w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
const text=(v:unknown)=>typeof v==='string'?v:'';
const lines=(v:unknown)=>Array.isArray(v)?v.filter(x=>typeof x==='string').join('\n'):'';
const split=(v:string)=>v.split('\n').map(x=>x.trim()).filter(Boolean);
const isLeisure=(t:AdminPlaceType)=>t==='destination'||t==='rink';
const validDay=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const common=[['name','Название'],['address','Адрес'],['priceText','Цена / тариф'],['phone','Телефон'],['hours','Время работы']] as const;
const venueFields=[['description','Подробное описание'],['note','Примечания'],['website','Официальный сайт'],['contactName','Контакт'],['networkId','ID сети'],['checkedAt','Дата проверки (ГГГГ-ММ-ДД)']] as const;
const wellnessFields=[['description','Описание'],['services','Услуги'],['district','Район'],['bookingUrl','Ссылка записи или tel:']] as const;
const safeUrl=(v:string,local=false,booking=false)=>{
 if(!v)return true;
 if(local&&/^\/(?:venues|venue-covers|media|catalog-photos|leisure)\/[A-Za-z0-9_./%-]+$/.test(v)&&!v.includes('..')&&!/%2e|%2f|%5c/i.test(v))return true;
 if(booking&&/^tel:\+?[\d ()-]{5,25}$/.test(v))return true;
 try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}
};
function initial(type:AdminPlaceType,city:AdminPlaceCity):Draft{
 return {subjectType:type,subjectId:type+'-'+crypto.randomUUID(),city,revision:0,archived:false,card:isLeisure(type)?{name:'',address:'',description:'',region:city,source:'',website:'',format:'',pace:'',plan:'',access:'',photoCredit:'',photos:[],checkedAt:'',phone:'',hours:'',priceText:'',priceSource:'',priceCheckedAt:'',seasonStatus:'unknown',isPublished:false}:type==='venue'?{name:'',address:'',sports:[],status:'needs_confirmation',photos:[],amenities:[],isPublished:false,isVerified:false}:{providerType:'salon',recoveryKinds:['massage'],photoNote:'',name:'',description:'',services:'',priceText:'',address:'',district:'',hours:'',phone:'',bookingUrl:'',media:[],isPublished:false}};
}
function mediaLines(v:unknown){return Array.isArray(v)?v.map(x=>x&&typeof x==='object'&&'type' in x&&'url' in x?String(x.type)+' '+String(x.url):'').filter(Boolean).join('\n'):'';}
function parseMedia(v:string){return split(v).map(l=>{const i=l.indexOf(' ');if(i<1)return {type:'',url:l};return {type:l.slice(0,i),url:l.slice(i+1).trim()};});}
function validate(d:Draft){
 const c=d.card;
 if(text(c.name).trim().length<2)throw Error('Укажите название.');
 if(d.subjectType!=='massage'&&(c.rating!=null&&(typeof c.rating!=='number'||!Number.isFinite(c.rating)||c.rating<0||c.rating>5)||c.reviews!=null&&(typeof c.reviews!=='number'||!Number.isSafeInteger(c.reviews)||c.reviews<0||c.rating==null)))throw Error('Проверьте оценку и количество оценок.');
 if(isLeisure(d.subjectType)){
  if(!Array.isArray(c.photos)||c.photos.length>8||c.photos.some(x=>typeof x!=='string'||!safeUrl(x,true)||!x.startsWith('/')))throw Error('Добавьте до 8 локальных фотографий.');
  if(!['source','website','ratingSource','priceSource'].every(k=>safeUrl(text(c[k]))))throw Error('Источники должны использовать HTTPS.');
  if(!['checkedAt','priceCheckedAt'].every(k=>!text(c[k])||validDay(text(c[k]))))throw Error('Проверьте даты источников.');
  if(c.isPublished===true){
   if(!['address','description','format','pace','plan','access','source','checkedAt'].every(k=>text(c[k]).trim())||!c.photos.length||(!text(c.phone)&&!text(c.website)))throw Error('Для публикации заполните адрес, описание, формат, план, условия посещения, официальный источник, дату проверки, контакты и обложку.');
   if(text(c.priceText)&&(!text(c.priceSource)||!text(c.priceCheckedAt)))throw Error('Для опубликованной цены укажите источник и дату проверки.');
   if(c.rating!=null&&!text(c.ratingSource))throw Error('Для рейтинга добавьте ссылку на источник.');
  }
  return;
 }
 if(d.subjectType==='venue'){
  if(!['priceSource','ratingSource'].every(k=>safeUrl(text(c[k])))||text(c.priceValidThrough)&&!validDay(text(c.priceValidThrough)))throw Error('Проверьте источники и срок тарифа.');
  if(text(c.address).trim().length<3||!Array.isArray(c.sports)||!c.sports.length||c.sports.length>12||c.sports.some(x=>typeof x!=='string'||!x.trim()||x.length>60))throw Error('Укажите адрес и до 12 видов спорта.');
  if(!Array.isArray(c.photos)||c.photos.length>8||c.photos.some(x=>typeof x!=='string'||!safeUrl(x,true)))throw Error('Укажите до 8 корректных ссылок на фотографии.');
  if(!safeUrl(text(c.website)))throw Error('Сайт должен использовать HTTPS.');
  if(Array.isArray(c.amenities)&&(c.amenities.length>20||c.amenities.some(x=>typeof x!=='string'||x.length>80)))throw Error('Не более 20 удобств по 80 символов.');
  if(c.coordinates!=null){const p=c.coordinates as {lat?:number;lng?:number};if(typeof p.lat!=='number'||typeof p.lng!=='number'||!Number.isFinite(p.lat)||!Number.isFinite(p.lng)||Math.abs(p.lat)>90||Math.abs(p.lng)>180)throw Error('Проверьте координаты.');}
 }else{
  const kinds=parseRecoveryKinds(c.recoveryKinds);
  if(kinds.includes('hyperbaric')&&c.isPublished===true){const m=c.medicalLicense as Record<string,unknown>|null|undefined;if(c.providerType!=='salon'||!m||m.verified!==true||!text(m.number)||!text(m.url)||!safeUrl(text(m.url))||!validDay(text(m.checkedAt))||!c.research)throw Error('Для публикации барокамеры заполните проверенную лицензию, официальный источник услуги и рейтинг.');}
  const r=c.research as Record<string,unknown>|null|undefined;
  if(r&&(typeof r.rating!=='number'||!Number.isFinite(r.rating)||r.rating<0||r.rating>5||typeof r.reviewCount!=='number'||!Number.isSafeInteger(r.reviewCount)||r.reviewCount<0||!validDay(text(r.checkedAt))||!text(r.reviewUrl)||!text(r.officialUrl)||!['reviewUrl','officialUrl','photoSourceUrl','priceSourceUrl'].every(k=>safeUrl(text(r[k])))||(text(r.priceSourceUrl)||text(r.priceCheckedAt))&&(!text(r.priceSourceUrl)||!validDay(text(r.priceCheckedAt)))))throw Error('Для внешнего рейтинга укажите реальные оценку, число оценок/отзывов, источник и дату проверки. Для тарифа — источник и дату.');
  if(c.coordinates!=null){const p=c.coordinates as {lat?:number;lng?:number};if(typeof p.lat!=='number'||typeof p.lng!=='number'||!Number.isFinite(p.lat)||!Number.isFinite(p.lng)||Math.abs(p.lat)>90||Math.abs(p.lng)>180)throw Error('Проверьте координаты.');}
  if(!safeUrl(text(c.bookingUrl),false,true)||!Array.isArray(c.media)||c.media.length>8||c.media.some(x=>!x||!['image','video'].includes(x.type)||typeof x.url!=='string'||!x.url||!safeUrl(x.url,x.type==='image')))throw Error('Проверьте ссылку записи и медиа.');
  if(c.isPublished===true&&(!text(c.bookingUrl)||text(c.description).trim().length<10||!text(c.priceText).trim()||!text(c.address).trim()))throw Error('Для публикации заполните описание, цену, адрес и запись.');
 }
}
export function RussianAdminPlacesPanel({source,onExpired,onGuardChange}:Props){
 const [type,setType]=useState<AdminPlaceType>('venue'),[city,setCity]=useState<AdminPlaceCity>('spb'),[status,setStatus]=useState<AdminPlaceStatus>('all'),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[after,setAfter]=useState<string|null>(null),[rev,setRev]=useState(0);
 const [page,setPage]=useState<Awaited<ReturnType<RussianAdminClient['places']>>|null>(null),[draft,setDraft]=useState<Draft|null>(null),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [lat,setLat]=useState(''),[lng,setLng]=useState('');
 const [multiline,setMultiline]=useState({sports:'',amenities:'',photos:'',media:''});
 const [baseline,setBaseline]=useState(''),[conflict,setConflict]=useState(false);
 const dirty=!!draft&&JSON.stringify([draft,lat,lng,consent])!==baseline;
 useEffect(()=>{onGuardChange?.(dirty||busy);return()=>onGuardChange?.(false);},[dirty,busy,onGuardChange]);
 useEffect(()=>{if(!dirty&&!busy)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty,busy]);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 function fail(e:unknown){if(!source.getSession())onExpired();else if(e instanceof RussianAdminError&&e.code==='ADMIN_PLACE_HAS_MEETINGS'){setError('У места уже есть встречи или история общения. Нельзя скрывать его, менять название или адрес. Остальные сведения можно обновить.');}else if(e instanceof RussianAdminError&&e.status===409){setConflict(true);setError('Версия карточки изменилась или предыдущее сохранение уже выполнено. Ваш черновик сохранён в редакторе. Скопируйте нужные правки и загрузите актуальную версию.');}else setError(e instanceof Error?e.message:'Ошибка каталога.');}
 useEffect(()=>{let live=true;const c=new AbortController();setPage(null);source.places({subjectType:type,city,status,search:query,after},c.signal).then(p=>{if(live)setPage(p);}).catch(e=>{if(live)fail(e);});return()=>{live=false;c.abort();};},[source,type,city,status,query,after,rev]);
 function open(d:Draft){if((d.subjectType==='destination'||d.subjectType==='rink')&&!Array.isArray(d.card.photos))d={...d,card:{...d.card,photos:text(d.card.photo)?[text(d.card.photo)]:[]}};setMultiline({sports:lines(d.card.sports),amenities:lines(d.card.amenities),photos:lines(d.card.photos),media:mediaLines(d.card.media)});setDraft(d);setConsent(false);setError('');setNotice('');const p=d.card.coordinates as {lat?:number;lng?:number}|undefined;setLat(typeof p?.lat==='number'?String(p.lat):'');setLng(typeof p?.lng==='number'?String(p.lng):'');setBaseline(JSON.stringify([d,typeof p?.lat==='number'?String(p.lat):'',typeof p?.lng==='number'?String(p.lng):'',false]));setConflict(false);}
 function patch(k:string,v:unknown){setDraft(d=>d?{...d,card:{...d.card,[k]:v}}:d);setConsent(false);}
 async function act(fn:(s:AbortSignal)=>Promise<void>){const c=life.current;if(!c||lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');try{await fn(c.signal);}catch(e){if(!c.signal.aborted)fail(e);}finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}}
 function save(){
  if(!draft||conflict)return;const d={...draft,card:{...draft.card}};
  if(d.subjectType==='venue'||d.subjectType==='massage'&&d.card.providerType==='salon'){
   if(!lat.trim()&&!lng.trim())delete d.card.coordinates;
   else if(!lat.trim()||!lng.trim()){setError('Укажите обе координаты или оставьте обе пустыми.');return;}
   else d.card.coordinates={lat:Number(lat),lng:Number(lng)};
  }else if(d.subjectType==='massage')delete d.card.coordinates;
  void act(async s=>{validate(d);if(d.archived&&!window.confirm('Восстановить карточку из архива?'))return;
   const next=await source.savePlace({...d,confirmedPublicConsent:consent},s);if(!s.aborted){open({...next,card:{...next.card,isPublished:next.published}});setNotice('Карточка сохранена.');setRev(x=>x+1);}
  });
 }
 function archive(p:AdminPlace){if(!window.confirm('Архивировать карточку? Она исчезнет из каталога, но сохранится в базе.'))return;void act(async s=>{await source.archivePlace(p,s);if(!s.aborted){setDraft(null);setNotice('Карточка архивирована.');setRev(x=>x+1);}});}
 function closeDraft(){if(busy)return;if(dirty&&!window.confirm('Закрыть редактор без сохранения изменений?'))return;setDraft(null);setBaseline('');setConflict(false);setError('');setRev(x=>x+1);}
 const leisure=!!draft&&isLeisure(draft.subjectType);
 const media=draft&&Array.isArray(draft.card.media)?draft.card.media.filter(x=>x&&typeof x.url==='string') as {type:string;url:string}[]:[];
 const photos=draft?.subjectType==='massage'?media.filter(x=>x.type==='image').map(x=>x.url):split(lines(draft?.card.photos));
 const videos=media.filter(x=>x.type==='video');
 function galleryChange(next:string[]){if(draft?.subjectType==='massage'){const m=[...next.map(url=>({type:'image',url})),...videos];patch('media',m);setMultiline(old=>({...old,media:mediaLines(m)}));}else{patch('photos',next);setMultiline(old=>({...old,photos:next.join('\n')}));}}
 function uploadPhoto(file:File){if(!draft||photos.length>=8-videos.length)return;void act(async s=>{const r=await source.uploadCatalogPhoto(file,s);if(!s.aborted){galleryChange([...new Set([...photos,r.path])]);setNotice('Фото загружено. Сохраните карточку.');}});}
 const research=draft?.card.research as Record<string,unknown>|null|undefined;
 const medical=draft?.card.medicalLicense as Record<string,unknown>|undefined;
 const patchMedical=(key:string,value:unknown)=>patch('medicalLicense',{...medical,[key]:value});
 const patchResearch=(key:string,value:unknown)=>patch('research',{...research,[key]:value});
 const editResearch=(key:string,label:string,max:number)=><label className="block text-xs">{label}<input className={field} maxLength={max} value={text(research?.[key])} onChange={e=>patchResearch(key,e.target.value)}/></label>;
 const edit=(key:string,label:string,max:number)=><label key={key} className="block text-xs">{label}<textarea rows={key==='description'||key==='note'?3:1} className={field} maxLength={max} value={text(draft?.card[key])} onChange={e=>patch(key,e.target.value)}/></label>;
 return <section className="sb-admin-catalog sb-elite-card p-4 space-y-3"><h2 className="text-xl font-black">Каталоги города</h2><p className="text-xs text-slate-400">Публикация карточки не отменяет ограничения B2B. До 8 медиафайлов. Загрузка фотографий, выбор обложки и порядок. Черновики, публикация и архив. Указывайте актуальные источники цен, контактов и оценок.</p>
 {error&&<p role="alert" className="text-rose-300">{error}</p>}{notice&&<p role="status" className="text-lime-300">{notice}</p>}
 <fieldset disabled={busy||!!draft} className="grid grid-cols-1 gap-2 sm:grid-cols-2"><select aria-label="Тип каталога" className={field} value={type} onChange={e=>{setType(e.target.value as AdminPlaceType);setAfter(null);}}><option value="venue">Спортивные площадки</option><option value="massage">Бассейны, SPA и массаж</option><option value="destination">Активный отдых</option><option value="rink">Катки</option></select><select aria-label="Город каталога" className={field} value={city} onChange={e=>{setCity(e.target.value as AdminPlaceCity);setAfter(null);}}><option value="spb">Санкт-Петербург</option><option value="khb">Хабаровск</option></select><select aria-label="Статус карточек" className={field} value={status} onChange={e=>{setStatus(e.target.value as AdminPlaceStatus);setAfter(null);}}><option value="all">Все карточки</option><option value="published">Опубликованные</option><option value="draft">Черновики</option><option value="archived">Архив</option></select><div className="flex gap-2"><input className={field} value={search} maxLength={100} placeholder="Название, адрес или ID" onChange={e=>setSearch(e.target.value)}/><button className="sb-profile-outline" onClick={()=>{setAfter(null);setQuery(search.trim());setRev(x=>x+1);}}>Найти</button></div></fieldset>
 <button className="sb-elite-action" disabled={busy||!!draft} onClick={()=>open(initial(type,city))}>Добавить карточку</button>
 {draft&&<div className="rounded-xl border border-lime-300/30 p-3 space-y-3"><h3 className="font-bold">{draft.revision?'Редактирование':'Новая карточка'}</h3><p className="text-xs break-all">{draft.subjectId} · версия {draft.revision}{draft.archived?' · архив':''}</p>
 <fieldset disabled={busy} className="space-y-2">{common.map(([k,label])=>edit(k,label,k==='name'?(draft.subjectType==='massage'?100:160):k==='address'?300:k==='priceText'?(leisure?500:draft.subjectType==='venue'?180:1500):k==='phone'?(draft.subjectType==='massage'?40:80):draft.subjectType==='venue'?180:300))}
 {leisure?<><label className="block text-xs">Регион<select className={field} value={text(draft.card.region)} onChange={e=>patch('region',e.target.value)}>{draft.city==='khb'?<option value="khb">Хабаровск и Хабаровский край</option>:<><option value="spb">Санкт-Петербург</option><option value="lo">Ленинградская область</option><option value="karelia">Карелия</option></>}</select></label>
 {edit('description','Описание для посетителей',3000)}{edit('format','Формат отдыха',100)}{edit('pace','Темп / уровень активности',100)}{edit('plan','Рекомендации перед посещением',2000)}{edit('access','Условия доступа и ограничения',2000)}
 {edit('source','Официальный источник информации (HTTPS)',1800)}{edit('website','Сайт или расписание (HTTPS)',1800)}{edit('checkedAt','Дата проверки информации (ГГГГ-ММ-ДД)',10)}{edit('priceSource','Источник тарифа (HTTPS)',1800)}{edit('priceCheckedAt','Дата проверки тарифа (ГГГГ-ММ-ДД)',10)}
 {edit('photoCredit','Авторство / информация об иллюстрации',300)}
 {draft.subjectType==='rink'&&<label className="block text-xs">Статус сезона<select className={field} value={text(draft.card.seasonStatus)||'unknown'} onChange={e=>patch('seasonStatus',e.target.value)}><option value="unknown">Уточняется</option><option value="open">Открыт</option><option value="upcoming">Скоро открытие</option><option value="closed">Закрыт</option></select></label>}
 </>:draft.subjectType==='venue'?<>
 {edit('priceSource','Источник тарифа (HTTPS)',1800)}{edit('priceNote','Условия тарифа',500)}{edit('priceValidThrough','Тариф действует до (ГГГГ-ММ-ДД)',10)}
 {venueFields.map(([k,label])=>edit(k,label,k==='description'?3000:k==='note'?1000:k==='website'?1800:k==='networkId'?80:k==='checkedAt'?10:160))}
 <label className="block text-xs">Виды спорта (по одному на строку)<textarea className={field} value={multiline.sports} onChange={e=>{setMultiline(v=>({...v,sports:e.target.value}));patch('sports',split(e.target.value));}}/></label>
 <label className="block text-xs">Удобства<textarea className={field} value={multiline.amenities} onChange={e=>{setMultiline(v=>({...v,amenities:e.target.value}));patch('amenities',split(e.target.value));}}/></label>
 <label className="block text-xs">Фото (до 8 HTTPS-ссылок или путей ресурсов)<textarea rows={4} className={field} value={multiline.photos} onChange={e=>{setMultiline(v=>({...v,photos:e.target.value}));patch('photos',split(e.target.value));}}/></label>
 <div className="grid grid-cols-2 gap-2"><label className="text-xs">Широта<input className={field} inputMode="decimal" value={lat} onChange={e=>setLat(e.target.value)}/></label><label className="text-xs">Долгота<input className={field} inputMode="decimal" value={lng} onChange={e=>setLng(e.target.value)}/></label></div>
 <select className={field} value={text(draft.card.status)||'needs_confirmation'} onChange={e=>patch('status',e.target.value)}><option value="needs_confirmation">Требует проверки</option><option value="curated">Проверенная подборка</option><option value="restricted">Ограниченный доступ</option></select>
 </>:<>
 <select className={field} value={text(draft.card.providerType)} onChange={e=>patch('providerType',e.target.value)}><option value="salon">Организация / салон / бассейн</option><option value="private">Частный специалист</option></select>
 {wellnessFields.map(([k,label])=>edit(k,label,k==='description'?5000:k==='services'?2000:k==='district'?100:1800))}
 <fieldset className="min-w-0 rounded-xl border border-slate-700 p-3"><legend className="max-w-full text-sm">Категории восстановления</legend>{recoveryKinds.map(k=><label key={k} className="flex items-center gap-2 min-h-9"><input type="checkbox" checked={parseRecoveryKinds(draft.card.recoveryKinds).includes(k)} onChange={e=>{const old=parseRecoveryKinds(draft.card.recoveryKinds);const next=e.target.checked?[...old,k]:old.filter(x=>x!==k);if(next.length)patch('recoveryKinds',next);}}/>{recoveryLabels[k]}</label>)}</fieldset>
 {draft.card.providerType==='salon'&&<div className="grid grid-cols-2 gap-2"><label className="text-xs">Широта<input className={field} inputMode="decimal" value={lat} onChange={e=>setLat(e.target.value)}/></label><label className="text-xs">Долгота<input className={field} inputMode="decimal" value={lng} onChange={e=>setLng(e.target.value)}/></label></div>}
 {edit('photoNote','Пометка о фотографиях (если тематические, а не самого места)',300)}
 {parseRecoveryKinds(draft.card.recoveryKinds).includes('hyperbaric')&&<div className="rounded-xl border border-amber-300/40 p-3 space-y-2"><h4 className="font-bold">Лицензия медицинского центра</h4><p className="text-xs">Публиковать только после проверки лицензии и наличия услуги в официальных источниках.</p>{([['number','Номер лицензии'],['url','Источник лицензии (HTTPS)'],['checkedAt','Дата проверки лицензии (ГГГГ-ММ-ДД)']] as const).map(([key,label])=><label key={key} className="block text-xs">{label}<input className={field} value={text(medical?.[key])} onChange={e=>patchMedical(key,e.target.value)}/></label>)}<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={medical?.verified===true} onChange={e=>patchMedical('verified',e.target.checked)}/>Проверил лицензию, адрес и наличие медицинской услуги</label></div>}
 <div className="rounded-xl border border-slate-700 p-3 space-y-2"><h4 className="font-bold">Внешний рейтинг и источники</h4>
 {!research?<button type="button" className="sb-profile-outline" onClick={()=>patch('research',{rating:null,reviewCount:null,reviewCountKind:'ratings',checkedAt:'',reviewUrl:'',officialUrl:'',photoSourceUrl:''})}>Добавить подтверждённый рейтинг</button>:<>
 <div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><label className="text-xs">Оценка от 0 до 5<input type="number" min={0} max={5} step="0.1" className={field} value={typeof research.rating==='number'?research.rating:''} onChange={e=>patchResearch('rating',e.target.value===''?null:Number(e.target.value))}/></label><label className="text-xs">Количество оценок / отзывов<input type="number" min={0} step="1" className={field} value={typeof research.reviewCount==='number'?research.reviewCount:''} onChange={e=>patchResearch('reviewCount',e.target.value===''?null:Number(e.target.value))}/></label></div>
 <label className="text-xs">Что считает источник<select className={field} value={text(research.reviewCountKind)||'reviews'} onChange={e=>patchResearch('reviewCountKind',e.target.value)}><option value="ratings">Оценки</option><option value="reviews">Отзывы</option></select></label>
 {editResearch('reviewUrl','Ссылка на рейтинг (HTTPS)',1800)}{editResearch('checkedAt','Дата проверки рейтинга (ГГГГ-ММ-ДД)',10)}{editResearch('officialUrl','Официальный источник услуг (HTTPS)',1800)}{editResearch('priceSourceUrl','Источник цены (HTTPS)',1800)}{editResearch('priceCheckedAt','Дата проверки цены (ГГГГ-ММ-ДД)',10)}{editResearch('photoSourceUrl','Источник фотографии (HTTPS)',1800)}
 <button type="button" className="sb-profile-outline" onClick={()=>patch('research',null)}>Убрать неподтверждённый рейтинг</button></>}
 </div>
 <label className="block text-xs">Медиа: image HTTPS-ссылка или локальный путь, video HTTPS-ссылка — по одному на строку<textarea rows={4} className={field} value={multiline.media} onChange={e=>{setMultiline(v=>({...v,media:e.target.value}));patch('media',parseMedia(e.target.value));}}/></label>
 </>}
 {draft.subjectType!=='massage'&&<div className="rounded-xl border border-slate-700 p-3 space-y-2"><h4 className="font-bold">Внешний рейтинг</h4><div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><label className="text-xs">Оценка от 0 до 5<input type="number" min={0} max={5} step="0.1" className={field} value={typeof draft.card.rating==='number'?draft.card.rating:''} onChange={e=>patch('rating',e.target.value===''?undefined:Number(e.target.value))}/></label><label className="text-xs">Количество оценок<input type="number" min={0} step={1} className={field} value={typeof draft.card.reviews==='number'?draft.card.reviews:''} onChange={e=>patch('reviews',e.target.value===''?undefined:Number(e.target.value))}/></label></div>{edit('ratingSource','Источник рейтинга (HTTPS)',1800)}</div>}
 <CatalogPhotoEditor source={source} photos={photos} busy={busy} capacity={8-videos.length} onChange={galleryChange} onUpload={uploadPhoto}/><label className="flex gap-2"><input type="checkbox" checked={draft.card.isPublished===true} onChange={e=>patch('isPublished',e.target.checked)}/>Опубликовать</label>
 {draft.subjectType==='massage'&&draft.card.providerType==='private'&&draft.card.isPublished===true&&<label className="flex gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>Подтверждаю наличие согласия специалиста на публикацию данных.</label>}</fieldset>
 {dirty&&<p className="text-xs text-amber-300">Есть несохранённые изменения</p>}{conflict&&<p className="text-xs">Сохранение заблокировано до повторного открытия актуальной карточки. Черновик можно скопировать вручную.</p>}<div className="flex gap-2"><button className="sb-elite-action" disabled={busy||conflict} onClick={save}>Сохранить</button><button className="sb-profile-outline" disabled={busy} onClick={closeDraft}>Закрыть</button></div></div>}
 {page?.items.length===0&&<p>Карточек нет.</p>}
 {page?.items.map(p=><article key={p.subjectId} className="rounded-xl border border-slate-700 p-3 space-y-1"><strong>{text(p.card.name)}</strong><p className="text-sm">{text(p.card.address)}</p><p className="text-sm">{text(p.card.priceText)||'Цена не указана'}</p><p className="text-xs">{p.archived?'Архив':p.published?'Опубликована':'Черновик'} · версия {p.revision}</p><div className="flex gap-2"><button className="sb-profile-outline" disabled={busy||!!draft} onClick={()=>open({...p,card:{...p.card,isPublished:p.published}})}>Редактировать</button>{!p.archived&&<button className="sb-profile-outline" disabled={busy||!!draft} onClick={()=>archive(p)}>В архив</button>}</div></article>)}
 <div className="flex gap-2">{after&&<button className="sb-profile-outline" disabled={busy||!!draft} onClick={()=>setAfter(null)}>В начало</button>}{page?.nextCursor&&<button className="sb-profile-outline" disabled={busy||!!draft} onClick={()=>setAfter(page.nextCursor)}>Следующая страница</button>}</div>
 </section>;
}
