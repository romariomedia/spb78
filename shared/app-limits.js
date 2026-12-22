export const limitSpecs=Object.freeze({
 trainings:Object.freeze({min:1,max:30,default:20}),
 feed:Object.freeze({min:1,max:20,default:10}),
 stories:Object.freeze({min:1,max:10,default:5}),
 friends:Object.freeze({min:1,max:40,default:20})
});
const keys=Object.keys(limitSpecs);
export const defaultAppLimits=Object.freeze({revision:0,limits:Object.freeze(Object.fromEntries(keys.map(k=>[k,limitSpecs[k].default])))});
const exact=(v,k)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
export function parseAppLimits(v){
 if(!exact(v,['revision','limits'])||!Number.isSafeInteger(v.revision)||v.revision<0||v.revision>2147483647||!exact(v.limits,keys)||!keys.every(k=>Number.isSafeInteger(v.limits[k])&&v.limits[k]>=limitSpecs[k].min&&v.limits[k]<=limitSpecs[k].max))throw Error('INVALID_APP_LIMITS');
 return {revision:v.revision,limits:Object.fromEntries(keys.map(k=>[k,v.limits[k]]))};
}
