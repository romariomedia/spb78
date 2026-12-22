import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {seedRussianCityDirectory,createRussianCityDirectory} from '../../server/russian-city-directory.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const entries=JSON.parse(readFileSync(new URL('../../data/sb78-curated-leisure-2026-12-22.json',import.meta.url),'utf8')).directory;
const drafts=JSON.parse(readFileSync(new URL('../../data/sb78-curated-leisure-drafts-2026-12-22.json',import.meta.url),'utf8')).directory;
const pool=createRussianPostgresPool(),uid=randomUUID(),service=createRussianCityDirectory({pool});
try{
 const all=[...entries,...drafts];
 const dry=await seedRussianCityDirectory(pool,all);assert.equal(dry.wouldCreate,all.length);
 const first=await seedRussianCityDirectory(pool,all,{apply:true});assert.equal(first.created,all.length);
 const second=await seedRussianCityDirectory(pool,all,{apply:true});assert.equal(second.preserved,all.length);
 await pool.query("INSERT INTO sb78.users(id,display_name,status,raw_profile) VALUES($1,'Synthetic leisure reader','active','{}'::jsonb)",[uid]);
 for(const city of ['spb','khb']){
  const page=await service.list(uid,{kind:'destination',city,limit:100});
  for(const entry of entries.filter(e=>e.city===city)){
   const row=page.items.find(r=>r.id===entry.card.id);assert.ok(row);assert.deepEqual(row.photos,entry.card.photos);assert.equal(row.source,new URL(entry.card.source).href);
  }
 }
 for(const d of drafts){const page=await service.list(uid,{kind:d.kind,city:d.city});assert.ok(!page.items.some(r=>r.id===d.card.id));}
 console.log('CURATED_LEISURE_CI_OK');
}finally{await pool.query('DELETE FROM sb78.users WHERE id=$1',[uid]);await pool.end();}
