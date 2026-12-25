import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const [manifest,mode='dry-run']=process.argv.slice(2);
assert.ok(manifest&&['validate','dry-run','apply'].includes(mode));
const data=JSON.parse(readFileSync(manifest,'utf8'));
const counts={spb:0,khb:0},ids=new Set(),entries=[];
assert.equal(data.checkedAt,'2026-12-25');assert.equal(data.entries.length,8);
for(const e of data.entries){
 assert.ok(Object.hasOwn(counts,e.city)&&e.id.startsWith('sb78-'+e.city+'-')&&!ids.has(e.id));
 assert.ok(typeof e.title==='string'&&typeof e.description==='string'&&!e.description.includes('КАК ДОБРАТЬСЯ'));
 assert.ok(Array.isArray(e.lines)&&e.lines.length===2&&e.lines.every(x=>typeof x==='string'&&x.length<=200&&!x.includes('\n')));
 assert.ok(Array.isArray(e.sources)&&e.sources.length>=2&&e.sources.every(x=>typeof x==='string'&&new URL(x).protocol==='https:'));
 const updated=e.description+'\n\nКАК ДОБРАТЬСЯ\n'+e.lines.join('\n')+'\nРасписание и доступность уточняйте перед поездкой.';
 assert.ok(updated.length<=3000);entries.push({...e,updated});ids.add(e.id);counts[e.city]++;
}
assert.deepEqual(counts,{spb:4,khb:4});
console.log('TRANSPORT_CONTENT_VALIDATED='+JSON.stringify(counts));
if(mode==='validate')process.exit(0);
assert.equal(process.env.SB_RUSSIAN_SCENIC_TRANSPORT,'yes');
const {createRussianPostgresPool}=await import(pathToFileURL(resolve(process.cwd(),'server/russian-postgres.js')).href);
const pool=createRussianPostgresPool(),db=await pool.connect();
try{
 await db.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
 const {rows}=await db.query("SELECT id,city,published,archived,revision,card FROM sb78.city_public_catalog WHERE kind='destination' AND id=ANY($1::varchar[]) FOR UPDATE",[[...ids]]);
 assert.equal(rows.length,8);
 const plans=entries.map(e=>{
  const r=rows.find(x=>x.id===e.id);assert.ok(r&&r.published&&!r.archived&&r.city===e.city&&r.card.title===e.title);
  assert.ok(r.card.description===e.description||r.card.description===e.updated,'CARD_TEXT_CHANGED '+e.id);
  return {r,card:{...r.card,description:e.updated}};
 });
 let changed=0;
 for(const {r,card} of plans){
  if(r.card.description===card.description)continue;
  const result=await db.query("UPDATE sb78.city_public_catalog SET card=$2::jsonb,revision=revision+1,updated_at=now() WHERE kind='destination' AND id=$1 AND revision=$3 AND published AND NOT archived",[r.id,JSON.stringify(card),r.revision]);
  assert.equal(result.rowCount,1);changed++;
 }
 const {rows:after}=await db.query("SELECT id,city,published,archived,card FROM sb78.city_public_catalog WHERE kind='destination' AND id=ANY($1::varchar[])",[[...ids]]);
 assert.equal(after.length,8);
 for(const r of after){const p=plans.find(x=>x.r.id===r.id);assert.ok(r.published&&!r.archived&&r.city===p.r.city);assert.deepEqual(r.card,p.card);}
 console.log('TRANSPORT_CONTENT_VERIFIED='+JSON.stringify({mode,changed,cards:8,counts}));
 await db.query(mode==='apply'?'COMMIT':'ROLLBACK');
 console.log(mode==='apply'?'TRANSPORT_8_PUBLISHED_OK':'TRANSPORT_DRY_RUN_OK');
}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();await pool.end();}
