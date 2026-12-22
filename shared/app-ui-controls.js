export const uiControlKeys=Object.freeze(['trainers','recovery','leisure','rinks','events','homeEvents','homePartners','homeUpcoming']);
const cityKeys=['spb','khb'];
const all=Object.freeze(Object.fromEntries(uiControlKeys.map(k=>[k,true])));
export const defaultUiControls=Object.freeze({revision:0,cities:Object.freeze({spb:all,khb:Object.freeze({...all})})});
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function parseUiCities(v){
 if(!exact(v,cityKeys)||!cityKeys.every(c=>exact(v[c],uiControlKeys)&&uiControlKeys.every(k=>typeof v[c][k]==='boolean')))throw Error('INVALID_UI_CONTROLS');
 return Object.fromEntries(cityKeys.map(c=>[c,Object.fromEntries(uiControlKeys.map(k=>[k,v[c][k]]))]));
}
export function parseUiControls(v){
 if(!exact(v,['revision','cities'])||!Number.isSafeInteger(v.revision)||v.revision<0||v.revision>2147483647)throw Error('INVALID_UI_CONTROLS');
 return {revision:v.revision,cities:parseUiCities(v.cities)};
}
