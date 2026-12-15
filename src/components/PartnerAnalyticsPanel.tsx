import {useState} from 'react';
import {BarChart3,Eye,MousePointer2,Users} from 'lucide-react';
import type {BusinessEntry} from '../services/russianBusiness';
import {partnerPeriod,partnerChart,type PartnerMetric} from '../services/partnerAnalytics';
const fmt=(n:number)=>n.toLocaleString('ru-RU');
const pct=(n:number|null)=>n===null?'—':fmt(n)+'%';
const short=(day:string)=>day.slice(8,10)+'.'+day.slice(5,7);
const metrics=[{key:'views',label:'Просмотры',Icon:Eye},{key:'clicks',label:'Переходы',Icon:MousePointer2},{key:'leads',label:'Лиды',Icon:Users}] as const;
export function PartnerAnalyticsPanel({entries,loading,generatedAt,hasMore,hasPrevious,onNext,onFirst}:{entries:BusinessEntry[]|null;loading:boolean;generatedAt:string|null;hasMore:boolean;hasPrevious:boolean;onNext:()=>void;onFirst:()=>void}){
 const [days,setDays]=useState<7|30>(30),[metric,setMetric]=useState<PartnerMetric>('views'),[selected,setSelected]=useState('');
 const item=entries?.find(x=>x.subjectType+':'+x.subjectId===selected)??entries?.[0];
 const period=item?partnerPeriod(item.series,days):null,chart=period?partnerChart(period.rows,metric):null;
 const [chosen,setChosen]=useState<{key:string;day:string}|null>(null);
 const chosenDay=chosen?.key===item?.subjectType+':'+item?.subjectId?period?.rows.find(r=>r.day===chosen?.day):undefined;
 const focus=chosenDay??period?.rows.at(-1),metricLabel=metrics.find(x=>x.key===metric)!.label;
 return <div className="sb-business-stack"><header className="sb-business-heading"><div><p className="sb-business-eyebrow">BUSINESS INSIGHTS</p><h3>Аналитика размещений</h3></div><div className="sb-business-period" aria-label="Период">{([7,30] as const).map(n=><button key={n} aria-pressed={days===n} onClick={()=>{setDays(n);setChosen(null);}}>{n} дней</button>)}</div></header>
 {loading?<div className="sb-business-empty" role="status"><BarChart3 size={28}/><strong>Загружаем статистику…</strong></div>:entries===null?<p className="sb-business-muted">Статистика недоступна. Обновите кабинет.</p>:!item||!period||!chart?<div className="sb-business-empty"><BarChart3 size={30}/><strong>Пока нет размещений</strong><p className="sb-business-muted">После подключения карточки здесь появятся её показатели.</p></div>:<>
 <label className="sb-business-field">Размещение<select value={item.subjectType+':'+item.subjectId} onChange={e=>{setSelected(e.target.value);setChosen(null);}}>{entries.map(x=><option key={x.subjectType+':'+x.subjectId} value={x.subjectType+':'+x.subjectId}>{x.label}</option>)}</select></label>
 <div className="sb-business-kpis sb-business-metric-select">{metrics.map(({key,label,Icon})=><button key={key} aria-pressed={metric===key} onClick={()=>{setMetric(key);setChosen(null);}}><Icon size={17}/><small>{label}</small><strong>{fmt(period.totals[key])}</strong></button>)}</div>
 <div className="sb-business-rate-grid"><div><small>CTR · переход / просмотр</small><strong>{pct(period.ctr)}</strong></div><div><small>Лид / просмотр</small><strong>{pct(period.conversion)}</strong></div></div>
 <div className="sb-business-graph"><div className="sb-business-heading"><div><h4>{metricLabel}</h4><small>{short(period.rows[0]!.day)} — {short(period.rows.at(-1)!.day)} · МСК</small></div>{focus&&<div className="sb-business-day-value"><small>{short(focus.day)}</small><strong>{fmt(focus[metric])}</strong></div>}</div>
 <svg viewBox="0 0 300 108" className="sb-business-graph-svg" role="img" aria-label={metricLabel+' за '+days+' дней'}>{[20,45,70,95].map(y=><line key={y} x1={0} x2={300} y1={y} y2={y} stroke="currentColor" opacity=".14"/>)}{chart.bars.map((r,i)=>{const slot=300/chart.bars.length,h=r.ratio*75;return <rect key={r.day} x={i*slot+slot*.16} y={95-h} width={slot*.68} height={h} rx={2} fill="currentColor" opacity={r.day===focus?.day?1:.55}><title>{r.day+': '+r.value}</title></rect>;})}</svg>
 <label className="sb-business-field">День графика<select value={focus?.day??''} onChange={e=>setChosen({key:item.subjectType+':'+item.subjectId,day:e.target.value})}>{period.rows.map(r=><option key={r.day} value={r.day}>{short(r.day)} · {fmt(r[metric])}</option>)}</select></label>
 {period.totals[metric]===0&&<p className="sb-business-muted">За выбранный период таких взаимодействий не зарегистрировано.</p>}
 </div>
 <div className="sb-business-pilot"><strong>{item.adminPaused?'Размещение приостановлено':item.allowed?'Доступ к размещению активен':'Доступ к размещению ограничен'}</strong><p className="sb-business-muted">Срок: {item.activeUntil?new Date(item.activeUntil).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'}):'не установлен'}{item.expiresSoon?' · истекает скоро':''}</p>{item.isPromoted&&<p className="sb-business-muted">Продвижение активно.</p>}</div>
 <div className="sb-business-rate-grid"><div><small>Платежи за размещение · 30 дней</small><strong>{fmt(item.finance.revenue30Rub)} ₽</strong></div>{(item.finance.testVolume30Rub>0||item.finance.testManualReview30>0)&&<div><small>Тестовый оборот · 30 дней</small><strong>{fmt(item.finance.testVolume30Rub)} ₽</strong><small>На проверке: {item.finance.testManualReview30}</small></div>}</div>
 <p className="sb-business-muted">Показатели учитывают взаимодействия по пользователю, карточке, действию, цели и дню, а не уникальных посетителей или продажи. Один просмотр может сопровождаться несколькими переходами, поэтому CTR может превышать 100%. Лиды — зарегистрированные целевые действия. Платежи — оплата размещения платформе, не выручка бизнеса. При отсутствии просмотров CTR и конверсия не рассчитываются.{generatedAt?' Обновлено '+new Date(generatedAt).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})+' МСК.':''}</p>
 </>}
 <div className="sb-business-heading">{hasPrevious&&<button className="sb-profile-outline" disabled={loading} onClick={onFirst}>В начало</button>}{hasMore&&<button className="sb-profile-outline" disabled={loading} onClick={onNext}>Следующая страница</button>}</div></div>;
}
