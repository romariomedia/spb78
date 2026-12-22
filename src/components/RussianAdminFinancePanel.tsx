import {RussianAdminNpdRegistry} from './RussianAdminNpdRegistry';
import {useEffect,useRef,useState} from 'react';
import {type FinanceFunding,type RussianAdminClient} from '../services/russianAdmin';
type Props={source:RussianAdminClient;onExpired:()=>void;onGuardChange:(blocked:boolean)=>void};
type Dashboard=Awaited<ReturnType<RussianAdminClient['financeDashboard']>>;
type Reviews=Awaited<ReturnType<RussianAdminClient['financeReviews']>>;
type Costs=Awaited<ReturnType<RussianAdminClient['financeCosts']>>;
type Cost=Costs['items'][number];
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm';
const money=(n:number)=>new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB'}).format(n/100);
const date=(v:string|null)=>v?new Date(v).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'}):'—';
const reasons:Record<string,string>={refund_before_fulfillment:'Возврат до начисления',refund_after_fulfillment:'Возврат после начисления',account_unavailable:'Недоступный аккаунт',unknown:'Требуется сверка'};
const fundingLabels={platform:'Расход SB78',partner:'Полностью за счёт партнёра',unknown:'Не подтверждена'};
function Metric({label,value,detail}:{label:string;value:string|number;detail?:string}){return <div className="min-w-0 rounded-xl border border-white/10 bg-white/5 p-3"><p className="text-xs text-slate-300">{label}</p><p className="text-xl font-bold break-words">{value}</p>{detail&&<p className="text-xs text-slate-400">{detail}</p>}</div>;}
export function RussianAdminFinancePanel({source,onExpired,onGuardChange}:Props){
 const [days,setDays]=useState<7|30|90>(30),[rev,setRev]=useState(0),[dashboard,setDashboard]=useState<Dashboard|null>(null),[reviews,setReviews]=useState<Reviews|null>(null),[costs,setCosts]=useState<Costs|null>(null);
 const [reviewCursor,setReviewCursor]=useState<string|null>(null),[costCursor,setCostCursor]=useState<string|null>(null),[filter,setFilter]=useState<'all'|'unknown'|'issued'>('unknown');
 const [errors,setErrors]=useState<Record<string,string>>({}),[notice,setNotice]=useState(''),[selected,setSelected]=useState<Cost|null>(null),[funding,setFunding]=useState<FinanceFunding>('unknown'),[amount,setAmount]=useState(''),[reason,setReason]=useState(''),[busy,setBusy]=useState(false);
 const [npdGuard,setNpdGuard]=useState(false);
 const life=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[source]);
 useEffect(()=>{onGuardChange(!!selected||busy||npdGuard);return()=>onGuardChange(false);},[selected,busy,npdGuard,onGuardChange]);
 useEffect(()=>{if(!selected&&!busy&&!npdGuard)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[selected,busy,npdGuard]);
 function fail(key:string,e:unknown){if(!source.getSession()){onExpired();return;}setErrors(old=>({...old,[key]:e instanceof Error?e.message:'Не удалось загрузить данные.'}));}
 useEffect(()=>{const c=new AbortController();setDashboard(null);setErrors(old=>({...old,dashboard:''}));source.financeDashboard(days,c.signal).then(r=>{if(!c.signal.aborted)setDashboard(r);}).catch(e=>{if(!c.signal.aborted)fail('dashboard',e);});return()=>c.abort();},[source,days,rev]);
 useEffect(()=>{const c=new AbortController();setReviews(null);setErrors(old=>({...old,reviews:''}));source.financeReviews(reviewCursor,c.signal).then(r=>{if(!c.signal.aborted)setReviews(r);}).catch(e=>{if(!c.signal.aborted)fail('reviews',e);});return()=>c.abort();},[source,reviewCursor,rev]);
 useEffect(()=>{const c=new AbortController();setCosts(null);setErrors(old=>({...old,costs:''}));source.financeCosts({cursor:costCursor,filter},c.signal).then(r=>{if(!c.signal.aborted)setCosts(r);}).catch(e=>{if(!c.signal.aborted)fail('costs',e);});return()=>c.abort();},[source,costCursor,filter,rev]);
 function edit(x:Cost){setSelected(x);setFunding(x.funding);setAmount(x.costKopecks===null?'':(x.costKopecks/100).toFixed(2));setReason('');setErrors(old=>({...old,save:''}));setNotice('');}
 const parsed=/^\d{1,7}(?:[.,]\d{1,2})?$/.test(amount.trim())?Math.round(Number(amount.replace(',','.'))*100):null;
 const value=funding==='unknown'?null:funding==='partner'?0:parsed;
 const canSave=reason.trim().length>=5&&(funding!=='platform'||parsed!==null&&parsed<=100000000);
 async function save(){
  const c=life.current;if(!c||!selected||lock.current||!canSave||!window.confirm('Записать подтверждённую стоимость? История предыдущих записей сохранится.'))return;
  lock.current=true;setBusy(true);setErrors(old=>({...old,save:''}));
  try{await source.recordFinanceCost({id:selected.id,revision:selected.revision,funding,costKopecks:value,reason,confirmed:true},c.signal);if(!c.signal.aborted){setSelected(null);setNotice('Стоимость записана в журнал.');setCostCursor(null);setRev(x=>x+1);}}
  catch(e){if(!c.signal.aborted)fail('save',e);}
  finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}
 }
 return <section className="sb-elite-card p-4 space-y-5">
  <header><h2 className="text-xl font-black">Финансовый контроль</h2><p className="text-sm text-slate-300">Тестовые расчёты, обязательства BOX и подтверждённые прямые расходы. Реальные платежи и возвраты не подключены.</p></header>
  <RussianAdminNpdRegistry source={source} onExpired={onExpired} onGuardChange={setNpdGuard}/>
  <div className="flex flex-wrap gap-2"><select aria-label="Период отчёта" className={field} disabled={busy||!!selected} value={days} onChange={e=>setDays(Number(e.target.value) as 7|30|90)}><option value={7}>7 дней</option><option value={30}>30 дней</option><option value={90}>90 дней</option></select><button className="sb-profile-outline" disabled={busy||!!selected} onClick={()=>setRev(x=>x+1)}>Обновить</button></div>
  {errors.dashboard?<p role="alert">{errors.dashboard}</p>:!dashboard?<p role="status">Загрузка отчёта…</p>:<>
   <p className="text-xs text-slate-400">{date(dashboard.since)} — {date(dashboard.asOf)} МСК</p>
   <h3 className="font-bold">Premium · тестовый контур</h3>
   <div className="grid grid-cols-2 gap-2">
    <Metric label="Тестовые оплаты" value={money(dashboard.payments.testCapturedKopecks)} detail={dashboard.payments.capturedCount+' проверенных оплат'}/>
    <Metric label="Подтверждённые тестовые возвраты" value={money(dashboard.payments.observedRefundKopecks)} detail={dashboard.payments.refundUnknown?dashboard.payments.refundUnknown+' оплат без данных о возврате':'По когорте обработанных оплат'}/>
    <Metric label="Требуют проверки" value={dashboard.payments.reviewCases} detail="За всё время"/>
    <Metric label="Реальная выручка" value="Нет данных" detail="Не равна тестовому обороту"/>
   </div>
   <p className="text-xs text-slate-300">Создано намерений: {dashboard.payments.intents} · ожидают: {dashboard.payments.pending} · отменено: {dashboard.payments.cancelled} · начислено: {dashboard.payments.fulfilled} · ручная проверка: {dashboard.payments.manualReview}</p>
   <h3 className="font-bold">BOX · расходы и обязательства</h3>
   <div className="grid grid-cols-2 gap-2">
    <Metric label="Выдано внешних призов" value={dashboard.box.externalIssued}/>
    <Metric label="Известные прямые расходы" value={money(dashboard.box.knownCostKopecks)} detail={dashboard.box.knownCostCount+' призов с подтверждённой стоимостью'}/>
    <Metric label="Стоимость неизвестна" value={dashboard.box.unknownCostCount} detail="Не включены в сумму"/>
    <Metric label="Не подтверждено получение" value={dashboard.box.outstanding} detail={dashboard.box.partnerOutstanding+' с атрибуцией партнёра · за всё время'}/>
    <Metric label="Открытые обращения" value={dashboard.box.openReports} detail="За всё время"/>
    <Metric label="Подарочные дни BOX" value={dashboard.box.boxPremiumDays+' дней'} detail={dashboard.box.premiumIssued+' призов Premium'}/>
   </div>
   {dashboard.box.anonymizedIssued>0&&<p className="text-xs">Анонимные выдачи после удаления аккаунтов: {dashboard.box.anonymizedIssued}. Статус получения неизвестен.</p>}
   <p className="text-xs text-slate-400">Известная стоимость не является полной себестоимостью или прибылью. Суммы учитывают последнюю подтверждённую стоимость.</p>
   <h3 className="font-bold">Подарочные дни Premium</h3><div className="grid grid-cols-2 gap-2">
    <Metric label="Медали · выдано" value={dashboard.gifts.medalDaysIssued}/>
    <Metric label="Медали · активировано" value={dashboard.gifts.medalDaysRedeemed}/>
    <Metric label="Партнёры · выдано / активировано" value={dashboard.gifts.partnerDaysIssued+' / '+dashboard.gifts.partnerDaysRedeemed}/>
    <Metric label="BOX · активировано" value={dashboard.gifts.boxDaysRedeemed}/>
   </div>
  </>}
  <section className="space-y-2"><h3 className="font-bold">Тестовые платежи на ручной проверке</h3><p className="text-xs text-slate-400">Только просмотр. Эта очередь не отменяет подписки и не инициирует возврат.</p>
   {errors.reviews?<p role="alert">{errors.reviews}</p>:!reviews?<p>Загрузка…</p>:reviews.items.length===0?<p>Нет записей на этой странице.</p>:reviews.items.map(x=><article key={x.intentId} className="rounded-xl border border-slate-700 p-3 space-y-1"><strong>{reasons[x.reason]}</strong><p>{money(x.amountKopecks)} · возврат: {x.refundedKopecks===null?'нет данных':money(x.refundedKopecks)}</p><p className="text-xs break-all">Intent: {x.intentId} · аккаунт: {x.userId??'удалён'}</p><p className="text-xs">{x.state==='fulfilled'?'Premium был начислен':'Начисление не выполнено'} · {date(x.observedAt)}</p></article>)}
   <div className="flex flex-wrap gap-2">{reviewCursor&&<button className="sb-profile-outline" onClick={()=>setReviewCursor(null)}>В начало</button>}{reviews?.nextCursor&&<button className="sb-profile-outline" onClick={()=>setReviewCursor(reviews.nextCursor)}>Далее</button>}</div>
  </section>
  <section className="space-y-2"><h3 className="font-bold">Стоимость призов</h3><p className="text-xs text-slate-400">Укажите подтверждённые расходы SB78 на конкретный внешний приз. Не номинальную скидку или розничную цену.</p>
   <select aria-label="Фильтр затрат" className={field} disabled={busy||!!selected} value={filter} onChange={e=>{setFilter(e.target.value as typeof filter);setCostCursor(null);}}><option value="unknown">Стоимость неизвестна</option><option value="issued">Выданные призы</option><option value="all">Все внешние призы</option></select>
   {notice&&<p role="status">{notice}</p>}
   {selected&&<article className="rounded-xl border border-lime-300/30 p-3 space-y-2"><h4 className="font-bold break-words">{selected.title}</h4>
    <label className="text-xs">Покрытие<select className={field} disabled={busy} value={funding} onChange={e=>setFunding(e.target.value as FinanceFunding)}>{(Object.keys(fundingLabels) as FinanceFunding[]).map(k=><option key={k} value={k}>{fundingLabels[k]}</option>)}</select></label>
    {funding==='platform'&&<label className="text-xs">Расход, ₽ <input className={field} disabled={busy} inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0,00"/></label>}
    {funding==='partner'&&<p>Подтверждённый расход SB78 — 0 ₽.</p>}
    <label className="text-xs">Основание записи<textarea className={field} disabled={busy} maxLength={300} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Номер документа или подтверждение партнёра"/></label>
    {errors.save&&<p role="alert">{errors.save}</p>}<div className="flex flex-wrap gap-2"><button className="sb-elite-action" disabled={busy||!canSave} onClick={()=>void save()}>Подтвердить стоимость</button><button className="sb-profile-outline" disabled={busy} onClick={()=>setSelected(null)}>Отмена</button></div>
   </article>}
   {errors.costs?<p role="alert">{errors.costs}</p>:!costs?<p>Загрузка…</p>:costs.items.length===0?<p>Нет призов на этой странице.</p>:costs.items.map(x=><article key={x.id} className="rounded-xl border border-slate-700 p-3 space-y-1"><strong className="break-words">{x.title}</strong><p className="text-xs break-words">{x.provider??'Партнёр не указан'} · {x.issuedAt?'Выдан '+date(x.issuedAt):'Не выдан'}</p><p>{x.costKopecks===null?'Стоимость неизвестна':money(x.costKopecks)} · {fundingLabels[x.funding]}</p>{x.revision>0&&<p className="text-xs break-words">Версия {x.revision} · {date(x.recordedAt)} · {x.reason}</p>}<button disabled={busy||!!selected} className="sb-profile-outline" onClick={()=>edit(x)}>Записать стоимость</button></article>)}
   <div className="flex flex-wrap gap-2">{costCursor&&<button className="sb-profile-outline" disabled={busy||!!selected} onClick={()=>setCostCursor(null)}>В начало</button>}{costs?.nextCursor&&<button className="sb-profile-outline" disabled={busy||!!selected} onClick={()=>setCostCursor(costs.nextCursor)}>Далее</button>}</div>
  </section>
 </section>;
}
