import {stageImage} from './deviceTestImage';
import {useEffect,useRef,useState} from 'react';
import {Handshake,Tag,Gift,ExternalLink,Award,Play} from 'lucide-react';
import type {RussianModules} from '../services/russianModules';
import {chooseVisibleCampaignVideo} from './campaignVideoVisibility';
import {useStageVisibleRefresh} from './useStageVisibleRefresh';
type Offer={id:string;name:string;offerTitle:string;description:string;promoCode:string;ctaLabel:string;ctaUrl:string;coverUrl:string;logoUrl:string;isAdvertising:boolean;advertiserName:string;erid:string;isFoundingPartner:boolean;videoAssetId:string|null;videoEndsAt:string|null};
function CampaignVideoPlayer({modules,item,onClose}:{modules:RussianModules;item:Offer;onClose:()=>void}){
 const [url,setUrl]=useState(''),[error,setError]=useState(false);
 const player=useRef<HTMLVideoElement|null>(null);
 useEffect(()=>{const c=new AbortController();let objectUrl='';setUrl('');setError(false);if(item.videoAssetId)modules.partners.readVideo(item.id,item.videoAssetId,c.signal).then(blob=>{if(!c.signal.aborted){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);}}).catch(()=>{if(!c.signal.aborted)setError(true);});return()=>{c.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};},[modules,item.id,item.videoAssetId]);
 useEffect(()=>{const v=player.current;if(v&&url){v.muted=true;void v.play().catch(()=>{});}return()=>{if(v){v.pause();v.removeAttribute('src');v.load();}};},[url]);
 return <div className="absolute inset-0 bg-black">{error?<div className="grid h-full place-items-center text-xs text-white">Видео недоступно</div>:url?<video key={url} ref={player} src={url} autoPlay muted loop controls playsInline preload="metadata" className="h-full w-full object-contain"/>:<div role="status" className="grid h-full place-items-center text-xs text-white">Загрузка видео…</div>}<button className="absolute right-2 top-2 z-10 rounded-lg bg-black/80 px-2 py-1 text-xs text-white" onClick={onClose}>Закрыть видео</button></div>;
}
export function StageFeedPartners({modules}:{modules:RussianModules}){
 const [items,setItems]=useState<Offer[]>([]),[playing,setPlaying]=useState<string|null>(null);
 const [manual,setManual]=useState<string|null>(null),[suppressed,setSuppressed]=useState<string[]>([]);
 const [ratios,setRatios]=useState<Record<string,number>>({}),[visible,setVisible]=useState(()=>typeof document!=='undefined'&&!document.hidden),[clock,setClock]=useState(Date.now);
 const container=useRef<HTMLDivElement|null>(null);
 async function refresh(s:AbortSignal){try{const r=await modules.partners.list(s);if(!s.aborted)setItems(r.visible?r.partners:[]);}catch{if(!s.aborted)setItems([]);}}
 useEffect(()=>{const c=new AbortController();setItems([]);setPlaying(null);setManual(null);setSuppressed([]);setRatios({});void refresh(c.signal);return()=>c.abort();},[modules]);
 useStageVisibleRefresh(true,modules.scopeKey+':partners',60000,refresh);
 useEffect(()=>{const change=()=>setVisible(!document.hidden);document.addEventListener('visibilitychange',change);return()=>document.removeEventListener('visibilitychange',change);},[]);
 const videoKey=items.filter(i=>i.videoAssetId).map(i=>i.id+':'+i.videoAssetId).join('|');
 useEffect(()=>{setRatios({});if(!container.current||typeof IntersectionObserver==='undefined')return;
  const observer=new IntersectionObserver(entries=>setRatios(old=>{const next={...old};for(const entry of entries){const id=(entry.target as HTMLElement).dataset.campaignVideo;if(id)next[id]=entry.isIntersecting?entry.intersectionRatio:0;}return next;}),{threshold:[0,0.25,0.6,0.85,1]});
  container.current.querySelectorAll('[data-campaign-video]').forEach(node=>observer.observe(node));return()=>observer.disconnect();
 },[videoKey]);
 useEffect(()=>{const deadlines=items.map(i=>Date.parse(i.videoEndsAt??'')).filter(n=>Number.isFinite(n)&&n>Date.now());if(!deadlines.length)return;const t=setTimeout(()=>setClock(Date.now()),Math.min(2147483647,Math.max(1,Math.min(...deadlines)-Date.now()+5)));return()=>clearTimeout(t);},[items,clock]);
 useEffect(()=>{
  const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  const candidates=items.filter(i=>i.videoAssetId&&!suppressed.includes(i.id)).map(i=>({id:i.id,ratio:ratios[i.id]??0,endsAt:Date.parse(i.videoEndsAt??'')}));
  setPlaying(old=>{const chosen=manual&&visible&&items.some(i=>i.id===manual&&i.videoAssetId&&Date.parse(i.videoEndsAt??'')>Date.now())&&(typeof IntersectionObserver==='undefined'||(ratios[manual]??0)>=0.25)?manual:null;return chosen??chooseVisibleCampaignVideo(candidates,old,Date.now(),visible&&!reduced);});
 },[items,ratios,manual,suppressed,visible,clock]);
 if(!items.length)return null;
 return <section className="sb-partner-placement sb-partner-placement-feed" aria-label="Наши партнёры"><div className="sb-partner-heading"><div><p><Handshake size={15}/>Наши партнёры</p><small>Специальные предложения спортивного сообщества</small></div><span>PARTNERS</span></div><div ref={container} className="sb-partner-cards">{items.map(item=><article key={item.id} className="sb-partner-offer"><div className="sb-partner-media" data-campaign-video={item.videoAssetId?item.id:undefined}>{item.coverUrl?<img src={stageImage(item.coverUrl)} alt={item.name} loading="lazy" decoding="async" className="h-full w-full object-cover"/>:<div className="flex h-full items-center justify-center"><Handshake className="h-12 w-12 opacity-50"/></div>}{playing===item.id&&item.videoAssetId&&<CampaignVideoPlayer key={item.id+':'+item.videoAssetId} modules={modules} item={item} onClose={()=>{setManual(null);setSuppressed(old=>[...old,item.id]);setPlaying(null);}}/>}<div className="pointer-events-none absolute left-3 top-3 flex max-w-[calc(100%-24px)] items-center gap-2"><div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/15 bg-slate-950/90">{item.logoUrl?<img src={stageImage(item.logoUrl)} alt="" className="h-full w-full object-cover"/>:<Handshake className="h-5 w-5 text-emerald-400"/>}</div><div className="min-w-0 rounded-xl bg-black/80 px-2.5 py-1.5 text-white"><p className="text-[10px] font-bold">SB78 PARTNERS</p><p className="truncate text-xs font-black">{item.name}</p></div></div></div><div className="sb-partner-body">{item.isAdvertising&&<div className="sb-partner-ad"><b>Реклама</b> · {item.advertiserName}<span>erid: {item.erid}</span></div>}{item.isFoundingPartner&&<span className="sb-founding-badge"><Award size={13}/> Партнёр-основатель</span>}<h3>{item.offerTitle}</h3><p className="sb-partner-description">{item.description}</p>{item.videoAssetId&&playing!==item.id&&Date.parse(item.videoEndsAt??'')>clock&&<button className="sb-profile-outline flex items-center gap-2" onClick={()=>{setSuppressed(old=>old.filter(id=>id!==item.id));setManual(item.id);}}><Play size={16}/>Смотреть видео</button>}{item.promoCode&&<div className="sb-partner-code"><Tag size={15}/><span>Промокод</span><strong>{item.promoCode}</strong></div>}{item.ctaUrl&&<a className="sb-partner-cta" href={item.ctaUrl} target="_blank" rel="noopener noreferrer"><Gift size={16}/>{item.ctaLabel||'Подробнее'}<ExternalLink size={14}/></a>}</div></article>)}</div></section>;
}
