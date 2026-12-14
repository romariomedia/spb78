import {useEffect,useState} from 'react';
import type {RussianAdminClient} from '../services/russianAdmin';
const val=(v:number|null)=>v===null?'Нет данных':v.toLocaleString('ru-RU');
export function RussianAdminAnalyticsPanel({source,onExpired}:{source:RussianAdminClient;onExpired:()=>void}){
 const [data,setData]=useState<Awaited<ReturnType<RussianAdminClient['analytics']>>|null>(null),[rev,setRev]=useState(0),[error,setError]=useState('');
 useEffect(()=>{let live=true;const c=new AbortController();setData(null);setError('');source.analytics(c.signal).then(r=>{if(live)setData(r);}).catch(()=>{if(live){if(!source.getSession())onExpired();else setError('Не удалось загрузить аналитику.');}});return()=>{live=false;c.abort();};},[source,rev]);
 const m=data?.metrics;
 const tiles=m?[['Аккаунты',m.accounts],['Аккаунты без блокировки',m.activeAccounts],['Регистрации за 7 дней',m.registrations7d],['Регистрации за предыдущие 7 дней',m.registrationsPrev7d],['DAU сегодня (наблюдаемые)',m.dau],['WAU (наблюдаемые)',m.wau],['Premium по сроку доступа',m.premiumEntitlements],['Создано тренировок',m.trainings7d],['Завершённые тренировки, обновлённые за период',m.completedTrainingsUpdated7d],['Создано публикаций',m.posts7d],['Сообщения',m.messages7d],['Пары знакомств',m.matchPairs7d],['Сохранённые RUN / BIKE',m.savedRuns7d]] as const:[];
 const max=Math.max(1,...(data?.daily.map(d=>Math.max(d.registrations,d.dau??0))??[]));
 return <section className="sb-elite-card p-4 space-y-4"><header className="flex items-center justify-between gap-2"><h2 className="text-xl font-black">Аналитика платформы</h2><button className="sb-profile-outline" onClick={()=>setRev(x=>x+1)}>Обновить</button></header>
 <p className="text-xs text-slate-400">Изолированная база PostgreSQL · последние 7 календарных дней, Москва. Сегодняшний день неполный.</p>
 {error&&<p role="alert" className="text-rose-300">{error}</p>}{!data&&!error&&<p role="status">Загружаем показатели…</p>}
 {data&&m&&<>
 <div className="grid grid-cols-2 gap-2">{tiles.map(([label,value])=><div key={label} className="rounded-xl border border-slate-700 p-3"><p className="text-xs text-slate-400">{label}</p><p className="text-xl font-bold">{val(value)}</p></div>)}</div>
 <h3 className="font-bold">Активность и регистрации</h3><div className="flex gap-3 text-xs"><span className="text-lime-300">Регистрации</span><span className="text-sky-300">DAU</span></div>
 <div className="flex gap-2">{data.daily.map(d=><div className="flex-1 min-w-0 text-center" key={d.day}><div className="flex h-24 items-end justify-center gap-1"><div className="w-2/5 rounded-t bg-lime-300" title={'Регистрации: '+d.registrations} style={{height:(d.registrations/max*100)+'%'}}/>{d.dau!==null?<div className="w-2/5 rounded-t bg-sky-300" title={'DAU: '+d.dau} style={{height:(d.dau/max*100)+'%'}}/>:<span className="text-xs text-slate-500">—</span>}</div><p className="text-[10px]">{d.day.slice(8)}.{d.day.slice(5,7)}</p></div>)}</div>
 <p className="text-xs text-slate-400">Дней с наблюдениями: {data.coverageDays7d}/7. {data.trackingStartedAt?'Первое сохранённое наблюдение: '+new Date(data.trackingStartedAt).toLocaleDateString('ru-RU'):'Наблюдений пока нет.'} Активность относится только к инструментированным клиентам.</p>
 <div className="grid grid-cols-2 gap-2 text-sm"><div>Удержание D7: <b>{m.retentionD7===null?'Нет данных':val(m.retentionD7)+'%'}</b><p className="text-xs text-slate-400">Когорта: {m.retentionCohort}</p></div><div>Среднее время активности: <b>{m.avgActiveMinutes7d===null?'Нет данных':val(m.avgActiveMinutes7d)+' мин'}</b></div><div>Средняя сессия: <b>{m.avgSessionMinutes7d===null?'Нет данных':val(m.avgSessionMinutes7d)+' мин'}</b></div></div>
 <h3 className="font-bold">Экономика</h3><p className="text-sm">{m.betaFree?'Бесплатный бета-доступ действует.':'Бесплатный бета-период завершён.'} Premium по сроку включает подарочные и тестовые начисления, не только продажи.</p><p>Реальная выручка: не подключена</p><p>Тестовый оборот: <b>{val(m.testVolume7dRub)} ₽</b></p><p className="text-xs">Тестовые платежи на ручной проверке: {m.testManualReview7d}</p>
 </>}
 </section>;
}
