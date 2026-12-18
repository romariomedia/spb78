import {useEffect,useRef,useState} from 'react';
import {ShieldAlert} from 'lucide-react';
import type {RussianAdminClient,TrainingIntegrityFilter,TrainingIntegrityKind,TrainingIntegrityOutcome,TrainingIntegrityRow} from '../services/russianAdmin';
const labels:Record<TrainingIntegrityKind,string>={location_conflict:'Несовместимые геоотметки',mock_location:'Сообщение Android о тестовом местоположении',repeated_solo:'Серия тренировок с одной отметкой',repeated_pair:'Серия с одной парой участников'};
const date=(v:string)=>new Date(v).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})+' МСК';
export function TrainingIntegrityPanel({source,revision,onExpired}:{source:RussianAdminClient;revision:number;onExpired:()=>void}){
 const [filter,setFilter]=useState<TrainingIntegrityFilter>('pending'),[cursor,setCursor]=useState<string|null>(null),[rev,setRev]=useState(0);
 const [data,setData]=useState<Awaited<ReturnType<RussianAdminClient['listTrainingIntegrity']>>|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const action=useRef<AbortController|null>(null);
 useEffect(()=>()=>{action.current?.abort();action.current=null;},[source]);
 useEffect(()=>{
  const c=new AbortController();setData(null);setError('');
  source.listTrainingIntegrity(filter,cursor,c.signal).then(result=>{if(!c.signal.aborted)setData(result);}).catch(e=>{if(!c.signal.aborted){if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Не удалось загрузить сигналы.');}});
  return()=>c.abort();
 },[source,filter,cursor,revision,rev]);
 async function review(item:TrainingIntegrityRow,outcome:TrainingIntegrityOutcome){
  if(action.current||!window.confirm(outcome==='cleared'?'Закрыть сигнал как не требующий действий?':'Отметить сигнал для дополнительного разбирательства? Это не блокирует участника.'))return;
  const c=new AbortController();action.current=c;setBusy(true);setError('');setNotice('');
  try{
   await source.reviewTrainingIntegrity({id:item.id,outcome,confirmed:true},c.signal);
   if(!c.signal.aborted){setNotice('Результат проверки сохранён. Прогресс и награды не изменены.');setCursor(null);setRev(x=>x+1);}
  }catch(e){if(!c.signal.aborted){if(!source.getSession())onExpired();else setError(e instanceof Error?e.message:'Не удалось сохранить результат проверки.');}}
  finally{if(action.current===c)action.current=null;if(!c.signal.aborted)setBusy(false);}
 }
 return <section className="rounded-xl border border-slate-700 p-3 space-y-3">
  <h3 className="font-bold text-lg flex items-center gap-2"><ShieldAlert size={20}/> Контроль честной активности</h3>
  <p className="text-sm text-slate-300">Сигналы за последние 30 дней — основание для проверки, не доказательство обмана. Регулярные занятия с одним партнёром или в одиночку могут быть честными. Автоматических блокировок и списания прогресса нет.</p>
  <label className="text-sm block">Статус проверки<select className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm" disabled={busy} value={filter} onChange={e=>{setCursor(null);setFilter(e.target.value as TrainingIntegrityFilter);}}><option value="pending">Ожидают проверки</option><option value="reviewed">Проверенные</option><option value="all">Все сигналы</option></select></label>
  <button type="button" className="sb-profile-outline" disabled={busy} onClick={()=>{setCursor(null);setRev(x=>x+1);}}>Обновить сигналы</button>
  {error&&<p role="alert" className="text-rose-300">{error}</p>}{notice&&<p role="status" className="text-lime-300">{notice}</p>}
  {!data&&!error?<p role="status">Загрузка сигналов…</p>:data?.items.length===0?<p className="text-sm text-slate-300">Нет сигналов с таким статусом.</p>:data?.items.map(item=><article key={item.id} className="rounded-xl border border-slate-700 p-3 space-y-2 break-all">
   <h4 className="font-bold">{labels[item.kind]}</h4><p className="text-sm">{date(item.occurredAt)}</p>
   <p className="text-sm">{item.kind==='mock_location'?'Клиент сообщил о системном признаке тестовой координаты. Отметка отклонена; это не является аппаратным доказательством.':<>{item.kind==='location_conflict'?'Несовместимых предыдущих отметок: ':'Совпадающих зачтённых тренировок за 14 дней: '}{item.evidenceCount}</>}</p>
   <p className="text-xs text-slate-300">Аккаунт: {item.userId}</p><p className="text-xs text-slate-300">Тренировка: {item.trainingId}</p>
   {item.outcome?<p className="text-sm">{item.outcome==='cleared'?'Проверено · действий не требуется':'Требуется дополнительная проверка'}</p>:<div className="flex flex-wrap gap-2"><button type="button" className="sb-profile-outline" disabled={busy} onClick={()=>void review(item,'cleared')}>Закрыть сигнал</button><button type="button" className="sb-profile-outline" disabled={busy} onClick={()=>void review(item,'follow_up')}>Доп. проверка</button></div>}
  </article>)}
  <div className="flex flex-wrap gap-2">{cursor&&<button type="button" className="sb-profile-outline" disabled={busy} onClick={()=>setCursor(null)}>К началу</button>}{data?.nextCursor&&<button type="button" className="sb-profile-outline" disabled={busy} onClick={()=>setCursor(data.nextCursor)}>Следующие сигналы</button>}</div>
 </section>;
}
