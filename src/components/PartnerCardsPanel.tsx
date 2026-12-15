import {useEffect,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,Eye,Image,Trash2,Upload} from 'lucide-react';
import type {PartnerCard,RussianBusinessClient} from '../services/russianBusiness';
type Media={type:'image'|'video';url:string};
const fields={venue:[['name','Название',160],['description','Описание',3000],['priceText','Стоимость услуг',180],['phone','Телефон',80],['hours','График работы',180],['website','Сайт',1800]],massage:[['name','Название',100],['description','Описание',5000],['services','Услуги',2000],['priceText','Стоимость услуг',1500],['phone','Телефон',40],['hours','График работы',300],['bookingUrl','Ссылка на запись',1800]]} as const;
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
const text=(v:unknown)=>typeof v==='string'?v:'';
function mediaFor(row:PartnerCard):Media[]{
 if(row.subjectType==='venue')return Array.isArray(row.card.photos)?row.card.photos.filter((v):v is string=>typeof v==='string').map(url=>({type:'image',url})):[];
 return Array.isArray(row.card.media)?row.card.media.filter((m):m is Media=>!!m&&(m.type==='image'||m.type==='video')&&typeof m.url==='string'):[];
}
const safeLocal=(url:string)=>/^\/(?:venues|venue-covers|media\/massage|leisure|catalog-photos)\/[a-zA-Z0-9_/-]+\.(?:webp|jpe?g|png)$/i.test(url)&&!url.includes('//');
const day=(v:string)=>new Date(v).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'});
function PartnerPhoto({source,row,url,cover=false}:{source:RussianBusinessClient;row:PartnerCard;url:string;cover?:boolean}){
 const [src,setSrc]=useState(''),[failed,setFailed]=useState(false);
 useEffect(()=>{const c=new AbortController();let owned='';setSrc('');setFailed(false);
  const asset=/^\\/catalog-photos\\/asset-([a-f0-9]{64})\\.webp$/.exec(url)?.[1];
  if(asset&&row.editable){source.previewCardPhoto(row,asset,c.signal).then(blob=>{if(!c.signal.aborted){owned=URL.createObjectURL(blob);setSrc(owned);}}).catch(()=>{if(!c.signal.aborted&&safeLocal(url))setSrc(url);});}
  else if(safeLocal(url))setSrc(url);
  return()=>{c.abort();if(owned)URL.revokeObjectURL(owned);};
 },[source,row,url]);
 return src&&!failed?<img className="h-full w-full object-cover" src={src} alt={cover?'Обложка':''} onError={()=>setFailed(true)}/>:<Image size={cover?32:20}/>;
}
export function PartnerCardsPanel({source}:{source:RussianBusinessClient}){
 const [data,setData]=useState<Awaited<ReturnType<RussianBusinessClient['cards']>>|null>(null),[row,setRow]=useState<PartnerCard|null>(null),[draft,setDraft]=useState<Record<string,string>>({}),[media,setMedia]=useState<Media[]>([]),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[preview,setPreview]=useState(false),[rev,setRev]=useState(0),[uploadStatus,setUploadStatus]=useState('');
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 useEffect(()=>{const c=new AbortController();setLoading(true);setError('');source.cards(c.signal).then(r=>{if(!c.signal.aborted)setData(r);}).catch(()=>{if(!c.signal.aborted)setError('Не удалось загрузить карточки. Возможно, самостоятельное редактирование пока не подключено.');}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();},[source,rev]);
 function open(item:PartnerCard){setRow(item);setDraft(Object.fromEntries(fields[item.subjectType].map(([key])=>[key,text(item.card[key])])));setMedia(mediaFor(item));setPreview(false);setError('');setNotice('');}
 async function upload(files:File[]){
  const c=life.current;if(!c||!row?.editable||lock.current||!files.length)return;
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
  finally{lock.current=false;if(!c.signal.aborted){setBusy(false);setUploadStatus('');}}
 }
 function move(i:number,step:number){setMedia(prev=>{const next=[...prev],j=i+step;if(j<0||j>=next.length)return prev;[next[i],next[j]]=[next[j]!,next[i]!];return next;});}
 async function save(published:boolean){
  const c=life.current;if(!c||!row?.editable||lock.current)return;
  if(!draft.name?.trim()){setError('Укажите название карточки.');return;}
  if(published&&row.subjectType==='massage'&&((draft.description??'').trim().length<10||!draft.priceText?.trim()||!draft.bookingUrl?.trim())){setError('Для публикации заполните описание, стоимость и ссылку на запись.');return;}
  lock.current=true;setBusy(true);setError('');setNotice('');
  try{
   const changes:Record<string,unknown>={};for(const [k] of fields[row.subjectType])if(draft[k]!==text(row.card[k]))changes[k]=draft[k]??'';
   if(JSON.stringify(media)!==JSON.stringify(mediaFor(row)))changes[row.subjectType==='venue'?'photos':'media']=row.subjectType==='venue'?media.map(m=>m.url):media;
   const next=await source.saveCard(row,changes,published,c.signal);
   if(!c.signal.aborted){setData(prev=>prev?{...prev,items:prev.items.map(x=>x.subjectType===next.subjectType&&x.subjectId===next.subjectId?next:x)}:prev);open(next);setNotice(published?'Карточка сохранена и опубликована.':'Карточка сохранена без публикации.');}
  }catch{if(!c.signal.aborted)setError('Не удалось сохранить карточку. Черновик остался в редакторе. Если карточка изменилась на другом устройстве, обновите список перед повторной попыткой.');}finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 return <div className="space-y-3"><header className="flex items-center justify-between"><h4 className="font-bold">Мои карточки</h4><button className="sb-profile-outline" disabled={busy||loading} onClick={()=>{setRow(null);setRev(x=>x+1);}}>Обновить</button></header>
 {data&&<div className="rounded-2xl border border-lime-400/30 p-3"><p className="text-sm font-bold">{data.pilotActive?'Бесплатное базовое размещение активно':Date.now()<Date.parse(data.pilotFrom)?'Пилотный период ещё не начался':'Пилотный период завершён'}</p><p className="text-xs">С {day(data.pilotFrom)} по {day(new Date(Date.parse(data.pilotUntil)-1).toISOString())} включительно (МСК).</p><p className="text-xs text-slate-400">Рекламные интеграции согласовываются отдельно.</p></div>}
 {loading&&<p role="status">Загружаем карточки…</p>}{error&&<p role="alert" className="text-sm text-rose-300">{error}</p>}{notice&&<p role="status" className="text-sm text-lime-300">{notice}</p>}
 {data?.items.length===0&&<p className="text-sm">Нет привязанных карточек. Обратитесь к администратору SportBuddy78.</p>}
 {data?.items.map(x=><article key={x.subjectType+':'+x.subjectId} className="rounded-xl border border-slate-700 p-3 space-y-2"><strong>{text(x.card.name)}</strong><p className="text-xs">{x.subjectType==='venue'?'Спортивная площадка':'Wellness'} · {x.published?'Опубликована':'Черновик'} · {x.editable?'Можно редактировать':'Только просмотр'}</p><button className="sb-profile-outline" disabled={busy} onClick={()=>open(x)}>{x.editable?'Редактировать':'Посмотреть'}</button></article>)}
 {row&&<div className="rounded-2xl border border-slate-700 p-3 space-y-3"><div className="flex items-center justify-between gap-2"><h4 className="font-bold">{text(row.card.name)}</h4><button className="sb-profile-outline" disabled={busy} onClick={()=>setRow(null)}>Закрыть</button></div><button className="sb-profile-outline" onClick={()=>setPreview(x=>!x)}><Eye size={16}/> {preview?'К редактированию':'Предпросмотр'}</button>
 {preview?<article className="rounded-xl overflow-hidden border border-slate-700"><div className="aspect-video bg-slate-900 grid place-items-center">{media[0]?.type==='image'?<PartnerPhoto source={source} row={row} url={media[0].url} cover/>:<Image size={32}/>}</div><div className="p-3 space-y-2"><strong>{draft.name}</strong><p className="text-xs">{text(row.card.address)}</p><p className="whitespace-pre-wrap text-sm">{draft.description}</p><p className="font-bold">{draft.priceText}</p><p className="text-xs">{draft.services}</p><p className="text-xs">{draft.hours} {draft.phone}</p></div></article>:<><fieldset disabled={busy||!row.editable} className="space-y-2">{fields[row.subjectType].map(([k,label,max])=><label key={k} className="block text-xs">{label}{k==='description'||k==='services'?<textarea className={field} rows={4} maxLength={max} value={draft[k]??''} onChange={e=>setDraft(p=>({...p,[k]:e.target.value}))}/>:<input className={field} maxLength={max} value={draft[k]??''} onChange={e=>setDraft(p=>({...p,[k]:e.target.value}))}/>}</label>)}</fieldset><h5 className="font-bold">Медиа · {media.length}/8</h5><p className="text-xs text-slate-400">Первое изображение — обложка. JPEG, PNG, WebP до 10 МБ. Фотографии автоматически сжимаются.</p>{row.editable&&<label className="sb-profile-outline inline-flex items-center gap-2"><Upload size={16}/>Добавить фотографии<input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy||media.length>=8} onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value='';void upload(files);}}/></label>}{uploadStatus&&<p role="status" className="text-xs">{uploadStatus}</p>}{media.map((m,i)=><div key={m.type+':'+m.url+':'+i} className="flex items-center gap-2 rounded-xl border border-slate-700 p-2"><div className="w-16 h-12 shrink-0 rounded bg-slate-900 grid place-items-center overflow-hidden">{m.type==='image'?<PartnerPhoto source={source} row={row} url={m.url}/>:<Image size={20}/>}</div><span className="flex-1 text-xs">{i+1}. {m.type==='image'?'Фото':'Видео'}{i===0?' · обложка':''}</span>{i>0&&m.type==='image'&&<button className="text-xs" disabled={busy||!row.editable} onClick={()=>setMedia(p=>[p[i]!,...p.filter((_,j)=>j!==i)])}>Обложка</button>}<button aria-label="Выше" disabled={busy||!row.editable||i===0} onClick={()=>move(i,-1)}><ArrowUp size={18}/></button><button aria-label="Ниже" disabled={busy||!row.editable||i===media.length-1} onClick={()=>move(i,1)}><ArrowDown size={18}/></button><button aria-label="Убрать медиа" disabled={busy||!row.editable} onClick={()=>setMedia(p=>p.filter((_,j)=>j!==i))}><Trash2 size={18}/></button></div>)}</>}
 {row.editable&&<div className="flex flex-wrap gap-2"><button className="sb-profile-outline" disabled={busy} onClick={()=>{if(!row.published||window.confirm('Сохранить изменения и снять карточку с публикации?'))void save(false);}}>{row.published?'Снять с публикации':'Сохранить черновик'}</button><button className="sb-elite-action" disabled={busy} onClick={()=>void save(true)}>{busy?'Сохраняем…':row.published?'Сохранить изменения':'Опубликовать'}</button></div>}</div>}</div>;
}
