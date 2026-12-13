import {reportCampaignMetric} from '../services/partnerBusiness';
import {useEffect,useRef,useState} from 'react';
import {Award,ExternalLink,Gift,Handshake,Tag} from 'lucide-react';
import {loadFeedPartners,FeedPartner} from '../services/partners';
import {cldUrl,videoPoster} from '../services/cloudinary';
import type {PartnerPlacement} from '../../shared/partner-placements.js';

const copy:Record<PartnerPlacement,{title:string;subtitle:string}>={feed:{title:'Наши партнёры',subtitle:'Специальные предложения спортивного сообщества'},home:{title:'Предложение партнёра',subtitle:'Для участников SportBuddy78'},city:{title:'Спортивные предложения',subtitle:'Акции и скидки партнёров города'}};
export function FoundingPartnerBadge(){
 return <span className="sb-founding-badge"><Award size={13} aria-hidden="true"/> Партнёр-основатель</span>;
}
export function PartnerOffer({item,placement}:{item:FeedPartner;placement:PartnerPlacement}){
 const media=item.mediaUrl||item.coverUrl;
 return <article data-campaign={item.isBusinessCampaign?item.id:undefined} className="sb-partner-offer">
  <div className="sb-partner-media">
   {item.mediaType==='video'&&item.mediaUrl?<video src={item.mediaUrl} poster={videoPoster(item.mediaUrl,720)} controls playsInline preload="metadata" className="h-full w-full object-cover"/>:media?<img src={cldUrl(media,{width:900,crop:'fill',quality:'auto:good'})||media} alt={item.name} loading="lazy" decoding="async" className="h-full w-full object-cover"/>:<div className="flex h-full items-center justify-center"><Handshake className="h-12 w-12 opacity-50"/></div>}
   <div className="pointer-events-none absolute left-3 top-3 flex max-w-[calc(100%-24px)] items-center gap-2">
    <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/15 bg-slate-950/90">{item.logoUrl?<img src={cldUrl(item.logoUrl,{width:120,height:120,crop:'fill'})} alt="" className="h-full w-full object-cover"/>:<Handshake className="h-5 w-5 text-emerald-400"/>}</div>
    <div className="min-w-0 rounded-xl bg-black/80 px-2.5 py-1.5 text-white"><p className="text-[10px] font-bold">SB78 PARTNERS</p><p className="truncate text-xs font-black">{item.name}</p></div>
   </div>
  </div>
  <div className="sb-partner-body">
   {item.isAdvertising&&<div className="sb-partner-ad"><b>Реклама</b>{item.advertiserName?' · '+item.advertiserName:''}{item.erid&&<span>erid: {item.erid}</span>}</div>}
   {item.isFoundingPartner&&<FoundingPartnerBadge/>}
   <h3>{item.offerTitle}</h3><p className="sb-partner-description">{item.description}</p>
   {item.promoCode&&<div className="sb-partner-code"><Tag size={15} aria-hidden="true"/><span>Промокод</span><strong>{item.promoCode}</strong></div>}
   {item.ctaUrl&&<button type="button" className="sb-partner-cta" onClick={()=>{window.open(item.ctaUrl,'_blank','noopener,noreferrer');if(item.isBusinessCampaign)reportCampaignMetric(item.id,'click',placement);}}><Gift size={16} aria-hidden="true"/>{item.ctaLabel||'Подробнее'}<ExternalLink size={14} aria-hidden="true"/></button>}
  </div>
 </article>;
}
export function PartnerFeedSection({placement='feed'}:{placement?:PartnerPlacement}){
 const [visible,setVisible]=useState(false),[items,setItems]=useState<FeedPartner[]>([]);
 useEffect(()=>{
  let alive=true,loading=false;
  setVisible(false);setItems([]);
  const refresh=async()=>{
   if(loading||document.visibilityState==='hidden')return;loading=true;
   try{const value=await loadFeedPartners(placement);if(alive){setVisible(value.visible);setItems(value.partners);}}
   catch{if(alive){setVisible(false);setItems([]);}}finally{loading=false;}
  };
  void refresh();const timer=setInterval(()=>void refresh(),60_000);
  document.addEventListener('visibilitychange',refresh);
  return()=>{alive=false;clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};
 },[placement]);
 const cards=useRef<HTMLDivElement>(null),seen=useRef(new Set<string>());
 useEffect(()=>{
  if(!cards.current||!visible||typeof IntersectionObserver==='undefined')return;
  const observer=new IntersectionObserver(entries=>{for(const entry of entries){
   const id=(entry.target as HTMLElement).dataset.campaign;if(!id||!entry.isIntersecting||entry.intersectionRatio<0.5||document.visibilityState==='hidden')continue;
   const key=id+':'+new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   if(!seen.current.has(key)){seen.current.add(key);reportCampaignMetric(id,'view',placement);}
  }},{threshold:0.5});
  cards.current.querySelectorAll('[data-campaign]').forEach(node=>observer.observe(node));return()=>observer.disconnect();
 },[items,visible,placement]);
 if(!visible||!items.length)return null;
 return <section className={`sb-partner-placement sb-partner-placement-${placement}`} aria-label={copy[placement].title}>
  <div className="sb-partner-heading"><div><p><Handshake size={15} aria-hidden="true"/>{copy[placement].title}</p><small>{copy[placement].subtitle}</small></div><span>PARTNERS</span></div>
  <div ref={cards} className="sb-partner-cards">{items.map(item=><PartnerOffer key={item.id} item={item} placement={placement}/>)}</div>
 </section>;
}
