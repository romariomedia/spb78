import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const [manifest,folder,mode='dry-run']=process.argv.slice(2);
assert.ok(manifest&&folder&&['validate','dry-run','apply'].includes(mode));
const root=process.cwd(),load=p=>import(pathToFileURL(resolve(root,p)).href),hash=b=>createHash('sha256').update(b).digest('hex');
const {normalizeCityDirectoryCard}=await load('shared/city-directory-policy.js');
const {devicePublicImage}=await load('shared/russian-public-client.js');
const {publicAssetUpstream}=await load('server/russian-user-http-contract.js');
const data=JSON.parse(readFileSync(manifest,'utf8'));
assert.equal(data.checkedAt,'2026-12-25');
const assets=new Map(),entries=[],ids=new Set(),counts={spb:0,khb:0},referenced=new Set();
for(const [file,c] of Object.entries(data.credits)){
 assert.ok(/^(spb|khb)-[a-z0-9-]+\.webp$/.test(file)&&c.file===file);
 assert.ok(/^CC BY(?:-SA)? [1-4]\.\d$|^CC0$/.test(c.license)&&c.author&&c.licenseURL.startsWith('https://creativecommons.org/')&&c.source.startsWith('https://commons.wikimedia.org/'));
 const b=readFileSync(resolve(folder,file)),id=hash(b);
 assert.equal(id,c.sha256);assert.equal(c.size,b.length);
 assert.ok(b.length>=12&&b.length<=524288&&b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP');
 assert.ok(Number.isInteger(c.width)&&c.width>0&&c.width<=1600&&Number.isInteger(c.height)&&c.height>0&&c.height<=1600&&!assets.has(id));
 const url='/catalog-photos/asset-'+id+'.webp';assert.equal(c.path,url);
 assert.equal(devicePublicImage(url),'https://sportbuddy78.pro'+url);assert.equal(publicAssetUpstream(url),'/catalog/photos/'+id);
 assets.set(id,{b,width:c.width,height:c.height});
}
for(const e of data.entries){
 assert.ok(Object.hasOwn(counts,e.city)&&e.kind==='destination'&&e.card.category==='destination'&&e.card.isPublished===true&&e.card.id.startsWith('sb78-'+e.city+'-')&&!ids.has(e.card.id));
 assert.equal(e.city==='khb',e.card.region==='khb');
 // JSONB omits undefined optional properties; compare the persisted JSON shape.
 const c=JSON.parse(JSON.stringify(normalizeCityDirectoryCard('destination',e.card,{city:e.city})));
 assert.ok(c.photoCredit&&c.photos.length===2&&c.photo===c.photos[0]);
 for(const p of c.photos){const m=/^\/catalog-photos\/asset-([a-f0-9]{64})\.webp$/.exec(p);assert.ok(m&&assets.has(m[1])&&!referenced.has(m[1]));referenced.add(m[1]);}
 ids.add(c.id);entries.push({city:e.city,card:c});counts[e.city]++;
}
assert.deepEqual(counts,{spb:4,khb:4});assert.equal(assets.size,16);assert.equal(referenced.size,assets.size);
console.log('SCENIC_VALIDATED='+JSON.stringify({counts,photos:assets.size,bytes:[...assets.values()].reduce((s,a)=>s+a.b.length,0)}));
if(mode==='validate')process.exit(0);
assert.equal(process.env.SB_RUSSIAN_SCENIC_IMPORT,'yes');
const {createRussianPostgresPool}=await load('server/russian-postgres.js');
const pool=createRussianPostgresPool(),db=await pool.connect();
try{
 await db.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
 const {rows:[lock]}=await db.query("SELECT pg_try_advisory_xact_lock(hashtext('catalog-photo-upload')) AS locked");assert.ok(lock.locked,'CATALOG_UPLOAD_BUSY');
 const existing=(await db.query("SELECT id,city,card,published,archived FROM sb78.city_public_catalog WHERE kind='destination'")).rows;
 for(const e of entries){
  const r=existing.find(x=>x.id===e.card.id);
  if(r){assert.equal(r.city,e.city);assert.ok(r.published&&!r.archived);assert.deepEqual(r.card,e.card,'EXISTING_CARD_DIFFERS');}
  else assert.ok(!existing.some(x=>x.city===e.city&&x.card.title===e.card.title),'DUPLICATE_TITLE');
 }
 const {rows:[usage]}=await db.query('SELECT COALESCE(sum(octet_length(bytes)),0)::bigint AS n FROM sb78.catalog_photo_assets');
 let used=Number(usage.n),inserted=0,created=0;
 for(const [id,a] of assets){
  const read=()=>db.query('SELECT bytes,width,height,partner_owner_user_id,partner_subject_type,partner_subject_id FROM sb78.catalog_photo_assets WHERE id=$1',[id]);
  let {rows:[r]}=await read();if(!r){
   used+=a.b.length;assert.ok(used<=256*1024*1024,'CATALOG_QUOTA');
   const res=await db.query('INSERT INTO sb78.catalog_photo_assets(id,bytes,width,height) VALUES($1,$2,$3,$4)',[id,a.b,a.width,a.height]);assert.equal(res.rowCount,1);inserted++;({rows:[r]}=await read());
  }
  assert.ok(r&&r.partner_owner_user_id===null&&r.partner_subject_type===null&&r.partner_subject_id===null);assert.equal(hash(r.bytes),id);assert.equal(r.width,a.width);assert.equal(r.height,a.height);
 }
 for(const e of entries){
  if(existing.some(x=>x.id===e.card.id))continue;
  const r=await db.query("INSERT INTO sb78.city_public_catalog(kind,id,city,card,starts_at,published) VALUES('destination',$1,$2,$3::jsonb,NULL,true)",[e.card.id,e.city,JSON.stringify(e.card)]);assert.equal(r.rowCount,1);created++;
 }
 const {rows:after}=await db.query("SELECT id,city,card,published,archived FROM sb78.city_public_catalog WHERE kind='destination' AND id=ANY($1::varchar[])",[[...ids]]);
 assert.equal(after.length,8);
 for(const r of after){const e=entries.find(x=>x.card.id===r.id);assert.ok(r.published&&!r.archived&&r.city===e.city);assert.deepEqual(r.card,e.card);}
 console.log('SCENIC_DB_VERIFIED='+JSON.stringify({mode,created,preserved:8-created,inserted,photos:assets.size,counts}));
 await db.query(mode==='apply'?'COMMIT':'ROLLBACK');
 console.log(mode==='apply'?'SCENIC_8_PUBLISHED_OK':'SCENIC_DRY_RUN_OK');
}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();await pool.end();}
