import {distanceMeters,type RunPoint} from './runTracking';
import {MAX_BIKE_SPEED} from '../../shared/run-limits.js';
export const BIKE_SPEED_MAX_KMH=MAX_BIKE_SPEED*3.6;
export const BIKE_SPEED_FRESH_MS=6000;
export type BikeFix=RunPoint&{speed?:number|null};
export type BikeSpeed={fix:BikeFix|null;at:number;kmh:number|null;peak:number|null};
export const emptyBikeSpeed=():BikeSpeed=>({fix:null,at:0,kmh:null,peak:null});
export const suspendBikeSpeed=(s:BikeSpeed):BikeSpeed=>({...s,fix:null,at:0,kmh:null});
export function bikeSpeedReading(s:BikeSpeed,now:number){return s.kmh!==null&&now>=s.at&&now-s.at<=BIKE_SPEED_FRESH_MS?s.kmh:null;}
/** Local display only; never used to award distance, eligibility or prizes. */
export function updateBikeSpeed(s:BikeSpeed,p:BikeFix,now:number):BikeSpeed{
 if(![p.lat,p.lng,p.at,p.accuracy,now].every(Number.isFinite)||Math.abs(p.lat)>90||Math.abs(p.lng)>180||p.accuracy<0||p.accuracy>25||p.at>now||now-p.at>BIKE_SPEED_FRESH_MS)return suspendBikeSpeed(s);
 const last=s.fix;
 if(last&&p.at<=last.at)return s;
 const dt=last?(p.at-last.at)/1000:0,contiguous=!!last&&last.segment===p.segment&&dt>=0.5&&dt<=BIKE_SPEED_FRESH_MS/1000;
 const movement=contiguous&&last?distanceMeters(last,p):null;
 if(movement!==null&&movement/dt>MAX_BIKE_SPEED+Math.min(5,(p.accuracy+last!.accuracy)/dt))return {...s,fix:p,kmh:null,at:0};
 let ms:number|null=null;
 if(typeof p.speed==='number'&&Number.isFinite(p.speed)&&p.speed>=0&&p.speed<=MAX_BIKE_SPEED)ms=p.speed;
 else if(movement!==null&&last){
  if(movement<=Math.max(3,(p.accuracy+last.accuracy)/2))ms=0;
  else if(movement/dt<=MAX_BIKE_SPEED)ms=movement/dt;
 }
 if(ms===null)return {...s,fix:p,kmh:null,at:0};
 const fresh=bikeSpeedReading(s,p.at),raw=ms<0.5?0:ms*3.6;
 const kmh=raw===0?0:fresh===null||!contiguous?raw:0.65*raw+0.35*fresh;
 return {fix:p,at:p.at,kmh,peak:Math.max(s.peak??0,kmh)};
}
