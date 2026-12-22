import {materializeCityArtwork} from '../ops/materialize-city-artwork.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {presentationEdit} from '../server/russian-presentation.js';
import {normalizeCityDirectoryCard} from '../shared/city-directory-policy.js';
await materializeCityArtwork();
const credits=Object.values(JSON.parse(fs.readFileSync('shared/city-artwork-credits.json','utf8')));
const collection=JSON.parse(fs.readFileSync('data/sb78-curated-leisure-2026-12-22.json','utf8'));
test('each tour and home slot has independent editable city versions',()=>{
 for(const city of ['Spb','Khb']){
  assert.equal(presentationEdit({slot:'tour.activity'+city,revision:0,confirmed:true,title:'Обзор',body:'Текст',tag:'Активность'}).slot,'tour.activity'+city);
  assert.equal(presentationEdit({slot:'banner.home'+city,revision:0,confirmed:true,title:'ТВОЙ ГОРОД\nТВОЙ СПОРТ\nТВОИ ЛЮДИ',body:'Городской баннер'}).slot,'banner.home'+city);
 }
});
test('new galleries are distinct, real licensed photographs and normalized data',()=>{
 assert.equal(collection.directory.length,9);
 assert.equal(credits.filter(c=>c.path.startsWith('/elite/cities/')).length,12);
 const byPath=new Map(credits.map(c=>[c.path,c]));
 for(const e of collection.directory){
  const card=normalizeCityDirectoryCard(e.kind,e.card,{city:e.city});
  assert.equal(card.photos.length>=2,true);assert.equal(new Set(card.photos).size,card.photos.length);
  assert.ok(card.source.startsWith('https://'));assert.ok(card.description.length>=60);
  for(const path of card.photos){const c=byPath.get(path);assert.ok(c?.author&&c.source.startsWith('https://commons.wikimedia.org/wiki/File:')&&c.licenseUrl.startsWith('https://creativecommons.org/'));assert.ok(fs.statSync('public'+path).size<=200000);}
 }
});

test('winter leisure drafts stay unpublished without licensed photographs',()=>{const d=JSON.parse(fs.readFileSync('data/sb78-curated-leisure-drafts-2026-12-22.json','utf8'));assert.equal(d.directory.length,3);for(const r of d.directory){assert.equal(r.card.isPublished,false);assert.equal(r.card.status,'draft');assert.deepEqual(normalizeCityDirectoryCard(r.kind,r.card,{city:r.city}).photos,[]);}});
