#!/usr/bin/env node
// Data-only edition of the fitness catalogue. Execute from the active release
// root; uses its existing normalizer and create-only place seeder.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const args=process.argv.slice(2);
const mode=args.includes('--apply')?'apply':args.includes('--validate')?'validate':'dry-run';
if(args.filter(x=>x.startsWith('--')).some(x=>!['--apply','--validate'].includes(x))||args.includes('--apply')&&args.includes('--validate')||args.filter(x=>!x.startsWith('--')).length>1)throw Error('FITNESS_IMPORT_ARGS');
const file=args.find(x=>!x.startsWith('--'))??fileURLToPath(new URL('../data/sb78-fitness-clubs-2026-12-24.json',import.meta.url));
const root=resolve(process.cwd()),data=JSON.parse(readFileSync(file,'utf8'));
const {normalizePlaceCard,seedRussianPlaces}=await import(pathToFileURL(resolve(root,'server/russian-place-catalog.js')).href);
const expected={'khb/ddx':2,'khb/urban210':1,'khb/worldclass':1,'spb/ddx':16,'spb/urbanfit':18,'spb/worldclass':2};
const count={},ids=new Set(),websites=new Set();
const cleanUrl=v=>{try{const u=new URL(v);return u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/+$/,'');}catch{return '';}};
const nameKey=v=>String(v??'').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/санкт-петербург|хабаровск|спб/g,'').replace(/[^\p{L}\p{N}]+/gu,'');
const cover='https://sportbuddy78.pro/elite/editorial-fitness.webp';
assert.equal(data.checkedAt,'2026-12-24');
assert.equal(data.venues.length,40);
for(const e of data.venues){
 const c=normalizePlaceCard(e.type,e.card),k=e.city+'/'+c.networkId,p=c.coordinates;
 assert.equal(e.type,'venue');
 assert.ok(e.id.startsWith('sb78-'+e.city+'-')&&!ids.has(e.id));
 assert.ok(Object.hasOwn(expected,k)&&c.isPublished&&!c.isVerified&&c.status==='curated'&&c.checkedAt===data.checkedAt);
 assert.deepEqual(c.sports,['Фитнес-зал']);
 assert.deepEqual(c.photos,[cover]);
 assert.ok(c.phone&&c.description&&c.note&&c.website&&c.priceText&&data.evidence[e.id]?.officialUrl===c.website);
 assert.ok(e.city==='spb'?p.lat>59.7&&p.lat<60.2&&p.lng>29.7&&p.lng<30.8:p.lat>48.3&&p.lat<48.65&&p.lng>134.9&&p.lng<135.3);
 const url=cleanUrl(c.website);assert.ok(url&&!websites.has(url));websites.add(url);ids.add(e.id);count[k]=(count[k]??0)+1;
}
assert.deepEqual(count,expected);
console.log('FITNESS_VALIDATED='+JSON.stringify(count));
if(mode==='validate')process.exit(0);
if(process.env.SB_RUSSIAN_FITNESS_IMPORT!=='yes')throw Error('FITNESS_EXPLICIT_IMPORT_REQUIRED');
const {createRussianPostgresPool}=await import(pathToFileURL(resolve(root,'server/russian-postgres.js')).href);
const pool=createRussianPostgresPool();
try{
 const {rows:before}=await pool.query("SELECT subject_id AS id,city,published,archived,card->>'name' AS name,card->>'address' AS address,card->>'website' AS website,card->>'networkId' AS network FROM sb78.place_catalog WHERE subject_type='venue'");
 const plan=[],matched=[],conflicts=[];
 for(const e of data.venues){
  const c=e.card;
  const exact=before.filter(r=>r.id===e.id);
  const aliases=before.filter(r=>r.city===e.city&&r.id!==e.id&&(
    cleanUrl(r.website)===cleanUrl(c.website)||nameKey(r.name)===nameKey(c.name)||
    r.network===c.networkId&&nameKey(r.address)===nameKey(c.address)));
  const existing=[...exact,...aliases];
  if(!existing.length){plan.push(e);continue;}
  if(existing.length!==1||existing[0].city!==e.city||!existing[0].published||existing[0].archived){
    conflicts.push({wanted:e.id,found:existing.map(r=>({id:r.id,city:r.city,published:r.published,archived:r.archived}))});continue;
  }
  matched.push({expected:e.id,existing:existing[0].id});
 }
 const dry=await seedRussianPlaces(pool,plan);
 console.log(JSON.stringify({mode:'dry-run',planned:plan.length,matched,conflicts,dry}));
 if(conflicts.length)throw Error('FITNESS_DUPLICATE_OR_HIDDEN_REVIEW_REQUIRED');
 if(mode==='apply'){
  const result=await seedRussianPlaces(pool,plan,{apply:true});
  const allIds=[...plan.map(e=>e.id),...matched.map(x=>x.existing)];
  const {rows:after}=await pool.query("SELECT c.subject_id,c.city,c.published,c.archived,(b.subject_id IS NOT NULL) AS registered FROM sb78.place_catalog c LEFT JOIN sb78.business_listing_accounts b USING(subject_type,subject_id) WHERE c.subject_type='venue' AND c.subject_id=ANY($1::varchar[])",[allIds]);
  assert.equal(after.length,40);assert.ok(after.every(r=>r.published&&!r.archived&&r.registered));
  const cities={spb:after.filter(r=>r.city==='spb').length,khb:after.filter(r=>r.city==='khb').length};
  assert.deepEqual(cities,{spb:36,khb:4});
  console.log(JSON.stringify({mode:'apply',result,cities,total:after.length}));
  console.log('FITNESS_40_PUBLISHED_OK');
 }
}finally{await pool.end();}
