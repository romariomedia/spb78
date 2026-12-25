import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const [manifest,dir,mode='dry-run']=process.argv.slice(2);
assert.ok(manifest&&dir&&['validate','dry-run','apply'].includes(mode));
const root=process.cwd();
const load=p=>import(pathToFileURL(resolve(root,p)).href);
const hash=b=>createHash('sha256').update(b).digest('hex');
const {catalogPhotos}=await load('shared/catalog-photos.js');
const {devicePublicImage}=await load('shared/russian-public-client.js');
const {publicAssetUpstream}=await load('server/russian-user-http-contract.js');
const data=JSON.parse(readFileSync(manifest,'utf8'));
const base='https://sportbuddy78.pro/elite/rinks-photo-20261225/';
assert.equal(data.checkedAt,'2026-12-25');
assert.equal(data.entries.length,15);
const assets=new Map(),entries=[],ids=new Set(),counts={spb:0,khb:0};
for(const e of data.entries){
 assert.ok(Object.hasOwn(counts,e.city)&&e.id.startsWith('sb78-'+e.city+'-')&&!ids.has(e.id));
 assert.equal(e.photo,e.photos[0]);assert.ok(e.photos.length>=1&&e.photos.length<=3);
 const photos=e.photos.map(p=>{
  assert.ok(p.startsWith(base)&&/^[-a-z0-9]+\.webp$/.test(p.slice(base.length)));
  const f=basename(p),c=data.credits[f],b=readFileSync(resolve(dir,f)),id=hash(b);
  assert.ok(c&&c.file===f&&c.sha256===id&&c.size===b.length);
  assert.ok(b.length>=12&&b.length<=524288&&b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP');
  assert.ok(Number.isInteger(c.width)&&c.width>=1&&c.width<=1600&&Number.isInteger(c.height)&&c.height>=1&&c.height<=1600);
  assert.ok(!assets.has(id));
  assets.set(id,{b,width:c.width,height:c.height});
  const path='/catalog-photos/asset-'+id+'.webp';
  assert.equal(devicePublicImage(path),'https://sportbuddy78.pro'+path);
  assert.equal(publicAssetUpstream(path),'/catalog/photos/'+id);
  return path;
 });
 assert.deepEqual(catalogPhotos(photos,photos[0]),photos);
 entries.push({...e,nextPhotos:photos});ids.add(e.id);counts[e.city]++;
}
assert.deepEqual(counts,{spb:7,khb:8});assert.equal(assets.size,26);
assert.equal(Object.keys(data.credits).length,26);
assert.equal(new Set(entries.map(e=>e.nextPhotos[0])).size,15);
console.log('TRANSPORT_ASSETS_VALIDATED='+JSON.stringify({counts,photos:assets.size,bytes:[...assets.values()].reduce((s,a)=>s+a.b.length,0)}));
if(mode==='validate')process.exit(0);
assert.equal(process.env.SB_RUSSIAN_RINK_PHOTO_UPDATE,'yes');
const {createRussianPostgresPool}=await load('server/russian-postgres.js');
const pool=createRussianPostgresPool(),db=await pool.connect();
try{
 await db.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
 const {rows:[l]}=await db.query("SELECT pg_try_advisory_xact_lock(hashtext('catalog-photo-upload')) AS locked");assert.ok(l.locked,'CATALOG_UPLOAD_BUSY');
 const {rows}=await db.query("SELECT id,city,published,archived,card,revision FROM sb78.city_public_catalog WHERE kind='rink' AND id=ANY($1::varchar[]) FOR UPDATE",[[...ids]]);
 assert.equal(rows.length,15);
 const plans=entries.map(e=>{
  const r=rows.find(x=>x.id===e.id);
  assert.ok(r&&r.published&&!r.archived&&r.city===e.city&&r.card.title===e.title);
  assert.equal(r.card.photoCredit,e.photoCredit);
  const old=JSON.stringify(r.card.photos);
  assert.ok((r.card.photo===e.photo&&old===JSON.stringify(e.photos))||(r.card.photo===e.nextPhotos[0]&&old===JSON.stringify(e.nextPhotos)),'RINK_STALE '+e.id);
  return {r,card:{...r.card,photo:e.nextPhotos[0],photos:e.nextPhotos}};
 });
 const {rows:[usage]}=await db.query('SELECT COALESCE(sum(octet_length(bytes)),0)::bigint AS n FROM sb78.catalog_photo_assets');
 let used=Number(usage.n),inserted=0;
 for(const [id,a] of assets){
  const read=()=>db.query('SELECT bytes,width,height,partner_owner_user_id,partner_subject_type,partner_subject_id FROM sb78.catalog_photo_assets WHERE id=$1',[id]);
  let {rows:[r]}=await read();
  if(!r){
   used+=a.b.length;assert.ok(used<=256*1024*1024,'CATALOG_QUOTA');
   const res=await db.query('INSERT INTO sb78.catalog_photo_assets(id,bytes,width,height) VALUES($1,$2,$3,$4)',[id,a.b,a.width,a.height]);assert.equal(res.rowCount,1);inserted++;
   ({rows:[r]}=await read());
  }
  assert.ok(r&&r.partner_owner_user_id===null&&r.partner_subject_type===null&&r.partner_subject_id===null);
  assert.equal(hash(r.bytes),id);assert.equal(r.width,a.width);assert.equal(r.height,a.height);
 }
 for(const {r,card} of plans){
  if(r.card.photo===card.photo)continue;
  const res=await db.query("UPDATE sb78.city_public_catalog SET card=$2::jsonb,revision=revision+1,updated_at=now() WHERE kind='rink' AND id=$1 AND revision=$3 AND published AND NOT archived",[r.id,JSON.stringify(card),r.revision]);assert.equal(res.rowCount,1);
 }
 const {rows:after}=await db.query("SELECT id,card FROM sb78.city_public_catalog WHERE kind='rink' AND id=ANY($1::varchar[]) AND published AND NOT archived",[[...ids]]);
 assert.equal(after.length,15);
 for(const {id,card} of after)assert.deepEqual(card,plans.find(p=>p.r.id===id).card);
 console.log('TRANSPORT_DB_VERIFIED='+JSON.stringify({cards:after.length,assets:assets.size,inserted,mode}));
 await db.query(mode==='apply'?'COMMIT':'ROLLBACK');
 console.log(mode==='apply'?'RINK_PHOTO_TRANSPORT_APPLIED':'RINK_PHOTO_TRANSPORT_DRY_RUN_OK');
}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();await pool.end();}
