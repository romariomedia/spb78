export type DirectoryKind='destination'|'rink'|'event';
export type DirectoryCard={id:string;kind:DirectoryKind;title:string;address:string;description:string;searchText:string;photo:string;photos?:string[];source:string;checkedAt:string;startsAt?:number;eventStatus?:'published'|'cancelled';dateKey?:string;time?:string;sport?:string;league?:string;locationName?:string;ticketUrl?:string;organizerUrl?:string;isMediaLeague?:boolean;region?:'spb'|'lo'|'karelia';format?:string;pace?:string;plan?:string;access?:string;photoCredit?:string;phone?:string;website?:string;hours?:string;priceText?:string;priceCheckedAt?:string;seasonStatus?:string};
export const CITY_DIRECTORY_KINDS:readonly DirectoryKind[];
export function normalizeCityDirectoryCard(kind:DirectoryKind,v:unknown):DirectoryCard;
