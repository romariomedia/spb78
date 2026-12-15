import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {normalizeCatalogImage} from '../server/russian-catalog-photos.js';
test('normalizes and strips metadata, deterministic WebP output',async()=>{
 const input=await sharp({create:{width:1800,height:900,channels:3,background:'#aabbcc'}}).jpeg().withMetadata().toBuffer();
 const a=await normalizeCatalogImage(input,'image/jpeg'),b=await normalizeCatalogImage(input,'image/jpeg');
 assert.equal(a.id,b.id);assert.equal(a.width,1600);assert.equal(a.height,800);assert.ok(a.bytes.length<=524288);const m=await sharp(a.bytes).metadata();assert.equal(m.format,'webp');assert.equal(m.exif,undefined);
 await assert.rejects(normalizeCatalogImage(input,'image/png'),{code:'ADMIN_INVALID_INPUT'});await assert.rejects(normalizeCatalogImage(Buffer.from('not image'),'image/jpeg'),{code:'ADMIN_INVALID_INPUT'});
});
