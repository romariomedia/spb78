#!/usr/bin/env node
// Reviewed data-only rink update. No restart, DDL, payments or other catalog mutations.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const args=process.argv.slice(2);
const mode=args.includes('--apply')?'apply':args.includes('--validate')?'validate':'dry-run';
assert.ok(args.filter(x=>x.startsWith('--')).every(x=>['--apply','--validate'].includes(x))&&!(args.includes('--apply')&&args.includes('--validate'))&&args.filter(x=>!x.startsWith('--')).length<=1);
const path=args.find(x=>!x.startsWith('--'))??fileURLToPath(new URL('../data/sb78-rinks-2026-12-24.json',import.meta.url));
const root=resolve(process.cwd()), data=JSON.parse(readFileSync(path,'utf8'));
const {normalizeCityDirectoryCard}=await import(pathToFileURL(resolve(root,'shared/city-directory-policy.js')).href);
const ids=new Set(),counts={spb:0,khb:0},modes={create:0,'update-prices':0,'publish-draft':0};
const key=s=>String(s??'').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,'');
const allowedLocal=/^\/leisure\/(?:verified\/)?[a-z0-9-]+\.webp$/;
const allowedRemote=/^https:\/\/sportbuddy78\.pro\/elite\/rinks\/([a-z0-9-]+)\.webp$/;
assert.equal(data.checkedAt,'2026-12-24');
assert.equal(data.directory.length,14);
const entries=data.directory.map(e=>{
 assert.equal(e.kind,'rink');assert.ok(Object.hasOwn(counts,e.city)&&Object.hasOwn(modes,e.mode));
 const c=normalizeCityDirectoryCard('rink',e.card,{city:e.city});
 assert.ok(c.id.startsWith('sb78-'+e.city+'-')&&!ids.has(c.id)&&e.card.isPublished===true&&c.seasonStatus==='open');
 assert.equal(c.region==='khb',e.city==='khb');
 assert.ok(c.priceText&&c.priceSource&&c.priceCheckedAt===data.checkedAt&&c.checkedAt===data.checkedAt&&c.hours&&c.address&&c.photoCredit);
 assert.ok(c.photo&&c.photos.length>0&&c.photos.every(x=>allowedLocal.test(x)||allowedRemote.test(x)));
 for(const x of c.photos){const m=allowedRemote.exec(x);if(m){const credit=data.photoCredits[m[1]];assert.ok(credit&&credit.author&&credit.licenseUrl&&credit.source); assert.ok(c.photoCredit.includes(credit.author)&&c.photoCredit.includes(credit.license));}}
 if(e.mode==='update-prices')assert.equal(c.id,'sb78-spb-new-holland-rink');
 if(e.mode==='publish-draft')assert.equal(c.id,'sb78-khb-narodny-rink');
 ids.add(c.id);counts[e.city]++;modes[e.mode]++;
 return {...e,card:c};
});
assert.deepEqual(counts,{spb:7,khb:7});assert.deepEqual(modes,{create:12,'update-prices':1,'publish-draft':1});
console.log('RINKS_VALIDATED='+JSON.stringify({counts,modes}));
if(mode==='validate')process.exit(0);
assert.equal(process.env.SB_RUSSIAN_RINK_IMPORT,'yes','RINKS_EXPLICIT_IMPORT_REQUIRED');
const {createRussianPostgresPool}=await import(pathToFileURL(resolve(root,'server/russian-postgres.js')).href);
const pool=createRussianPostgresPool(),db=await pool.connect();
try{
 await db.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
 const {rows:before}=await db.query("SELECT id,city,published,archived,card,revision FROM sb78.city_public_catalog WHERE kind='rink' FOR UPDATE");
 const actions=[];
 const stable=(a,b)=>Object.keys(b).every(k=>JSON.stringify(a[k])===JSON.stringify(b[k]));
 for(const e of entries){
  const c=e.card,old=before.find(r=>r.id===c.id);
  const aliases=before.filter(r=>r.id!==c.id&&r.city===e.city&&(key(r.card.title)===key(c.title)||key(r.card.address)===key(c.address)));
  assert.equal(aliases.length,0,'RINK_ALIAS_REVIEW_REQUIRED '+c.id+' '+aliases.map(r=>r.id).join(','));
  if(old){assert.equal(old.city,e.city);assert.ok(!old.archived,'RINK_ARCHIVED_REVIEW '+c.id);assert.equal(key(old.card.title),key(c.title),'RINK_TITLE_REVIEW '+c.id);assert.equal(key(old.card.address),key(c.address),'RINK_ADDRESS_REVIEW '+c.id);}
  if(e.mode==='update-prices'){
   assert.ok(old?.published,'RINK_EXPECTED_PUBLISHED '+c.id);
   const fields={priceText:c.priceText,priceSource:c.priceSource,priceCheckedAt:c.priceCheckedAt,checkedAt:c.checkedAt};
   actions.push({action:stable(old.card,fields)?'preserve':'update',e,next:{...old.card,...fields}});
  }else if(e.mode==='publish-draft'&&old){
   // Preserve the exact identity; only the known unarchived, unpublished draft may be replaced.
   if(old.published){assert.ok(stable(old.card,c),'RINK_ALREADY_PUBLISHED_REVIEW '+c.id);actions.push({action:'preserve',e,next:old.card});}
   else actions.push({action:'publish',e,next:{...old.card,...c}});
  }else if(old){
   assert.ok(old.published&&stable(old.card,c),'RINK_EXISTING_REVIEW '+c.id);actions.push({action:'preserve',e,next:old.card});
  }else{
   assert.notEqual(e.mode,'update-prices','RINK_EXPECTED_EXISTING '+c.id);
   actions.push({action:'create',e,next:c});
  }
 }
 console.log(JSON.stringify({mode,actions:actions.map(({e,action})=>({id:e.card.id,city:e.city,action}))}));
 if(mode!=='apply'){await db.query('ROLLBACK');console.log('RINKS_DRY_RUN_OK');}
 else{
  for(const {e,action,next} of actions){
   if(action==='preserve')continue;
   if(action==='create'){
    const r=await db.query("INSERT INTO sb78.city_public_catalog(kind,id,city,card,starts_at,published) VALUES('rink',$1,$2,$3::jsonb,NULL,true)",[e.card.id,e.city,JSON.stringify(next)]);assert.equal(r.rowCount,1);
   }else{
    const r=await db.query("UPDATE sb78.city_public_catalog SET card=$2::jsonb,published=true,revision=revision+1,updated_at=now() WHERE kind='rink' AND id=$1 AND NOT archived",[e.card.id,JSON.stringify(next)]);assert.equal(r.rowCount,1);
   }
  }
  const {rows:after}=await db.query("SELECT id,city,published,archived,card FROM sb78.city_public_catalog WHERE kind='rink' AND id=ANY($1::varchar[])",[[...ids]]);
  assert.equal(after.length,entries.length);assert.ok(after.every(x=>x.published&&!x.archived&&x.card.priceText&&x.card.photo&&x.card.priceCheckedAt===data.checkedAt));
  assert.equal(after.filter(x=>x.city==='spb').length,7);assert.equal(after.filter(x=>x.city==='khb').length,7);
  const {rows:totals}=await db.query("SELECT city,count(*)::int AS total FROM sb78.city_public_catalog WHERE kind='rink' AND published AND NOT archived GROUP BY city ORDER BY city");
  await db.query('COMMIT');
  console.log('RINKS_PUBLIC_TOTALS='+JSON.stringify(totals));console.log('RINKS_14_REVIEWED_PUBLISHED_OK');
 }
}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();await pool.end();}
