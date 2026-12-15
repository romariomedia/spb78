import {useEffect,useRef,useState} from 'react';
import {Play,Video,X} from 'lucide-react';
import type {PlaceCatalogSource} from '../services/russianPlaces';
export function PartnerCatalogVideo({source,type,subjectId,ids}:{source:PlaceCatalogSource;type:'venue'|'massage';subjectId:string;ids?:string[]}){
 const [selected,setSelected]=useState<string|null>(null),[src,setSrc]=useState(''),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 const player=useRef<HTMLVideoElement>(null),idsKey=JSON.stringify(ids??[]);
 const active=selected!==null&&!!ids?.includes(selected)&&!!source.readPartnerVideo;
 useEffect(()=>{
  setSelected(null);setError('');setSrc('');
 },[source,type,subjectId,idsKey]);
 useEffect(()=>{
  setSrc('');setError('');
  if(!active||!selected||!source.readPartnerVideo)return;
  const c=new AbortController();let owned='';
  source.readPartnerVideo(type,subjectId,selected,c.signal).then(blob=>{if(!c.signal.aborted){owned=URL.createObjectURL(blob);setSrc(owned);}}).catch(()=>{if(!c.signal.aborted)setError('Не удалось открыть видео. Оно могло стать недоступным.');});
  return()=>{c.abort();if(player.current){player.current.pause();player.current.removeAttribute('src');player.current.load();}if(owned)URL.revokeObjectURL(owned);};
 },[source,type,subjectId,selected,active,retry,idsKey]);
 useEffect(()=>{const hidden=()=>{if(document.hidden)setSelected(null);};document.addEventListener('visibilitychange',hidden);return()=>document.removeEventListener('visibilitychange',hidden);},[]);
 if(!source.readPartnerVideo||!ids?.length)return null;
 return <section className="space-y-2" aria-label="Видео карточки"><h4 className="flex items-center gap-2 font-bold"><Video size={18}/>Видео</h4>
 <div className="flex flex-wrap gap-2">{ids.map((id,i)=><button type="button" className="sb-profile-outline flex items-center gap-2" key={id} aria-pressed={selected===id} onClick={()=>{setSelected(id);setRetry(n=>n+1);}}><Play size={16}/>Видео {i+1}</button>)}</div>
 {active&&<div className="rounded-2xl border border-slate-700 p-2 space-y-2"><div className="flex items-center justify-between"><strong className="text-sm">Видео {ids.indexOf(selected!)+1}</strong><button className="sb-profile-outline" type="button" aria-label="Закрыть видео" onClick={()=>setSelected(null)}><X size={18}/></button></div>
 {error?<><p role="alert" className="text-sm text-rose-300">{error}</p><button className="sb-profile-outline" type="button" onClick={()=>setRetry(n=>n+1)}>Повторить</button></>:src?<video ref={player} src={src} controls playsInline preload="metadata" className="max-h-96 w-full rounded-xl bg-slate-950" onError={()=>setError('Не удалось воспроизвести видео.')}/>:<p role="status" className="text-sm">Загружаем видео…</p>}</div>}
 </section>;
}
