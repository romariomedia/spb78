import {useEffect,useState} from 'react';
import {boxAnalyticsDays,type BoxAnalytics,type BoxAnalyticsDays,type BoxAnalyticsCategory} from '../lib/boxAnalytics';
import type {RussianBusinessClient} from '../services/russianBusiness';
import type {RussianAdminClient} from '../services/russianAdmin';
type Props=({mode:'admin';source:RussianAdminClient;onExpired:()=>void}|{mode:'partner';source:RussianBusinessClient})&{revision:number};
const categories:Record<BoxAnalyticsCategory,string>={ticket:'Билеты',gear:'Экипировка',coupon:'Скидки',certificate:'Сертификаты'};
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
const fmt=(n:number)=>n.toLocaleString('ru-RU');
const pct=(received:number,issued:number)=>issued?Math.round(received/issued*100)+'%':'—';
export function BoxAnalyticsPanel(props:Props){
 const {source,mode,revision}=props;
 const [days,setDays]=useState<BoxAnalyticsDays>(30),[ownerDraft,setOwnerDraft]=useState(''),[owner,setOwner]=useState<string|null>(null),[data,setData]=useState<BoxAnalytics|null>(null),[error,setError]=useState('');
 useEffect(()=>{
  const c=new AbortController();setData(null);setError('');
  const request=props.mode==='admin'?props.source.boxAnalytics(days,owner,c.signal):props.source.boxAnalytics(days,c.signal);
  request.then(r=>{if(!c.signal.aborted)setData(r);}).catch(()=>{if(!c.signal.aborted){if(props.mode==='admin'&&!props.source.getSession())props.onExpired();else setError('Не удалось загрузить показатели BOX. Обновите раздел.');}});
  return()=>c.abort();
 },[source,mode,revision,days,owner]);
 const totals=data?.groups.reduce((a,g)=>({available:a.available+g.available,issued:a.issued+g.issued,received:a.received+g.received,awaiting:a.awaiting+g.awaiting,needsHelp:a.needsHelp+g.needsHelp,expiredPending:a.expiredPending+g.expiredPending,unlinkedIssued:a.unlinkedIssued+g.unlinkedIssued,receiptSeconds:a.receiptSeconds+g.receiptSeconds,refused:a.refused+g.reasons.partner_refused,unreachable:a.unreachable+g.reasons.cannot_contact,mismatch:a.mismatch+g.reasons.terms_mismatch,other:a.other+g.reasons.other}),{available:0,issued:0,received:0,awaiting:0,needsHelp:0,expiredPending:0,unlinkedIssued:0,receiptSeconds:0,refused:0,unreachable:0,mismatch:0,other:0});
 return <section className="space-y-3">
  <h3 className="font-bold text-lg">BOX · Эффективность подарков</h3>
  <p className="text-sm text-slate-300">{mode==='partner'?'Результаты только ваших партнёрских подарков.':'Все внешние награды или фонд конкретного аккаунта партнёра.'} Выдачи за выбранный период, состояние получения и доступный фонд — на текущий момент. Дни Premium не включены.</p>
  <div className="flex flex-wrap gap-2" aria-label="Период BOX">{boxAnalyticsDays.map(d=><button key={d} className={days===d?'sb-elite-action':'sb-profile-outline'} aria-pressed={days===d} onClick={()=>setDays(d)}>{d} дней</button>)}</div>
  {mode==='admin'&&<div className="space-y-2"><label className="text-sm">Фильтр по аккаунту партнёра<input className={field} maxLength={128} value={ownerDraft} onChange={e=>setOwnerDraft(e.target.value)} placeholder="ID аккаунта (из фонда BOX)"/></label><div className="flex flex-wrap gap-2"><button className="sb-profile-outline" disabled={!/^[A-Za-z0-9_-]{1,128}$/.test(ownerDraft.trim())} onClick={()=>setOwner(ownerDraft.trim())}>Показать партнёра</button>{owner&&<button className="sb-profile-outline" onClick={()=>{setOwner(null);setOwnerDraft('');}}>Все партнёры</button>}</div>{owner&&<p className="text-xs break-all">Аккаунт: {owner}</p>}</div>}
  {error?<p role="alert" className="text-rose-300">{error}</p>:!totals||!data?<p role="status" className="text-sm">Загружаем результаты…</p>:<>
   <div className="grid grid-cols-2 gap-2">{([['Выдано',fmt(totals.issued)],['Получено',fmt(totals.received)],['Ожидают получения',fmt(totals.awaiting)],['Нужна помощь',fmt(totals.needsHelp)],['Доля полученных',pct(totals.received,totals.issued)],['Доступно в фонде',fmt(totals.available)]] as const).map(([label,value])=><div key={label} className="rounded-xl border border-slate-700 p-3 min-w-0"><p className="text-xs text-slate-300">{label}</p><strong className="text-2xl tabular-nums break-words">{value}</strong></div>)}</div>
   <div className="rounded-xl border border-lime-300/30 p-3 space-y-2">
    <h4 className="font-bold">Использование подарков</h4>
    {data.usageConfirmed===null?<p className="text-sm">Показатель доступен от 10 уникальных получателей за период.</p>:<><strong className="text-2xl tabular-nums">{fmt(data.usageConfirmed)}</strong><p className="text-sm">Подтвердили использование · {pct(data.usageConfirmed,totals.issued)} от выданных</p></>}
    <p className="text-xs text-slate-400">Добровольные отметки получателей. Без отметки нельзя сделать вывод, что подарок не использован. Это не подтверждённые продажи или посещения.</p>
   </div>
   {data.audience&&<div className="rounded-xl border border-slate-700 p-3 space-y-2">
    <h4 className="font-bold">Активность получателей BOX</h4>
    <div className="grid grid-cols-2 gap-2"><div><p className="text-xs">Уникальные получатели</p><strong className="text-xl">{fmt(data.audience.recipients)}</strong></div><div><p className="text-xs">Тренировались после выдачи</p><strong className="text-xl">{fmt(data.audience.trainedAfterClaim)}</strong></div></div>
    <p className="text-xs text-slate-400">Участники с подтверждённой тренировкой после выдачи в выбранном периоде. Внутренние данные, не доказательство влияния BOX на активность.</p>
   </div>}
   {totals.issued===0&&<p className="text-sm text-slate-300">За период выдач пока нет. Статистика появится после первых реальных наград.</p>}
   {totals.received>0&&<p className="text-sm">Среднее время до подтверждения получения: {Math.round(totals.receiptSeconds/totals.received/3600*10)/10} ч</p>}
   {totals.expiredPending>0&&<p className="text-sm text-amber-300">Срок истёк, получение не подтверждено: {fmt(totals.expiredPending)} (включены в ожидание или обращения).</p>}
   {mode==='admin'&&!owner&&totals.unlinkedIssued>0&&<p className="text-sm text-amber-300">Из выданных без привязки к аккаунту партнёра: {fmt(totals.unlinkedIssued)}. Видны только администратору.</p>}
   <h4 className="font-bold">По типам подарков</h4>
   {data.groups.map(g=><div key={g.category} className="space-y-1 rounded-xl border border-slate-700 p-3"><div className="flex justify-between gap-2"><strong>{categories[g.category]}</strong><span className="text-sm">{pct(g.received,g.issued)}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-slate-700" aria-hidden="true"><div className="h-full rounded-full bg-lime-400" style={{width:pct(g.received,g.issued)==='—'?'0%':pct(g.received,g.issued)}}/></div><p className="text-xs text-slate-300">Выдано: {fmt(g.issued)} · получено: {fmt(g.received)} · в фонде: {fmt(g.available)}{g.usageConfirmed!==null?' · отметили использование: '+fmt(g.usageConfirmed):''}</p></div>)}
   {totals.needsHelp>0&&<div className="rounded-xl border border-slate-700 p-3 space-y-1"><h4 className="font-bold">Причины открытых обращений</h4>{([['Отказ партнёра',totals.refused],['Не удалось связаться',totals.unreachable],['Несоответствие условий',totals.mismatch],['Другое',totals.other]] as const).map(([label,n])=><div key={label} className="flex justify-between gap-2 text-sm"><span>{label}</span><strong>{fmt(n)}</strong></div>)}</div>}
   <p className="text-xs text-slate-400">Получение подтверждено участником или командой сервиса. Это не число продаж и не оценка выручки. Данные основаны на сохранившихся записях. Обновлено {new Date(data.asOf).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} МСК.</p>
  </>}
 </section>;
}
