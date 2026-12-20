import {normalizeReferralCode} from './referral-policy.js';
import {DEVICE_TEST_ORIGIN} from './russian-device-test.js';

export const PUBLIC_REFERRAL_ORIGIN='https://sportbuddy78.pro';
export const REFERRAL_PATH='/invite';
// Exact closed-stage browser origins; never construct a share URL from an
// arbitrary Host header, user-provided origin, or an external redirect.
const PRIVATE_WEB_ORIGINS=new Set(['http://127.0.0.1:3013','http://127.0.0.1:4173']);
export function referralLink(code,origin){
 const c=normalizeReferralCode(code);
 if(!c||!PRIVATE_WEB_ORIGINS.has(origin)&&origin!==PUBLIC_REFERRAL_ORIGIN&&origin!==DEVICE_TEST_ORIGIN)return null;
 return origin+REFERRAL_PATH+'?ref='+c;
}
/** Strict, single-parameter, exact-origin link. No redirects, fragment,
 * credentials, arbitrary port, normalized path traversal or lookalike domains. */
export function parseReferralLink(value,{scope,legacyRoot=false}={}){
 if(typeof value!=='string'||value.length>240||value!==value.trim())return null;
 let url;try{url=new URL(value);}catch{return null;}
 const allowed=scope==='public'?url.origin===PUBLIC_REFERRAL_ORIGIN:
  scope==='private-web'?PRIVATE_WEB_ORIGINS.has(url.origin):
  scope==='private-native'?url.origin===DEVICE_TEST_ORIGIN:false;
 if(!allowed||url.username||url.password||url.hash||url.pathname!==REFERRAL_PATH&&!(legacyRoot&&url.pathname==='/'))return null;
 if(value!==url.origin+url.pathname+url.search)return null;
 const match=/^\?ref=(SB78R-[A-F0-9]{20})$/i.exec(url.search);
 return match?normalizeReferralCode(match[1])||null:null;
}
/** Closed stage may display only a loopback browser link; Android tests cannot
 * accidentally share public invitations. A future public server must explicitly
 * authorize public mode, and the migrated app must also be in public scope. */
export function shareReferralLink(code,linkMode,{scope,origin}={}){
 if(linkMode==='private'&&scope==='private-web'&&PRIVATE_WEB_ORIGINS.has(origin))return referralLink(code,origin);
 if(linkMode==='public'&&(scope==='public-native'||scope==='public-web'&&origin===PUBLIC_REFERRAL_ORIGIN))return referralLink(code,PUBLIC_REFERRAL_ORIGIN);
 return null;
}
/** First incoming invitation wins until registration is edited by the user.
 * Links opened while signed in are ignored and never carried into logout. */
export function createReferralInbox({isSignedIn=()=>false}={}){
 let code=null,seenAccount=false;const listeners=new Set();
 const emit=()=>{for(const listener of listeners)listener();};
 return Object.freeze({
  getSnapshot:()=>code,
  subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},
  offer(url,options){if(isSignedIn()||code!==null)return false;const next=parseReferralLink(url,options);if(!next)return false;code=next;emit();return true;},
  offerLaunch(url,options){if(seenAccount||isSignedIn())return false;return this.offer(url,options);},
  onSignedIn(){seenAccount=true;if(code!==null){code=null;emit();}}
 });
}

/** Capacitor bridge adapter kept pure for cold/warm-launch tests. */
export async function bindReferralNativeLinks({bridge,inbox,scope}){
 let listener;
 try{listener=await bridge.addListener('appUrlOpen',event=>{inbox.offer(event?.url,{scope});});}catch{/* optional bridge, no URL or credentials logged */}
 try{const launched=await bridge.getLaunchUrl();inbox.offerLaunch(launched?.url,{scope});}catch{/* cold launch unavailable */}
 return {remove:async()=>{if(listener)await listener.remove();}};
}
