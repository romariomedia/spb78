export type SportsCatalogEntry={name:string;active:boolean};
export type SportsCatalog={revision:number;entries:readonly SportsCatalogEntry[]};
export const defaultSportsCatalog:SportsCatalog;
export function validSportName(v:unknown):v is string;
export function parseSportsCatalog(v:unknown):SportsCatalog;
export function packSportsEntries(entries:readonly SportsCatalogEntry[]):string[];
export function activeSports(catalog:SportsCatalog):string[];
