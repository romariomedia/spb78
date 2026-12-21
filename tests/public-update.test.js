import test from 'node:test';
import assert from 'node:assert/strict';
import {checkVersions,installedBase,trustedIdentity} from '../ops/check-public-update.mjs';
test('Android update requires a higher integral version, including at the upper bound',()=>{
 assert.deepEqual(checkVersions('39',40),{from:39,to:40});
 assert.equal(checkVersions(2099999999,'2100000000').to,2100000000);
 for(const v of ['','01','0',0,2.1,NaN,'2e3','1\n','-1',' 2',2100000001,[],null]){
  assert.throws(()=>checkVersions(v,99));assert.throws(()=>checkVersions(1,v));
 }
 assert.throws(()=>checkVersions(42,'42'));assert.throws(()=>checkVersions('42',41));
});
test('ADB check rejects absent, foreign and split APK paths',()=>{
 const path='/data/app/~~Ab-c==/ru.sportbuddy.mobile-a_B==/base.apk';
 assert.equal(installedBase('package:'+path+'\r\n'),path);
 for(const bad of ['','package:/system/base.apk','package:/data/app/../base.apk','package:'+path+'\npackage:/data/app/app/split.apk'])assert.throws(()=>installedBase(bad));
});
test('Only the production identity may be upgraded',async()=>{
 const info={packageName:'ru.sportbuddy.mobile',versionCode:35,signingCertSha256:'1b1da30e9fd7a535e7c685e24e9e0f4ba0ec6d8caf7b7183aedf934e23e6cdf5'};
 assert.equal(await trustedIdentity(info),35);
 await assert.rejects(trustedIdentity({...info,packageName:info.packageName+'.migrationtest'}));
 await assert.rejects(trustedIdentity({...info,signingCertSha256:'0'.repeat(64)}));
});
