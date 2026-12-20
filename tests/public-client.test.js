import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deviceApiUrl,devicePublicImage} from '../shared/russian-public-client.js';
import {PRODUCTION_ORIGIN,PRODUCTION_API_PREFIX} from '../server/russian-production-policy.js';
import {publicAssetUpstream} from '../server/russian-user-http-contract.js';

test('public client pins API and dynamic media to the gateway',()=>{
 assert.equal(deviceApiUrl('/auth/login'),PRODUCTION_ORIGIN+PRODUCTION_API_PREFIX+'/auth/login');
 for(const path of ['/catalog-photos/asset-'+ 'a'.repeat(64)+'.webp','/campaign-images/acme/'+ 'b'.repeat(64)+'.webp']){
  assert.ok(publicAssetUpstream(path));
  assert.equal(devicePublicImage(path),PRODUCTION_ORIGIN+path);
 }
 assert.equal(devicePublicImage('/elite/home-hero.webp'),'/elite/home-hero.webp');
 for(const bad of ['//host','/a/../b','https://host','/auth?token=123','/a#x'])assert.throws(()=>deviceApiUrl(bad));
 assert.throws(()=>deviceApiUrl('/auth/login',true));
 assert.throws(()=>devicePublicImage('/img',true));
});
