import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {seedRussianPlaces,createRussianPlaceCatalog} from '../../server/russian-place-catalog.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const entries=JSON.parse(readFileSync(new URL('../../data/sb78-curated-recovery-2026-12-22.json',import.meta.url),'utf8')).places;
assert.equal(entries.filter(e=>e.card.isPublished).length,19);assert.ok(entries.filter(e=>e.card.isPublished).every(e=>e.card.providerType==='salon'&&Number.isFinite(e.card.coordinates?.lat)&&Number.isFinite(e.card.coordinates?.lng)));assert.ok(entries.filter(e=>!e.card.isPublished).every(e=>!e.card.coordinates));
const pool=createRussianPostgresPool(),uid=randomUUID(),service=createRussianPlaceCatalog({pool});
try{
 const before=await seedRussianPlaces(pool,entries);assert.equal(before.wouldCreate,entries.length);
 const first=await seedRussianPlaces(pool,entries,{apply:true});assert.equal(first.created,entries.length);
 const next=await seedRussianPlaces(pool,entries,{apply:true});assert.equal(next.preserved,entries.length);
 await pool.query("INSERT INTO sb78.users(id,display_name,status,raw_profile) VALUES($1,'Synthetic recovery reader','active','{}'::jsonb)",[uid]);
 for(const city of ['spb','khb']){
  const page=await service.list(uid,{subjectType:'massage',city,limit:100});
  for(const entry of entries.filter(e=>e.city===city)){
   const row=page.items.find(r=>r.id===entry.id);
   if(!entry.card.isPublished){assert.equal(row,undefined);continue;}
   assert.ok(row);assert.deepEqual(row.recoveryKinds,entry.card.recoveryKinds);assert.equal(row.research.rating,entry.card.research.rating);assert.deepEqual(row.media,entry.card.media);assert.deepEqual(row.coordinates,entry.card.coordinates);
   if(row.recoveryKinds.includes('hyperbaric'))assert.equal(row.medicalLicense.verified,true);
  }
 }
 console.log('CURATED_RECOVERY_CI_OK');
}finally{await pool.query('DELETE FROM sb78.users WHERE id=$1',[uid]);await pool.end();}
