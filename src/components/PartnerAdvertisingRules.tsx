import {AD_RULES_DATE,AD_RULES_SECTIONS,AD_RULES_TITLE,AD_RULES_VERSION,AD_RULES_SOURCES} from '../../shared/partner-ad-rules.js';
import {FileText,ShieldCheck} from 'lucide-react';
export function PartnerAdvertisingRules(){
 return <details className="rounded-2xl border border-emerald-400/25 bg-slate-950 p-4 text-slate-300">
  <summary className="cursor-pointer text-sm font-black text-white"><ShieldCheck size={18} className="mr-2 inline text-emerald-300"/> Правила размещения и закон о рекламе</summary>
  <p className="mt-2 text-xs leading-relaxed text-slate-400">Спорт, честность, безопасность. Реклама проходит модерацию, включая бесплатные кампании. Редакция {AD_RULES_DATE}.</p>
  <div className="mt-3 space-y-4">
   <a href={`/legal/${AD_RULES_VERSION.toLowerCase()}.txt`} download className="inline-flex items-center gap-2 rounded-xl border border-slate-700 p-2.5 text-xs font-bold text-emerald-300"><FileText size={16}/> Скачать правила (TXT)</a>
   <h3 className="text-sm font-black text-white">{AD_RULES_TITLE}</h3>
   {AD_RULES_SECTIONS.map(section=><section key={section.heading} className="space-y-2"><h4 className="text-xs font-black text-emerald-300">{section.heading}</h4>{section.body.map(text=><p key={text} className="text-xs leading-relaxed text-slate-300">{text}</p>)}</section>)}
   <div className="space-y-1 border-t border-slate-800 pt-3"><h4 className="text-xs font-black text-white">Нормативные источники</h4>{AD_RULES_SOURCES.map(source=><a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer" className="block break-words text-xs text-emerald-300 underline">{source.label}</a>)}</div>
  </div>
 </details>;
}
