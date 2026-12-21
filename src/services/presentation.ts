import builtins from '../../shared/presentation-defaults.json';

export const defaults:Record<string,{title:string;body:string;tag?:string}>=builtins;
export type Item={slot:string;revision:number;title:string;body:string;tag:string;photoId:string|null};
export function defaultItem(slot:string):Item{
 const {title,body,tag=''}=defaults[slot]!;
 return {slot,title,body,tag,photoId:null,revision:0};
}
export function parsePresentation(raw:unknown):Record<string,Item>{
 const rows=(raw as {items?:unknown})?.items;
 if(!Array.isArray(rows))throw Error('Не удалось получить оформление.');
 const result:Record<string,Item>={};
 for(const r of rows){
  if(typeof r?.slot!=='string'||!Object.prototype.hasOwnProperty.call(defaults,r.slot))continue;
  const {slot,revision,title,body,tag,photoId}=r;
  if(!Number.isSafeInteger(revision)||revision<1)throw Error('Ошибка версии оформления.');
  if(title===null&&body===null){result[slot]={...defaultItem(slot),revision};continue;}
  if(typeof title!=='string'||!title.trim()||typeof body!=='string'||!body.trim()||
   (slot.startsWith('tour.')&&typeof tag!=='string')||
   (photoId!=null&&(typeof photoId!=='string'||!/^[a-f0-9]{64}$/.test(photoId))))throw Error('Ошибка данных оформления.');
  result[slot]={slot,revision,title,body,tag:typeof tag==='string'?tag:'',photoId:photoId??null};
 }
 return result;
}
