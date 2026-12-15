import {validBikePeak} from '../../shared/bike-peak.js';
import {gpsSpeedLimit} from '../../shared/run-limits.js';
import {gpsActivityOf,formatRunTime,formatRunPace,type GpsActivity,type PersonalRun} from './runTracking';

export function averageSpeedKmh(durationMs:number,meters:number,activity?:GpsActivity):number|null{
 if(!Number.isFinite(durationMs)||!Number.isFinite(meters)||durationMs<=0||meters<100)return null;
 const value=meters*3600/durationMs;return value>0&&Number.isFinite(value)&&value<=gpsSpeedLimit(activity||'bike')*3.6?value:null;
}
export function formatAverageSpeed(durationMs:number,meters:number,activity?:GpsActivity):string|null{
 const value=averageSpeedKmh(durationMs,meters,activity);return value===null?null:value.toLocaleString('ru-RU',{minimumFractionDigits:1,maximumFractionDigits:1});
}
export function formatBikePeak(v:unknown):string|null{return validBikePeak(v)?v.toLocaleString('ru-RU',{minimumFractionDigits:1,maximumFractionDigits:1}):null;}
export function validEnergyWeight(value:unknown):value is number{return typeof value==='number'&&Number.isFinite(value)&&value>=30&&value<=250;}
export function parseEnergyWeight(text:string):number|undefined{const input=text.trim();if(!/^\d{1,3}(?:[.,]\d{1,2})?$/.test(input))return undefined;const value=Number(input.replace(',','.'));return validEnergyWeight(value)?value:undefined;}
/** Broad speed categories from the 2024 Adult Compendium. Not a medical measurement or a training target. */
export function approximateMet(activity:GpsActivity,speed:number):number|null{
 if(!Number.isFinite(speed))return null;
 if(activity==='bike'){
  if(speed<5||speed>32)return null;
  if(speed<16)return 4;if(speed<19.3)return 6.8;if(speed<22.5)return 8;if(speed<25.7)return 10;return 12;
 }
 if(speed<4.2||speed>20)return null;
 if(speed<6.4)return 3.3;if(speed<6.9)return 6.5;if(speed<8)return 7.8;if(speed<8.8)return 8.5;if(speed<9.7)return 9;if(speed<10.8)return 9.3;if(speed<11.3)return 10.5;if(speed<12.1)return 11;if(speed<12.9)return 11.8;if(speed<13.8)return 12;if(speed<14.5)return 12.5;if(speed<15)return 13;if(speed<17.7)return 14.8;return 16.8;
}
/** Approximate active energy (above resting expenditure), only for a user-entered mass. */
export function estimateActiveKcal(run:Pick<PersonalRun,'activity'|'meters'|'durationMs'|'energyWeightKg'>):number|null{
 if(!validEnergyWeight(run.energyWeightKg)||run.durationMs<60000||run.durationMs>24*3600000)return null;
 const speed=averageSpeedKmh(run.durationMs,run.meters,gpsActivityOf(run));if(speed===null)return null;const met=approximateMet(gpsActivityOf(run),speed);if(met===null)return null;
 const kcal=(met-1)*run.energyWeightKg*run.durationMs/3600000;return kcal>=5?Math.round(kcal/5)*5:null;
}
export function formatActiveKcal(run:Pick<PersonalRun,'activity'|'meters'|'durationMs'|'energyWeightKg'>):string|null{const value=estimateActiveKcal(run);return value===null?null:`≈${value.toLocaleString('ru-RU')}`;}
export function gpsActivityLabel(activity:GpsActivity){return activity==='bike'?'Велопрогулка':'Пробежка';}
export function gpsBrand(activity:GpsActivity){return activity==='bike'?'BIKE':'RUN';}

export function gpsCardMetrics(run:PersonalRun):{label:string;value:string}[]{
 const activity=gpsActivityOf(run),items=[{label:'ВРЕМЯ',value:formatRunTime(run.durationMs)},{label:'СР. СКОРОСТЬ · КМ/Ч',value:formatAverageSpeed(run.durationMs,run.meters,activity)||'—'}];
 if(activity==='run')items.push({label:'ТЕМП · МИН/КМ',value:formatRunPace(run.durationMs,run.meters)||'—'});
 if(activity==='bike'&&validBikePeak(run.maxSpeedKmh))items.push({label:'МАКС. GPS · КМ/Ч',value:formatBikePeak(run.maxSpeedKmh)!});
 items.push({label:'АКТ. ККАЛ · ОЦЕНКА',value:formatActiveKcal(run)||'—'});return items;
}
