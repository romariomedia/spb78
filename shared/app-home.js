export const homeBlocks=Object.freeze(['activity','actions','shortcuts','upcoming']);
const cities=['spb','khb'];
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export const defaultAppHome=Object.freeze({revision:0,layout:Object.freeze({spb:homeBlocks,khb:Object.freeze([...homeBlocks])}),notices:Object.freeze({spb:null,khb:null})});
const clean=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max&&!/[<>\u0000-\u0009\u000b-\u001f\u202a-\u202e]/u.test(v);
export function parseHomeLayout(v){
 if(!exact(v,cities)||!cities.every(c=>Array.isArray(v[c])&&v[c].length===homeBlocks.length&&homeBlocks.every(k=>v[c].includes(k))))throw Error('INVALID_APP_HOME');
 return Object.fromEntries(cities.map(c=>[c,[...v[c]]]));
}
export function parseHomeNotice(v){
 if(v===null)return null;
 if(!exact(v,['title','body','kind','startsAt','endsAt'])||!clean(v.title,80)||!clean(v.body,480)||!['info','important'].includes(v.kind)||!Number.isSafeInteger(v.startsAt)||!Number.isSafeInteger(v.endsAt)||v.startsAt<1000000000000||v.endsAt>9999999999999||v.endsAt<=v.startsAt||v.endsAt-v.startsAt>90*86400000)throw Error('INVALID_APP_HOME');
 return {title:v.title.trim(),body:v.body.trim(),kind:v.kind,startsAt:v.startsAt,endsAt:v.endsAt};
}
export function parseAppHome(v){
 if(!exact(v,['revision','layout','notices'])||!Number.isSafeInteger(v.revision)||v.revision<0||v.revision>=2147483648||!exact(v.notices,cities))throw Error('INVALID_APP_HOME');
 return {revision:v.revision,layout:parseHomeLayout(v.layout),notices:Object.fromEntries(cities.map(c=>[c,parseHomeNotice(v.notices[c])]))};
}
export const activeHomeNotice=(notice,now)=>notice&&Number.isFinite(now)&&notice.startsAt<=now&&now<notice.endsAt?notice:null;
