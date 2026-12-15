import {useEffect,useRef,useState} from 'react';
import type {RussianAdminClient,ReportRow,ReportStatus} from '../services/russianAdmin';
type Props={source:RussianAdminClient;onExpired:()=>void};
const labels:Record<string,string>={new:'Новая',reviewing:'На рассмотрении',resolved:'Решена',dismissed:'Отклонена',all:'Все',unsafe:'Небезопасное поведение',harassment:'Домогательства / оскорбления',spam:'Спам',fake:'Поддельный профиль',other:'Другое'};
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
export function RussianAdminReportsPanel({source,onExpired}:Props){
 const [status,setStatus]=useState<ReportStatus|'all'>('new'),[cursor,setCursor]=useState<{id:string;createdAt:string}|null>(null),[rev,setRev]=useState(0);
 const [page,setPage]=useState<Awaited<ReturnType<RussianAdminClient['reports']>>|null>(null),[detail,setDetail]=useState<Awaited<ReturnType<RussianAdminClient['reportDetail']>>|null>(null);
 const [busy,setBusy]=useState(false),[note,setNote]=useState(''),[error,setError]=useState('');
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 function fail(e:unknown){if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Ошибка рассмотрения жалобы.');}
 useEffect(()=>{let live=true;const c=new AbortController();setDetail(null);setNote('');setPage(null);source.reports({status,cursor},c.signal).then(p=>{if(live)setPage(p);}).catch(e=>{if(live)fail(e);});return()=>{live=false;c.abort();};},[source,status,cursor,rev]);
 async function act(fn:(s:AbortSignal)=>Promise<void>){const c=life.current;if(!c||lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn(c.signal);}catch(e){if(!c.signal.aborted)fail(e);}finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}}
 function open(row:ReportRow){setDetail(null);setNote('');void act(async s=>{const r=await source.reportDetail(row,s);if(!s.aborted)setDetail(r);});}
 function decide(next:Exclude<ReportStatus,'new'>){if(!detail||note.trim().length<5||!window.confirm('Сохранить решение по жалобе?'))return;const row=detail;void act(async s=>{await source.reviewReport(row,next,note,s);if(!s.aborted){setDetail(null);setRev(x=>x+1);}});}
 function moderate(){if(!detail?.cityModeration||note.trim().length<5)return;const row=detail,m=detail.cityModeration,hidden=!m.hidden;if(!window.confirm(hidden?'Скрыть сообщение у всех участников?':'Восстановить видимость сообщения?'))return;void act(async s=>{const next=await source.moderateCityMessage(row,m.revision,hidden,note,s);if(!s.aborted){setDetail(old=>old?.id===row.id?{...old,cityModeration:next}:old);setNote('');}});}
 return <section className="sb-elite-card p-4 space-y-3"><h2 className="text-xl font-black">Жалобы на диалоги</h2><p className="text-xs text-slate-400">Закрытые материалы. Просмотр фиксируется в журнале. Решение по жалобе не блокирует аккаунт автоматически.</p>
 <select className={field} disabled={busy} value={status} onChange={e=>{setCursor(null);setStatus(e.target.value as typeof status);}}>{(['new','reviewing','resolved','dismissed','all'] as const).map(x=><option key={x} value={x}>{labels[x]}</option>)}</select>
 <button className="sb-profile-outline" disabled={busy} onClick={()=>setRev(x=>x+1)}>Обновить</button>{error&&<p role="alert" className="text-rose-300">{error}</p>}
 {page?.items.length===0&&<p>Жалоб на этой странице нет.</p>}
 {page?.items.map(r=><article key={r.id} className="rounded-xl border border-slate-700 p-3 space-y-1"><strong>{labels[r.reason]}</strong><p className="text-xs">{r.source==='city'?'Групповой чат':'Личный диалог'}</p><p className="text-xs">{labels[r.status]} · {new Date(r.createdAt).toLocaleString('ru-RU')}</p><p className="text-xs break-all">На аккаунт: {r.targetUserId??'Удалён'}</p><button className="sb-profile-outline" disabled={busy} onClick={()=>open(r)}>Рассмотреть</button></article>)}
 {detail&&<article className="rounded-xl border border-lime-300/30 p-3 space-y-2"><h3 className="font-bold">{labels[detail.reason]}</h3><p className="text-xs">{detail.source==='city'?'Групповой чат':'Личный диалог'}</p><p className="text-xs break-all">Заявитель: {detail.reporterId??'Удалён'} · цель: {detail.targetUserId??'Удалён'}</p><p className="text-sm break-words whitespace-pre-wrap">{detail.details}</p><h4 className="font-bold">Фрагмент переписки</h4>
 {detail.excerpt.map((m,i)=><div key={i} className="rounded-lg bg-slate-900 p-2 text-sm"><p className="text-xs break-all text-slate-400">{m.senderId===detail.targetUserId?'Пользователь, на которого пожаловались':m.senderId===detail.reporterId?'Заявитель':m.senderId} · {new Date(m.createdAt).toLocaleString('ru-RU')}{m.deletedAt?' · удалено в чате':''}</p><p className="whitespace-pre-wrap break-words">{m.text}</p></div>)}
 {detail.reviewNote&&<p className="text-sm">Предыдущее решение: {detail.reviewNote}</p>}
 {detail.cityModeration&&<p className="text-sm">{detail.cityModeration.hidden?'Сообщение скрыто модератором':'Сообщение доступно участникам'}</p>}
 {(['new','reviewing'].includes(detail.status)||detail.status==='resolved'&&detail.cityModeration)&&<textarea className={field} maxLength={500} disabled={busy} placeholder="Комментарий (от 5 символов)" value={note} onChange={e=>setNote(e.target.value)}/>}
 {detail.cityModeration&&['reviewing','resolved'].includes(detail.status)&&<button className="sb-profile-outline" disabled={busy||note.trim().length<5} onClick={moderate}>{detail.cityModeration.hidden?'Восстановить сообщение':'Скрыть сообщение'}</button>}
 {['new','reviewing'].includes(detail.status)&&<>{detail.status==='new'?<button className="sb-elite-action" disabled={busy||note.trim().length<5} onClick={()=>decide('reviewing')}>Взять в работу</button>:<div className="flex gap-2"><button className="sb-elite-action" disabled={busy||note.trim().length<5} onClick={()=>decide('resolved')}>Решена</button><button className="sb-profile-outline" disabled={busy||note.trim().length<5} onClick={()=>decide('dismissed')}>Отклонить</button></div>}</>}
 <button className="sb-profile-outline" disabled={busy} onClick={()=>{setDetail(null);setNote('');}}>Закрыть материалы</button></article>}
 <div className="flex gap-2">{cursor&&<button className="sb-profile-outline" disabled={busy} onClick={()=>setCursor(null)}>В начало</button>}{page?.nextCursor&&<button className="sb-profile-outline" disabled={busy} onClick={()=>setCursor(page.nextCursor)}>Следующая страница</button>}</div>
 </section>;
}
