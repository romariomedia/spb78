import {inCity,type CityId} from '../../shared/cities.js';
import {TrainerPortraitCard,TrainerPortraitCarousel} from './TrainerPortraitCarousel';
import {TrainerLevelGuide} from './TrainerLevelBadge';
import {TrainerBookingModal} from './TrainerBookingModal';
import {createPortal} from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { BadgeCheck, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import { UserProfile } from '../lib/types';
import { loadPersonalTrainers } from '../services/sportIdVerification';
import { AvatarImage } from './AvatarImage';
import { districtLabel } from '../../shared/districts.js';
import {trackBusinessEvent} from '../services/businessBilling';
export function PersonalTrainers({onSelectUser,refreshKey,userId,onBooked,initialOpen=false,city='spb'}:{city?:CityId;initialOpen?:boolean;userId:string;onBooked:()=>void;onSelectUser:(user:UserProfile)=>Promise<void>;refreshKey?:number}){
  const [open,setOpen]=useState(initialOpen),[items,setItems]=useState<UserProfile[]>([]),[cursor,setCursor]=useState<string|null>(null);
  const [level,setLevel]=useState<'all'|'start'|'pro'>('all');
  const [booking,setBooking]=useState<UserProfile|null>(null);
  const [selecting,setSelecting]=useState(false);
  const select=async(user:UserProfile)=>{void trackBusinessEvent('trainer',user.id,'view','profile');setSelecting(true);setError('');try{await onSelectUser(user);}catch(e){setError(e instanceof Error?e.message:'Анкета недоступна');}finally{setSelecting(false);}};
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const generation=useRef(0),requestBusy=useRef(false);
  useEffect(()=>{
    const epoch=++generation.current;
    if(!open){requestBusy.current=false;setBusy(false);return;}
    requestBusy.current=true;setBusy(true);setError('');setItems([]);setCursor(null);
    loadPersonalTrainers(null,level).then(page=>{
      if(generation.current===epoch){setItems(page.trainers);setCursor(page.nextCursor);}
    }).catch(e=>{if(generation.current===epoch)setError(e.message);})
      .finally(()=>{if(generation.current===epoch){requestBusy.current=false;setBusy(false);}});
    return()=>{++generation.current;};
  },[open,refreshKey,level]);
  const load=async(append=false)=>{
    if(requestBusy.current||!open)return;
    const epoch=generation.current;
    requestBusy.current=true;setBusy(true);setError('');
    try{
      const page=await loadPersonalTrainers(append?cursor:null,level);
      if(generation.current!==epoch)return;
      setItems(old=>append?[...old,...page.trainers.filter(x=>!old.some(y=>y.id===x.id))]:page.trainers);
      setCursor(page.nextCursor);
    }catch(e){if(generation.current===epoch)setError(e instanceof Error?e.message:'Не удалось загрузить тренеров');}
    finally{if(generation.current===epoch){requestBusy.current=false;setBusy(false);}}
  };
  const localItems=items.filter(item=>inCity(item,city));
  return <section className="overflow-hidden rounded-3xl border border-lime-400/25 bg-slate-900">
    <button aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="flex w-full items-center gap-3 p-4 text-left"><span className="rounded-2xl bg-lime-400/15 p-3 text-lime-300"><BadgeCheck size={23}/></span><span className="min-w-0 flex-1"><span className="block font-bold text-white">Персональные тренеры</span><span className="mt-1 block text-sm text-slate-400">Квалификация проверена командой SportBuddy78</span></span>{open?<ChevronUp size={20}/>:<ChevronDown size={20}/>}</button>
    {open&&<div className="space-y-3 border-t border-slate-800 p-4">
      <p className="text-sm text-slate-400">Отдельный каталог специалистов. Тренеры не участвуют в рейтинге атлетов.</p>
      <TrainerLevelGuide/>
      <div className="flex gap-2" aria-label="Уровень тренера">{(['all','start','pro'] as const).map(value=><button key={value} aria-pressed={level===value} onClick={()=>setLevel(value)} className={'min-h-11 flex-1 rounded-xl px-3 py-2 text-sm font-bold '+(level===value?'bg-lime-300 text-slate-950':'border border-slate-700 text-slate-300')}>{value==='all'?'Все':value==='start'?'Start · I':'Pro · II'}</button>)}</div>
      {error&&<p role="alert" className="text-sm text-rose-300">{error}</p>}
      {busy&&<p role="status" className="text-sm text-slate-400">Загружаем тренеров…</p>}
      {!busy&&!error&&!localItems.length&&<p className="rounded-2xl bg-slate-950 p-4 text-sm text-slate-300">В этой категории пока нет доступных тренеров. Вы тренер? Подайте заявку в профиле через Спортивный ID.</p>}
      {localItems.length>0&&<TrainerPortraitCarousel count={localItems.length} resetKey={level+':'+city}>{localItems.map(user=><TrainerPortraitCard key={user.id} name={user.name} sports={user.personalTrainer?.sports??[]} location={districtLabel(user.districtId)||user.locationName} level={user.personalTrainer?.trainerLevel} promoted={user.personalTrainer?.isPromoted} hourlyRate={user.personalTrainer?.hourlyRate} cover={user.avatar?<AvatarImage src={user.avatar} alt="" loading="lazy" decoding="async"/>:undefined} onOpen={()=>void select(user)} disabled={selecting} booking={user.id!==userId?{disabled:!user.personalTrainer?.hourlyRate,onClick:()=>{void trackBusinessEvent('trainer',user.id,'click','booking');setBooking(user);}}:undefined}/>)}</TrainerPortraitCarousel>}
      {booking&&createPortal(<TrainerBookingModal key={booking.id} trainer={booking} onClose={()=>setBooking(null)} onCreated={onBooked}/>,document.body)}
      {cursor&&<button disabled={busy} onClick={()=>void load(true)} className="w-full rounded-xl border border-slate-700 p-3 text-sm text-lime-300">Загрузить ещё</button>}
      <button disabled={busy} onClick={()=>void load()} className="flex items-center gap-2 text-sm text-slate-400"><RefreshCw size={14}/>Обновить</button>
    </div>}
  </section>;
}
