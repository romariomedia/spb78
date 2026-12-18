export const MEDAL_POLICY: Readonly<Record<'bronze'|'silver'|'gold',Readonly<{loginDays:number;workouts:number;rewardDays:number;windowDays:number|null}>>>;
export function shiftMedalDay(day:string,offset:number):string;
export function goldWindowStart(today:string):string;
