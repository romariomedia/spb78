import {ArrowUpRight, MapPin, Phone} from 'lucide-react';

type ContactTarget='phone'|'directions'|'website';
function httpsUrl(value?:string){
 if(!value)return '';
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}
}
function telephone(value?:string){
 const cleaned=(value??'').replace(/[^+\d]/g,'').replace(/^8(?=\d{10}$)/,'+7');
 return /^\+?\d{5,15}$/.test(cleaned)?'tel:'+cleaned:'';
}
/** No automatic browser navigation, external tracking parameters or synthetic contact details. */
export function CatalogContacts({phone,mapUrl,website,onContact}:{phone?:string;mapUrl?:string;website?:string;onContact?:(target:ContactTarget)=>void}){
 const tel=telephone(phone), map=httpsUrl(mapUrl), site=httpsUrl(website);
 return <div className="sb-catalog-contacts" aria-label="Контакты">
  <div className="sb-catalog-contact-grid grid grid-cols-2 gap-2">
   {tel&&<a className="sb-catalog-contact sb-catalog-contact-primary min-h-12 rounded-2xl bg-emerald-500 text-slate-950 font-black flex items-center justify-center" href={tel} onClick={()=>onContact?.('phone')}><Phone size={18}/><span>Позвонить</span></a>}
   {map&&<a className="sb-catalog-contact min-h-12 rounded-2xl border border-slate-700 flex items-center justify-center" href={map} target="_blank" rel="noopener noreferrer" onClick={()=>onContact?.('directions')}><MapPin size={18}/><span>На карте</span></a>}
   {site&&<a className="sb-catalog-contact sb-catalog-contact-site min-h-12 rounded-2xl border border-slate-700 flex items-center justify-center" href={site} target="_blank" rel="noopener noreferrer" onClick={()=>onContact?.('website')}><ArrowUpRight size={18}/><span>Официальный сайт</span></a>}
  </div>
  {tel&&<p className="sb-catalog-phone">{phone}</p>}
 </div>;
}
export function CatalogDescription({title,description}:{title:string;description:string}){
 // Preserve the source text; a short first sentence provides the editorial lead.
 const paragraphs=description.trim().split(/\n+/).filter(Boolean);
 const first=paragraphs.shift()??'';
 const boundary=first.search(/[.!?](?=\s+\p{Lu})/u);
 const lead=boundary>=0?first.slice(0,boundary+1):first;
 const rest=boundary>=0?first.slice(boundary+1).trim():'';
 return <section className="sb-catalog-story">
  <h4>{title}</h4>
  <p className="sb-catalog-lead">{lead}</p>
  {[rest,...paragraphs].filter(Boolean).map((p,i)=><p key={i} className="sb-catalog-story-body">{p}</p>)}
 </section>;
}
