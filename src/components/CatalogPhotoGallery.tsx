import {CityArtworkCredit} from './CityArtworkCredit';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ChevronLeft,ChevronRight,ImageOff} from 'lucide-react';
import {stageImage} from '../stage/deviceTestImage';
import {catalogPhotos} from '../../shared/catalog-photos.js';
type Props={photos:readonly string[];title:string;fallback?:ReactNode;className?:string;localOnly?:boolean};
export function CatalogPhotoGallery({photos,title,fallback,className='h-[46vh] min-h-[260px] max-h-[430px]',localOnly=false}:Props){
 let all:string[]=[];try{all=catalogPhotos(photos);}catch{/* invalid editorial media is not rendered */}
 if(localOnly)all=all.filter(p=>p.startsWith('/'));
 const key=all.join('|'),[failed,setFailed]=useState<string[]>([]),[index,setIndex]=useState(0),start=useRef<{x:number;y:number}|null>(null);
 useEffect(()=>{setFailed([]);setIndex(0);},[key,title]);
 const available=all.filter(p=>!failed.includes(p)),n=available.length,i=index%n||0,src=available[i];
 const go=(delta:number)=>setIndex(old=>n?(old+delta+n)%n:0);
 if(!src)return <>{fallback??<div className={'grid place-items-center bg-slate-950 text-slate-400 '+className}><div className="text-center"><ImageOff className="mx-auto mb-2" size={30}/><p>Фото уточняются</p></div></div>}</>;
 return <><div data-no-back-swipe className={'sb-catalog-gallery relative overflow-hidden bg-slate-950 touch-pan-y '+className} role="region" aria-label={'Фотографии: '+title} onTouchStart={e=>{const t=e.touches[0];start.current=t?{x:t.clientX,y:t.clientY}:null;}} onTouchCancel={()=>{start.current=null;}} onTouchEnd={e=>{const t=e.changedTouches[0],s=start.current;start.current=null;if(!t||!s)return;const x=t.clientX-s.x,y=t.clientY-s.y;if(Math.abs(x)>45&&Math.abs(x)>Math.abs(y)*1.3)go(x<0?1:-1);}} onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();go(e.key==='ArrowLeft'?-1:1);}}}>
  <img key={src} src={localOnly?stageImage(src):src} alt={/\/editorial-[a-z0-9-]+\.webp$/.test(src)?(src.includes('/editorial-recovery-')?'Тематический материал — не фотография объекта':'Тематическая иллюстрация SportBuddy78'):title+' — фото '+(i+1)} className="h-full w-full object-cover rounded-none" loading="eager" decoding="async" referrerPolicy="no-referrer" onError={()=>setFailed(old=>[...old,src])}/>
  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-slate-950/85 to-transparent"/>
  {n>1&&<><button type="button" aria-label="Предыдущее фото" onClick={()=>go(-1)} className="sb-catalog-gallery-prev absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-slate-950/70 border border-white/10 flex items-center justify-center"><ChevronLeft size={20}/></button><button type="button" aria-label="Следующее фото" onClick={()=>go(1)} className="sb-catalog-gallery-next absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-slate-950/70 border border-white/10 flex items-center justify-center"><ChevronRight size={20}/></button><div className="sb-catalog-gallery-dots absolute bottom-1 inset-x-0 flex justify-center">{available.map((p,d)=><button type="button" key={p} aria-label={'Фото '+(d+1)} aria-current={d===i?'true':undefined} onClick={()=>setIndex(d)} className="min-h-11 w-7 flex items-center justify-center bg-transparent border-0 p-0"><span className={'h-1.5 rounded-full '+(d===i?'w-5 bg-white':'w-1.5 bg-white/50')}/></button>)}</div></>}
  {/\/editorial-[a-z0-9-]+\.webp$/.test(src)&&<span className="sb-catalog-gallery-illustration absolute top-3 left-3 rounded-full bg-slate-950/85 px-2.5 py-1 text-[10px] font-bold text-white">{src.includes('/editorial-recovery-')?'Тематический материал':'Иллюстрация SB78'}</span>}
  {n>1&&<span aria-live="polite" className="sb-catalog-gallery-count absolute top-3 right-3 rounded-full bg-slate-950/70 border border-white/10 px-2.5 py-1 text-[10px] font-black text-white">{i+1}/{n}</span>}
 </div><CityArtworkCredit path={src} className="px-3 py-1"/></>;
}
