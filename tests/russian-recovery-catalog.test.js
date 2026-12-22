import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {materializeRecoveryArtwork} from '../ops/materialize-city-artwork.mjs';
import {parseRecoveryKinds,ratingSourceLabel} from '../shared/recovery-catalog.js';
import {normalizePlaceCard} from '../server/russian-place-catalog.js';
await materializeRecoveryArtwork();
const entries=JSON.parse(fs.readFileSync('data/sb78-curated-recovery-2026-12-22.json','utf8')).places;
const credits=Object.values(JSON.parse(fs.readFileSync('shared/recovery-artwork-credits.json','utf8')));
test('all reviewed wellness entries have real sourced ratings and disclosed illustrative images',()=>{
 assert.equal(entries.length,21);assert.equal(entries.filter(x=>x.card.isPublished).length,19);
 assert.equal(new Set(entries.map(e=>e.id)).size,entries.length);
 const byPath=new Map(credits.map(c=>[c.path,c]));
 for(const e of entries){
  const c=normalizePlaceCard('massage',e.card);assert.ok(c.research.reviewCount>0);assert.ok(c.research.reviewUrl.startsWith('https://'));assert.equal(c.research.checkedAt,'2026-12-22');assert.equal(c.research.reviewCountKind,'reviews');
  assert.ok(c.photoNote);assert.ok(c.media.length>0);
  for(const image of c.media){assert.ok(byPath.has(image.url));assert.ok(fs.statSync('public'+image.url).size<=200000);}
 }
});
test('categories, rating source and price metadata preserve accurate semantics',()=>{
 assert.deepEqual(parseRecoveryKinds(undefined),['massage']);assert.throws(()=>parseRecoveryKinds(['pool','pool']));assert.throws(()=>parseRecoveryKinds(['unknown']));
 assert.equal(ratingSourceLabel('https://yandex.md/maps/org/test/1'),'Яндекс Карты');assert.equal(ratingSourceLabel('https://2gis.ru/a'),'2ГИС');
 const c=normalizePlaceCard('massage',entries[0].card);
 assert.deepEqual(c.recoveryKinds,['pool','spa']);assert.equal(c.research.priceCheckedAt,'2026-12-22');assert.ok(c.coordinates);
});
test('medical chamber is an explicit category, publication requires review of license and rating',()=>{
 const draft=entries.find(x=>x.id==='recovery-spb-ioxy').card;
 assert.equal(normalizePlaceCard('massage',draft).isPublished,false);
 assert.throws(()=>normalizePlaceCard('massage',{...draft,isPublished:true}));
 const verified=entries.find(x=>x.id==='recovery-spb-nrcerm-gbo').card;
 assert.equal(normalizePlaceCard('massage',verified).medicalLicense.verified,true);
 assert.throws(()=>normalizePlaceCard('massage',{...verified,research:null}));
 assert.throws(()=>normalizePlaceCard('massage',{...verified,providerType:'private'}));
});
