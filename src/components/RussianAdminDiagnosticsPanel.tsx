import {useEffect,useState} from 'react';
import type {RussianAdminClient} from '../services/russianAdmin';
const labels:Record<string,string>={database:'PostgreSQL',user_api:'Пользовательский API',admin_api:'Административный API',user_ui:'Пользовательский шлюз',admin_ui:'Административный шлюз',media:'Приватные медиа'};
const status:Record<string,string>={ok:'Доступен',unavailable:'Нет подтверждённого ответа',unknown:'Не настроена проверка'};
const size=(n:number)=>{const unit=n>=1073741824?['ГиБ',1073741824] as const:n>=1048576?['МиБ',1048576] as const:n>=1024?['КиБ',1024] as const:['Б',1] as const;return (n/unit[1]).toLocaleString('ru-RU',{maximumFractionDigits:2})+' '+unit[0];};
const time=(s:string)=>new Date(s).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'});
const percent=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:1})+'%';
function Meter({label,value,detail}:{label:string;value:number|null;detail:string}){
 const high=value!==null&&value>=85;
 return <div className="rounded-xl border border-slate-700 p-3 space-y-2"><p className="text-xs text-slate-400">{label}</p><p className={high?'text-xl font-bold text-amber-300':'text-xl font-bold'}>{value===null?'Нет данных':percent(value)}</p>{value!==null&&<progress className="w-full accent-lime-300" max={100} value={value} aria-label={label}/>}<p className="text-xs text-slate-400">{detail}</p></div>;
}
export function RussianAdminDiagnosticsPanel({source,onExpired}:{source:RussianAdminClient;onExpired:()=>void}){
 const [data,setData]=useState<Awaited<ReturnType<RussianAdminClient['systemDiagnostics']>>|null>(null),[rev,setRev]=useState(0),[error,setError]=useState('');
 useEffect(()=>{const c=new AbortController();setError('');setData(null);source.systemDiagnostics(c.signal).then(r=>{if(!c.signal.aborted)setData(r);}).catch(()=>{if(!c.signal.aborted){if(!source.getSession())onExpired();else setError('Диагностика недоступна. Проверьте конфигурацию контура.');}});return()=>c.abort();},[source,rev]);
 const capacity=(v:{totalBytes:number;availableBytes:number|null}|null)=>v&&v.availableBytes!==null?100*(1-v.availableBytes/v.totalBytes):null;
 const detail=(v:{totalBytes:number;availableBytes:number|null}|null)=>v?v.availableBytes===null?'Всего '+size(v.totalBytes)+' · доступный объём неизвестен':'Доступно '+size(v.availableBytes)+' из '+size(v.totalBytes):'Нет данных';
 return <section className="sb-elite-card p-4 space-y-4"><header className="flex items-center justify-between gap-2"><h2 className="text-xl font-black">Техническая диагностика</h2><button className="sb-profile-outline" onClick={()=>setRev(x=>x+1)}>Обновить</button></header>
 <p className="text-xs text-slate-400">Только чтение. Ресурсы среды, в которой запущен административный сервис; внутри контейнера показатели не обязательно равны лимитам VPS. Проверки только локальные, снимок кэшируется 15 секунд.</p>
 {error&&<p role="alert">{error}</p>}{!data&&!error&&<p role="status">Получаем показатели…</p>}{data&&<>
 <p className="text-xs text-slate-400">Снимок: {time(data.asOf)} МСК</p><div className="grid gap-2 sm:grid-cols-3">
 <Meter label="CPU" value={data.resources.cpu.usagePercent} detail={data.resources.cpu.cores===null?'Ядра: неизвестно':data.resources.cpu.cores+' логических ядер · короткая выборка'}/>
 <Meter label="Оперативная память" value={capacity(data.resources.memory)} detail={detail(data.resources.memory)}/>
 <Meter label="Корневой раздел" value={capacity(data.resources.disk)} detail={detail(data.resources.disk)}/>
 </div><p className="text-xs text-slate-400">85% — предварительный порог внимания, не автоматический аварийный сигнал. Другие диски и резервные разделы не измеряются.</p>
 <h3 className="font-bold">Сервисы тестового контура</h3>{data.services.map(x=><div key={x.id} className="rounded-xl border border-slate-700 p-3 flex justify-between gap-2 text-sm"><b>{labels[x.id]}</b><span className={x.status==='unavailable'?'text-amber-300':''}>{status[x.status]}{x.latencyMs!==null?' · '+x.latencyMs+' мс':''}</span></div>)}
 <p className="text-xs text-slate-400">Ответ health не гарантирует работу всех функций, SMTP, FCM или внешнего Storage.</p>
 <h3 className="font-bold">Последние успешные резервные копии</h3>{data.backups.map(x=>{const old=x.completedAt&&Date.parse(data.asOf)-Date.parse(x.completedAt)>48*3600000;return <div key={x.kind} className="rounded-xl border border-slate-700 p-3"><b>{labels[x.kind]}</b><p className={old?'text-amber-300 text-sm':'text-sm'}>{x.completedAt?time(x.completedAt)+' МСК':'Нет подтверждённой отметки'}{x.bytes!==null?' · '+size(x.bytes):''}</p>{old&&<p className="text-xs text-amber-300">Отметке более 48 часов — проверьте регламент.</p>}</div>;})}
 <p className="text-xs text-slate-400">Отметка не подтверждает наличие архива сейчас, восстановимость, отдельную копию или полноту резервирования. Auth, секреты и восстановление проверяются отдельно. 48 часов — ориентир, не утверждённый RPO.</p>
 </>}
 </section>;
}
