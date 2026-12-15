import {useState} from 'react';
import {LEISURE_REGIONS} from '../../shared/leisure-destinations.js';
export function LeisureCover({place,hero=false}:{place:{photo:string;name:string;region:keyof typeof LEISURE_REGIONS};hero?:boolean}){
 const [failed,setFailed]=useState(false);
 return <div className={`relative overflow-hidden bg-slate-800 ${hero?'h-64 sm:h-80':'aspect-[16/10]'}`}>
  {place.photo&&!failed?<img src={place.photo} alt={place.name} width="1200" height="750" loading={hero?'eager':'lazy'} decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" onError={()=>setFailed(true)}/>:<div className="flex h-full items-center justify-center text-slate-300">Фото временно недоступно</div>}
  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-transparent to-slate-950/10"/>
  <div className="absolute bottom-4 left-4 right-4"><p className="text-[10px] uppercase tracking-[.18em] text-lime-200">{LEISURE_REGIONS[place.region]}</p><h3 className={`${hero?'text-3xl':'text-xl'} mt-1 font-bold tracking-tight text-white`}>{place.name}</h3></div>
 </div>;
}
