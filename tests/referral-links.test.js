import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {referralLink,parseReferralLink,shareReferralLink,createReferralInbox,bindReferralNativeLinks,PUBLIC_REFERRAL_ORIGIN} from '../shared/referral-links.js';
import {DEVICE_TEST_ORIGIN} from '../shared/russian-device-test.js';
import {referralQrMatrix} from '../shared/referral-qr.js';
const code='SB78R-0123456789ABCDEFABCD',other='SB78R-FFFFFFFFFFFFFFFFFFFF';
const publicUrl=referralLink(code,PUBLIC_REFERRAL_ORIGIN),privateUrl=referralLink(code,DEVICE_TEST_ORIGIN);
test('only canonical exact-origin referral links are accepted in the right scope',()=>{
 assert.equal(parseReferralLink(publicUrl,{scope:'public'}),code);
 assert.equal(parseReferralLink(privateUrl,{scope:'private-native'}),code);
 const web=referralLink(code,'http://127.0.0.1:3013');assert.equal(parseReferralLink(web,{scope:'private-web'}),code);
 assert.equal(parseReferralLink('http://127.0.0.1:3013/?ref='+code,{scope:'private-web',legacyRoot:true}),code);
 assert.equal(parseReferralLink('http://127.0.0.1:3013/?ref='+code,{scope:'private-web'}),null);
 for(const url of [
  'https://sportbuddy78.pro.evil.test/invite?ref='+code,'https://evil.test@lol.test/invite?ref='+code,
  'https://evil.test@sportbuddy78.pro/invite?ref='+code,'http://sportbuddy78.pro/invite?ref='+code,
  'https://sportbuddy78.pro:444/invite?ref='+code,'https://sportbuddy78.pro/a/../invite?ref='+code,
  publicUrl+'#x',publicUrl+'&ref='+other,publicUrl+'&redirect=https://evil.test',publicUrl+' ',
  publicUrl.replace('/invite','/invite/'),publicUrl.replace('SB78R-', 'OTHER-'),privateUrl,
  publicUrl.replace('sportbuddy78.pro','SPORTBUDDY78.PRO')
 ])assert.equal(parseReferralLink(url,{scope:'public'}),null,url);
 assert.equal(parseReferralLink(publicUrl,{scope:'private-native'}),null);
 assert.equal(referralLink(code,'https://evil.test'),null);
});
test('public URLs require server public mode plus the public runtime; stage cannot emit them',()=>{
 assert.equal(shareReferralLink(code,'private',{scope:'private-web',origin:'http://127.0.0.1:4173'}),'http://127.0.0.1:4173/invite?ref='+code);
 for(const mode of ['private','none','public'])assert.equal(shareReferralLink(code,mode,{scope:'private-native',origin:'https://localhost'}),null);
 assert.equal(shareReferralLink(code,'public',{scope:'private-web',origin:'http://127.0.0.1:3013'}),null);
 assert.equal(shareReferralLink(code,'private',{scope:'public-native'}),null);
 assert.equal(shareReferralLink(code,'none',{scope:'public-web',origin:PUBLIC_REFERRAL_ORIGIN}),null);
 assert.equal(shareReferralLink(code,'public',{scope:'public-native'}),publicUrl);
 assert.equal(shareReferralLink(code,'public',{scope:'public-web',origin:PUBLIC_REFERRAL_ORIGIN}),publicUrl);
});
test('warm and cold Android events first-win, later account clears and rejects stale launch',async()=>{
 let logged=false,receive,resolveLaunch,removed=0;
 const inbox=createReferralInbox({isSignedIn:()=>logged}),events=[];const off=inbox.subscribe(()=>events.push(inbox.getSnapshot()));
 const bridge={addListener:async(name,cb)=>{assert.equal(name,'appUrlOpen');receive=cb;return {remove:async()=>{removed++;}};},getLaunchUrl:()=>new Promise(r=>{resolveLaunch=r;})};
 const pending=bindReferralNativeLinks({bridge,inbox,scope:'private-native'});await Promise.resolve();
 receive({url:privateUrl});receive({url:referralLink(other,DEVICE_TEST_ORIGIN)});assert.equal(inbox.getSnapshot(),code);
 logged=true;inbox.onSignedIn();assert.equal(inbox.getSnapshot(),null);
 receive({url:referralLink(other,DEVICE_TEST_ORIGIN)});assert.equal(inbox.getSnapshot(),null);
 logged=false;resolveLaunch({url:privateUrl});const handle=await pending;assert.equal(inbox.getSnapshot(),null,'delayed cold callback cannot follow logout');
 receive({url:publicUrl});assert.equal(inbox.getSnapshot(),null);receive({url:referralLink(other,DEVICE_TEST_ORIGIN)});assert.equal(inbox.getSnapshot(),other);
 assert.deepEqual(events,[code,null,other]);off();await handle.remove();assert.equal(removed,1);
});
test('cold launch alone restores one valid invitation in memory, not tokens or storage',async()=>{
 const inbox=createReferralInbox();await bindReferralNativeLinks({bridge:{addListener:async()=>({remove:async()=>{}}),getLaunchUrl:async()=>({url:publicUrl})},inbox,scope:'public'});
 assert.equal(inbox.getSnapshot(),code);assert.equal(inbox.offer(referralLink(other,PUBLIC_REFERRAL_ORIGIN),{scope:'public'}),false);inbox.onSignedIn();assert.equal(inbox.getSnapshot(),null);
});
test('QR version 4-L matrices match independent ReportLab reference bytes for three URL lengths and two masks',()=>{
 const fixtures=[
  [publicUrl,0,'e260a3750a69a068a19b3f962438a2eab7f84d8926f0467e14c27dfe8cbd1cfd'],
  [publicUrl,5,'9c8372e2300ac989cfcdfb0d42bc5bb1a67538a76c4eec308374cab6fb2ee3da'],
  ['http://127.0.0.1:3013/invite?ref=SB78R-FFFFFFFFFFFFFFFFFFFF',0,'04d8e8d0909fe11adc2199fdf42666240350c4c28b9cea697f2fad6a76e0cff9'],
  ['http://127.0.0.1:3013/invite?ref=SB78R-FFFFFFFFFFFFFFFFFFFF',5,'e8b0bb362bfc785aace779d004462ee145766cbcfd93bdb843fb2d999764f61a'],
  ['https://device-test.sportbuddy78.pro/invite?ref=SB78R-00000000000000000000',0,'b196264203965cb22906274dc3ded54b4a9efa574f61d0a7ae739abec89a1d0e'],
  ['https://device-test.sportbuddy78.pro/invite?ref=SB78R-00000000000000000000',5,'ddd8841c01f88dafd0e771c9b203ed4c2782d3bd694d05263fde82e29f080737']
 ];
 const digest=m=>createHash('sha256').update(m.flat().map(Number).join('')).digest('hex');
 for(const [url,mask,hash] of fixtures){const m=referralQrMatrix(url,mask);assert.equal(m.length,33);assert.ok(m.every(row=>row.length===33&&row.every(b=>typeof b==='boolean')));assert.equal(digest(m),hash);}
 const chosen=digest(referralQrMatrix(publicUrl));assert.ok(Array.from({length:8},(_,m)=>digest(referralQrMatrix(publicUrl,m))).includes(chosen));
 assert.throws(()=>referralQrMatrix('x'.repeat(79)));assert.throws(()=>referralQrMatrix('не ASCII'));assert.throws(()=>referralQrMatrix(publicUrl,8));
});
