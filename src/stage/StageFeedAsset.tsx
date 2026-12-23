import {useEffect,useRef,useState} from 'react';
import {ImageOff,LoaderCircle,Play} from 'lucide-react';
import type {RussianModules} from '../services/russianModules';
import './StageFeedAsset.css';

export function StageFeedAsset({modules,id,video,expiresAt}:{modules:RussianModules;id:string;video:boolean;expiresAt?:string}){
 const host=useRef<HTMLDivElement>(null);
 const [url,setUrl]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(false),[requested,setRequested]=useState(0),[expired,setExpired]=useState(false);
 // Photos are part of the feed, not a separate user action. Wait until near the
 // viewport so a long feed doesn't issue all its authenticated reads at once.
 // Video downloads remain deliberate; no unsolicited large clip downloads.
 useEffect(()=>{
  if(video||requested)return;
  const element=host.current;
  if(!element||typeof IntersectionObserver==='undefined'){setRequested(1);return;}
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();setRequested(1);}
  },{rootMargin:'320px 0px'});
  observer.observe(element);
  return()=>observer.disconnect();
 },[video,requested]);
 useEffect(()=>{
  if(!requested)return;
  let live=true,owned='',timer:ReturnType<typeof setTimeout>|undefined;
  const controller=new AbortController();
  setLoading(true);setError('');setUrl('');setExpired(false);
  const deadline=expiresAt?Date.parse(expiresAt):Infinity;
  function expire(){
   if(!live)return;live=false;controller.abort();
   if(owned){URL.revokeObjectURL(owned);owned='';}
   setUrl('');setLoading(false);setExpired(true);
  }
  function schedule(){
   if(!Number.isFinite(deadline))return;
   const remaining=deadline-Date.now();
   if(remaining<=0){expire();return;}
   // Browser timers have a signed 32-bit upper limit; re-check, not expire early.
   timer=setTimeout(schedule,Math.min(remaining,2147483647));
  }
  schedule();
  if(live)void (video?modules.images.readVideo(id,controller.signal):modules.images.read(id,controller.signal))
   .then(blob=>{if(live){owned=URL.createObjectURL(blob);setUrl(owned);}})
   .catch(()=>{if(live)setError(video?'Не удалось загрузить видео.':'Не удалось загрузить фото.');})
   .finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;controller.abort();clearTimeout(timer);if(owned)URL.revokeObjectURL(owned);};
 },[modules,id,video,requested,expiresAt]);
 const failedDecode=()=>{setUrl('');setError(video?'Не удалось открыть видео.':'Не удалось открыть фото.');};
 return <div ref={host} className="stage-feed-asset" aria-busy={loading}>
  {url?(video?<video controls playsInline preload="none" src={url} onError={failedDecode}/>:<img className="post-image" src={url} alt="Фото публикации" decoding="async" onError={failedDecode}/>):
   <div className="stage-feed-asset-status">
    {expired?<p role="status">Срок хранения истёк.</p>:error?<><ImageOff size={25} aria-hidden/><p role="status">{error}</p><button type="button" onClick={()=>setRequested(n=>n+1)}>Повторить загрузку</button></>:video&&!requested?<button type="button" onClick={()=>setRequested(1)}><Play size={18} aria-hidden/>Загрузить видео</button>:<><LoaderCircle size={25} aria-hidden className="stage-feed-asset-spinner"/><p role="status">{video?'Загрузка видео…':'Загрузка фото…'}</p></>}
   </div>}
 </div>;
}
