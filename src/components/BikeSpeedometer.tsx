import {useEffect,useId,useState} from 'react';
import {Bike,Clock,Gauge,MapPin,Route} from 'lucide-react';
import {bikeSpeedReading,type BikeSpeed} from '../lib/bikeSpeed';
import {formatAverageSpeed,formatActiveKcal} from '../lib/gpsActivityMetrics';
import {formatRunTime} from '../lib/runTracking';
type Props={speed:BikeSpeed;tracePeak:number|null;mode:'locating'|'running'|'paused';meters:number;duration:number;accuracy?:number;weight?:number};
const num=(v:number|null)=>v===null?'—':v.toLocaleString('ru-RU',{minimumFractionDigits:1,maximumFractionDigits:1});
const polar=(r:number,a:number)=>({x:160+r*Math.cos(a*Math.PI/180),y:160+r*Math.sin(a*Math.PI/180)});
const ticks=Array.from({length:41},(_,i)=>({i,outer:polar(104,135+i*6.75),inner:polar(i%10===0?91:98,135+i*6.75)}));
const numbers=[0,20,40,60,80].map(v=>({v,...polar(77,135+270*v/80)}));
const a=polar(128,135),b=polar(128,405),arc='M '+a.x+' '+a.y+' A 128 128 0 1 1 '+b.x+' '+b.y;
export function BikeSpeedometer({speed,tracePeak,mode,meters,duration,accuracy,weight}:Props){
 const gradient=useId(),[clock,setClock]=useState(Date.now);
 useEffect(()=>{setClock(Date.now());if(mode==='paused')return;const t=window.setInterval(()=>setClock(Date.now()),500);return()=>window.clearInterval(t);},[mode]);
 const current=mode==='running'?bikeSpeedReading(speed,Math.max(clock,speed.at)):null;
 const percent=Math.max(0,Math.min(100,(current??0)/80*100)),weak=accuracy!==undefined&&accuracy>25;
 const status=mode==='paused'?'НА ПАУЗЕ':mode==='locating'?'ПОИСК GPS':current===null?'ОЖИДАНИЕ GPS':'ЗАПИСЬ GPS';
 return <section className="sb-elite-card sb-bike-speedometer" aria-label="Спидометр SB78 BIKE" data-mode={mode} data-signal={current===null?'waiting':'live'}>
  <header className="sb-bike-speed-head"><span><Bike size={18}/>{status}</span><small><MapPin size={14}/>{weak?'Слабый GPS':accuracy===undefined?'GPS':'± '+Math.round(accuracy)+' м'}</small></header>
  <div className="sb-bike-dial" role="img" aria-label={'Текущая скорость '+(current===null?'недоступна':num(current)+' км/ч')}>
   <svg viewBox="0 0 320 280" aria-hidden="true">
    <defs><linearGradient id={gradient} x1="0%" y1="100%" x2="100%" y2="0%"><stop offset="0%" stopColor="var(--sb-elite-accent)" stopOpacity=".5"/><stop offset="100%" stopColor="var(--sb-elite-accent)"/></linearGradient></defs>
    <path d={arc} className="sb-bike-ring-track" fill="none" strokeWidth="13" strokeLinecap="round"/>
    <path d={arc} className="sb-bike-ring-glow" fill="none" stroke="var(--sb-elite-accent)" strokeWidth="12" strokeLinecap="round" pathLength="100" strokeDasharray={percent+' 100'} opacity={percent>0?1:0}/>
    <path d={arc} className="sb-bike-ring-value" fill="none" stroke={'url(#'+gradient+')'} strokeWidth="10" strokeLinecap="round" pathLength="100" strokeDasharray={percent+' 100'} opacity={percent>0?1:0}/>
    {ticks.map(({i,outer,inner})=><line key={i} x1={outer.x} y1={outer.y} x2={inner.x} y2={inner.y} strokeWidth={i%10===0?2.4:1.2} className={current!==null&&i*2<=current?'sb-bike-tick is-active':'sb-bike-tick'}/>)}
    {numbers.map(({v,x,y})=><text key={v} x={x} y={y+4} className="sb-bike-scale" textAnchor="middle">{v}</text>)}
    <text x="160" y="126" textAnchor="middle" className="sb-bike-dial-label">СКОРОСТЬ</text><text x="160" y="183" textAnchor="middle" className="sb-bike-dial-number">{num(current)}</text><text x="160" y="206" textAnchor="middle" className="sb-bike-dial-unit">КМ/Ч</text><text x="160" y="264" textAnchor="middle" className="sb-bike-dial-label">SB78 PERFORMANCE</text>
   </svg>
  </div>
  <div className="sb-bike-speed-stats"><div><Gauge size={17}/><small>СРЕДНЯЯ · КМ/Ч</small><strong>{formatAverageSpeed(duration,meters,'bike')||'—'}</strong></div><div><Gauge size={17}/><small>МАКС. · КМ/Ч*</small><strong>{num(tracePeak)}</strong></div><div><Route size={17}/><small>ДИСТАНЦИЯ · КМ</small><strong>{(meters/1000).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})}</strong></div><div><Clock size={17}/><small>ВРЕМЯ</small><strong>{formatRunTime(duration)}</strong></div></div>
  <p className="sb-elite-muted sb-bike-footnote">* Максимальная скорость подтверждается двумя последовательными участками GPS-трека. {formatActiveKcal({activity:'bike',meters,durationMs:duration,energyWeightKg:weight})? 'Активные ккал: '+formatActiveKcal({activity:'bike',meters,durationMs:duration,energyWeightKg:weight})+'. ':''}При потере сигнала скорость не удерживается. Смотрите на дорогу.</p>
 </section>;
}
