import {CalendarDays,ExternalLink,MapPin,Users} from 'lucide-react';
import type {ReactNode} from 'react';
type EventCard={id:string;title:string;description:string;address?:string;league?:string;sport?:string;locationName?:string};
export function CityEventCardView({event,whenLabel,cover,participants,count,joined=false,busy=false,ticketUrl,organizerUrl,isMedia=false,actionLabel='Иду / ищу компанию',onAttend,onOpenChat,onOpenDetails}:{event:EventCard;whenLabel:string;cover?:ReactNode;participants?:ReactNode;count?:number;joined?:boolean;busy?:boolean;ticketUrl?:string;organizerUrl?:string;isMedia?:boolean;actionLabel?:string;onAttend:()=>void;onOpenChat?:()=>void;onOpenDetails?:()=>void}){
return <article className="sb-city-event-card rounded-xl border border-slate-800 bg-slate-950 p-2.5">
          <div className="sb-city-event-top space-y-3">
            {cover}
            <div className="sb-city-event-info min-w-0 flex-1 space-y-1">
              <p className="sb-city-event-league text-[10px] font-bold uppercase text-sky-400">{event.league||event.sport}</p>
              <h4 className="text-sm font-black leading-tight text-white">{onOpenDetails?<button type="button" className="sb-city-event-name-link" onClick={onOpenDetails}>{event.title}</button>:event.title}</h4>
              <p className="sb-catalog-meta sb-city-event-date flex items-center gap-1 text-[11px] text-slate-300"><CalendarDays className="h-3 w-3 shrink-0 text-sky-400"/>{whenLabel}</p>
              <p className="sb-catalog-meta flex items-center gap-1 text-[11px] text-slate-400"><MapPin className="h-3 w-3 shrink-0 text-sky-400"/>{event.locationName||event.address}</p>
              {participants??(count!==undefined&&<p className="flex items-center gap-1 text-[10px] text-slate-500"><Users className="h-3 w-3"/>{count} идут</p>)}
            </div>
          </div>
          <details className="sb-city-event-description mt-2 text-xs text-slate-400"><summary className="cursor-pointer py-1 text-sky-300">О событии</summary><p className="mt-1 leading-relaxed">{event.description}</p><p className="mt-1">{event.address}</p></details>
          <div className="sb-city-event-actions mt-2.5 grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={onAttend}
              className={`min-h-9 rounded-lg px-2 text-[11px] font-bold ${joined?'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300':'bg-sky-400 text-slate-950'}`}>
              {busy?'Обновляем…':joined?'✓ Я иду':actionLabel}
            </button>
            {isMedia&&organizerUrl?<a href={organizerUrl} target="_blank" rel="noopener noreferrer" className="flex min-h-9 items-center justify-center gap-1 rounded-lg border border-sky-500/40 text-center text-[11px] font-bold text-sky-300">Организатор <ExternalLink className="h-3 w-3"/></a>:ticketUrl?<a href={ticketUrl} target="_blank" rel="noopener noreferrer" className="flex min-h-9 items-center justify-center gap-1 rounded-lg border border-amber-400/40 bg-amber-400/10 text-center text-[11px] font-bold text-amber-300">Билеты <ExternalLink className="h-3 w-3"/></a>:<span className="flex min-h-9 items-center justify-center rounded-lg border border-slate-800 text-[11px] text-slate-500">Нет ссылки</span>}
          </div>
          {joined&&onOpenChat&&<button type="button" onClick={onOpenChat} className="mt-2 w-full rounded-lg border border-sky-500/30 py-2 text-[11px] font-bold text-sky-300">Открыть чат болельщиков</button>}
        </article>;
}
