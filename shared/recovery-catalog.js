export const recoveryKinds=Object.freeze(['pool','massage','spa','cold','hyperbaric']);
export const recoveryLabels=Object.freeze({pool:'Бассейн',massage:'Массаж',spa:'SPA / термы',cold:'Холодные купели',hyperbaric:'Барокамера'});
export function parseRecoveryKinds(value){
 if(value==null)return ['massage'];
 if(!Array.isArray(value)||!value.length||value.length>recoveryKinds.length||new Set(value).size!==value.length||value.some(x=>!recoveryKinds.includes(x)))throw Error('RECOVERY_KIND_INVALID');
 return [...value];
}
export function ratingSourceLabel(value){
 try{const h=new URL(value).hostname.toLowerCase();if(h==='yandex.ru'||h.endsWith('.yandex.ru')||h==='yandex.com'||h.endsWith('.yandex.com')||h==='ya.ru'||h==='yandex.by'||h==='yandex.md'||h==='yandex.kz'||h==='yandex.uz')return 'Яндекс Карты';if(h==='2gis.ru'||h.endsWith('.2gis.ru')||h==='2gis.com'||h.endsWith('.2gis.com'))return '2ГИС';if(h==='google.com'||h.endsWith('.google.com')||h==='maps.app.goo.gl')return 'Google Maps';}catch{}
 return 'Внешний источник';
}
