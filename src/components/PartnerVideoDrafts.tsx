import {useEffect,useRef,useState} from 'react';
import {Video,Play,Upload,X} from 'lucide-react';
import type {PartnerCard,PartnerVideoDraft,RussianBusinessClient} from '../services/russianBusiness';
import {RussianClientError} from '../services/russianSessionTransport';
export function PartnerVideoDrafts({source,row,active,disabled,publicationEnabled=false,attachedIds=[],onAttachmentsChange,onBusyChange}:{source:RussianBusinessClient;row:PartnerCard;active:boolean;disabled:boolean;publicationEnabled?:boolean;attachedIds?:string[];onAttachmentsChange?:(ids:string[])=>void;onBusyChange?:(busy:boolean)=>void}){
 const [items,setItems]=useState<PartnerVideoDraft[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[selected,setSelected]=useState<string|null>(null),[src,setSrc]=useState(''),[rev,setRev]=useState(0);
 useEffect(()=>{onBusyChange?.(busy);return()=>onBusyChange?.(false);},[busy,onBusyChange]);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 useEffect(()=>{if(!active)return;const c=new AbortController();setLoading(true);setError('');source.listCardVideos(row,c.signal).then(r=>{if(!c.signal.aborted)setItems(r);}).catch(()=>{if(!c.signal.aborted)setError('Не удалось загрузить список видео.');}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();},[source,row,active,rev]);
 useEffect(()=>{setSrc('');if(!active||!selected)return;const c=new AbortController();let objectUrl='';source.previewCardVideo(row,selected,c.signal).then(blob=>{if(!c.signal.aborted){objectUrl=URL.createObjectURL(blob);setSrc(objectUrl);}}).catch(()=>{if(!c.signal.aborted){setError('Не удалось открыть видео. Повторите попытку.');setSelected(null);}});return()=>{c.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};},[source,row,active,selected]);
 useEffect(()=>{if(!active)setSelected(null);},[active]);
 async function upload(file:File){
  const c=life.current;if(!c||lock.current||!active||disabled)return;
  if(file.type!=='video/mp4'||!file.size||file.size>25*1024*1024){setError('Выберите MP4 до 25 МБ.');return;}
  lock.current=true;setBusy(true);setError('');setSelected(null);
  try{const item=await source.uploadCardVideo(row,file,c.signal);if(!c.signal.aborted)setItems(prev=>[item,...prev.filter(x=>x.id!==item.id)].slice(0,3));}
  catch(e){if(!c.signal.aborted)setError(e instanceof RussianClientError&&e.code==='MEDIA_VIDEO_DURATION'?'Продолжительность видео не должна превышать 30 секунд.':e instanceof RussianClientError&&e.code==='MEDIA_QUOTA_EXCEEDED'?'Лимит видеочерновиков исчерпан.':'Не удалось обработать видео. Обновите список перед повтором.');}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 return <section className="sb-business-video-section"><div className="sb-business-heading"><h4>{publicationEnabled?'Видео карточки':'Видеочерновики'}</h4><small>{items.length}/3</small></div><p className="sb-business-muted">MP4 · до 30 секунд · до 25 МБ. {publicationEnabled?'Выберите до трёх видео для карточки. Изменения применяются после сохранения.':'Видео хранится отдельно и пока не публикуется в карточке.'}</p>
 {error&&<p role="alert">{error}</p>}{loading&&<p role="status">Загружаем список…</p>}{busy&&<p role="status" className="sb-business-muted">Загрузка и обработка видео…</p>}
 {items.map((item,i)=><div key={item.id} className="sb-business-video-row"><Video size={24}/><div><strong>Видео {i+1}</strong><small>{(item.bytes/1024/1024).toFixed(2)} МБ · {attachedIds.includes(item.id)?'в карточке':'черновик'}</small></div><button className="sb-business-icon" aria-label={'Предпросмотр видео '+(i+1)} disabled={busy||disabled} onClick={()=>{setError('');setSelected(item.id);}}><Play size={18}/></button>{publicationEnabled&&<button className="sb-profile-outline" disabled={busy||disabled||!attachedIds.includes(item.id)&&attachedIds.length>=3} aria-pressed={attachedIds.includes(item.id)} onClick={()=>onAttachmentsChange?.(attachedIds.includes(item.id)?attachedIds.filter(x=>x!==item.id):[...attachedIds,item.id])}>{attachedIds.includes(item.id)?'Убрать':'Прикрепить'}</button>}</div>)}
 {selected&&<div className="sb-business-video-player"><div className="sb-business-heading"><strong>Предпросмотр</strong><button className="sb-business-icon" aria-label="Закрыть видео" onClick={()=>setSelected(null)}><X size={18}/></button></div>{src?<video src={src} controls playsInline preload="metadata"/>:<p role="status">Загружаем видео…</p>}</div>}
 {!loading&&items.length<3&&<label className="sb-business-upload"><Upload size={23}/><strong>Добавить видео</strong><small>Из галереи</small><input type="file" accept="video/mp4" className="sb-business-file-input" disabled={busy||disabled} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void upload(file);}}/></label>}
 <button className="sb-business-link" disabled={busy||loading} onClick={()=>setRev(n=>n+1)}>Обновить видеочерновики</button></section>;
}
