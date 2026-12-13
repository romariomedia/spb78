import type {MedalProgress} from './medals';
import {MEDAL_TIERS,TIER_ORDER} from './medals';

export const MEDALS_PER_LEVEL=7;
export const PROFILE_LEVEL_BANDS=[
 {name:'Новичок',from:1,to:5},{name:'Любитель',from:6,to:10},{name:'Атлет',from:11,to:15},
 {name:'Продвинутый',from:16,to:20},{name:'Эксперт',from:21,to:25},{name:'Профи',from:26,to:30}
] as const;
/** Existing UI level formula, not an XP or reward entitlement. Values beyond 30 stay uncapped. */
export function profileActivityProgress(p:MedalProgress){
 const total=TIER_ORDER.reduce((n,t)=>{const v=Number(p.totals?.[t]);return n+(Number.isFinite(v)?Math.max(0,Math.floor(v)):0);},0);
 const level=Math.floor(total/MEDALS_PER_LEVEL)+1;
 const band=PROFILE_LEVEL_BANDS.find(b=>level>=b.from&&level<=b.to)||PROFILE_LEVEL_BANDS[PROFILE_LEVEL_BANDS.length-1]!;
 const earned=total%MEDALS_PER_LEVEL;
 return {total,level,band,earned,remaining:MEDALS_PER_LEVEL-earned,levels:PROFILE_LEVEL_BANDS.map(b=>({...b,items:Array.from({length:5},(_,i)=>{const value=b.from+i;return {value,medals:(value-1)*MEDALS_PER_LEVEL,state:value===level?'current':value<level?'earned':'future'};})}))};
}
/** Reward days are attached to backend-supported medal cycles, not to visual ranks. */
export const cycleRewards=TIER_ORDER.map(t=>({tier:t,...MEDAL_TIERS[t]}));
export function boxTierState(required:number,workouts:number,claimed:number[],premium:boolean,beta:boolean,enabled:boolean,pending:boolean){
 const obtained=claimed.includes(required);
 const remaining=Math.max(0,required-workouts);
 const canOpen=enabled&&!beta&&premium&&!obtained&&remaining===0&&!pending;
 return {obtained,remaining,canOpen,label:obtained?'Получено':!enabled?'Временно недоступен':beta?'С 1 января 2027':!premium?'Требуется Premium':remaining>0?`Осталось ${remaining} трен.`:pending?'Подождите…':'Открыть BOX'};
}
