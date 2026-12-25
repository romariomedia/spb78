#!/usr/bin/env node
// Data-only photo change; retain existing prices, schedules, ids and meetings.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const args=process.argv.slice(2),mode=args.includes('--apply')?'apply':args.includes('--validate')?'validate':'dry-run';
assert.ok(args.filter(x=>x.startsWith('--')).every(x=>['--apply','--validate'].includes(x))&&!(args.includes('--apply')&&args.includes('--validate')));
const list=args.filter(x=>!x.startsWith('--'));assert.equal(list.length,2,'Usage: script manifest.json assets-directory [--validate|--apply]');
const data=JSON.parse(readFileSync(list[0],'utf8')),assetDir=resolve(list[1]);
const {catalogPhotos}=await import(pathToFileURL(resolve(process.cwd(),'shared/catalog-photos.js')).href);
const ids=new Set(),covers=new Set(),paths=new Set(),counts={spb:0,khb:0};
const base='https://sportbuddy78.pro/elite/rinks-photo-20261225/';
assert.equal(data.checkedAt,'2026-12-25');assert.equal(data.entries.length,15);
const canon=v=>JSON.stringify(v);
for(const e of data.entries){
 assert.ok(Object.hasOwn(counts,e.city)&&e.id.startsWith('sb78-'+e.city+'-')&&!ids.has(e.id));
 assert.ok(typeof e.title==='string'&&e.title&&typeof e.expectedPhoto==='string');
 assert.equal(e.photo,e.photos[0]);assert.deepEqual(catalogPhotos(e.photos),e.photos);
 assert.ok(!covers.has(e.photo)&&e.photos.length>=1&&e.photos.length<=3);
 assert.ok(e.photoCredit.length>0&&e.photoCredit.length<=300);
 for(const p of e.photos){
  assert.ok(p.startsWith(base)&&/^[-a-z0-9]+\.webp$/.test(p.slice(base.length))&&!paths.has(p));
  const name=basename(p),c=data.credits[name];assert.ok(c&&c.file===name&&c.author&&c.source&&c.category);
  const bytes=readFileSync(resolve(assetDir,name));
  assert.equal(bytes.length,c.size);assert.equal(createHash('sha256').update(bytes).digest('hex'),c.sha256);
  assert.equal(bytes.subarray(0,4).toString(),'RIFF');assert.equal(bytes.subarray(8,12).toString(),'WEBP');
  paths.add(p);
 }
 assert.equal(e.removeUnsafeWebsite,e.id==='sb78-khb-erofey-rink');
 ids.add(e.id);covers.add(e.photo);counts[e.city]++;
}
assert.deepEqual(counts,{spb:7,khb:8});assert.equal(paths.size,Object.keys(data.credits).length);
const licenceCounts={};for(const c of Object.values(data.credits))licenceCounts[c.category]=(licenceCounts[c.category]??0)+1;
console.log('RINK_PHOTOS_VALIDATED='+JSON.stringify({counts,photos:paths.size,licenceCounts}));
if(mode==='validate')process.exit(0);
assert.equal(process.env.SB_RUSSIAN_RINK_PHOTO_UPDATE,'yes','RINK_PHOTOS_EXPLICIT_UPDATE_REQUIRED');
const {createRussianPostgresPool}=await import(pathToFileURL(resolve(process.cwd(),'server/russian-postgres.js')).href);
const pool=createRussianPostgresPool(),db=await pool.connect();
const badLink=s=>{try{return new URL(s).hostname.replace(/^www\./,'')==='erofey-arena.com'}catch{return false}};
try{
 await db.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
 const {rows}=await db.query("SELECT id,city,published,archived,card,revision FROM sb78.city_public_catalog WHERE kind='rink' AND id=ANY($1::varchar[]) FOR UPDATE",[[...ids]]);
 assert.equal(rows.length,15);
 const actions=[];
 for(const e of data.entries){
  const old=rows.find(x=>x.id===e.id);assert.ok(old&&old.published&&!old.archived);assert.equal(old.city,e.city);assert.equal(old.card.title,e.title);
  assert.ok(old.card.photo===e.expectedPhoto||old.card.photo===e.photo,'UNEXPECTED_EXISTING_COVER '+e.id);
  const next={...old.card,photo:e.photo,photos:e.photos,photoCredit:e.photoCredit};
  if(e.removeUnsafeWebsite){
   if(badLink(next.website))next.website='';
   if(badLink(next.source)){assert.ok(next.priceSource?.startsWith('https://')&&!badLink(next.priceSource));next.source=next.priceSource;}
   assert.ok(!badLink(next.website)&&!badLink(next.source));
  }
  const changed=Object.keys(next).filter(k=>canon(next[k])!==canon(old.card[k]));
  assert.ok(changed.every(k=>['photo','photos','photoCredit',...(e.removeUnsafeWebsite?['website','source']:[])].includes(k)));
  actions.push({id:e.id,city:e.city,changed,next});
 }
 console.log(JSON.stringify({mode,actions:actions.map(({id,city,changed})=>({id,city,changed}))}));
 if(mode==='dry-run'){await db.query('ROLLBACK');console.log('RINK_PHOTOS_DRY_RUN_OK');}
 else{
  for(const a of actions){
   if(!a.changed.length)continue;
   const r=await db.query("UPDATE sb78.city_public_catalog SET card=$2::jsonb,revision=revision+1,updated_at=now() WHERE kind='rink' AND id=$1 AND published AND NOT archived",[a.id,JSON.stringify(a.next)]);
   assert.equal(r.rowCount,1);
  }
  const {rows:after}=await db.query("SELECT id,city,published,archived,card FROM sb78.city_public_catalog WHERE kind='rink' AND id=ANY($1::varchar[])",[[...ids]]);
  assert.equal(after.length,15);assert.equal(new Set(after.map(x=>x.card.photo)).size,15);
  for(const a of after){assert.ok(a.published&&!a.archived);const expected=actions.find(x=>x.id===a.id).next;assert.ok(Object.keys(expected).every(k=>canon(expected[k])===canon(a.card[k])));}
  const erofey=after.find(x=>x.id==='sb78-khb-erofey-rink').card;
  assert.ok(!badLink(erofey.website)&&!badLink(erofey.source));
  await db.query('COMMIT');
  console.log('EROFEY_UNSAFE_LINK_REMOVED');
  console.log('RINK_PHOTOS_15_UNIQUE_OK='+JSON.stringify(counts));
 }
}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();await pool.end();}
