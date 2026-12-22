export type UiControlKey='trainers'|'recovery'|'leisure'|'rinks'|'events'|'homeEvents'|'homePartners'|'homeUpcoming';
export type UiCityControls=Record<UiControlKey,boolean>;
export type UiCities=Record<'spb'|'khb',UiCityControls>;
export type UiControls={revision:number;cities:UiCities};
export const uiControlKeys:readonly UiControlKey[];
export const defaultUiControls:UiControls;
export function parseUiCities(v:unknown):UiCities;
export function parseUiControls(v:unknown):UiControls;
