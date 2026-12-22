export type AppLimitKey='trainings'|'feed'|'stories'|'friends';
export type AppLimits={revision:number;limits:Record<AppLimitKey,number>};
export const limitSpecs:Readonly<Record<AppLimitKey,Readonly<{min:number;max:number;default:number}>>>;
export const defaultAppLimits:AppLimits;
export function parseAppLimits(v:unknown):AppLimits;
