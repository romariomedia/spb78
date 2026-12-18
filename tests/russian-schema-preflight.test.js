import test from 'node:test';
import assert from 'node:assert/strict';
import {fingerprint,collectSchema,buildManifest,compareManifests,CATALOG_SQL} from '../ops/russian-schema-preflight.mjs';

const sections=['relations','columns','constraints','indexes','schemaPrivileges','relationPrivileges','columnPrivileges'];
const rows=sections.map(section=>({section,item:['fixture','metadata']}));
const revision='a'.repeat(40);
const source={migrationCount:78,latest:'078_box_stock_reviews.sql',migrations:[{name:'078_box_stock_reviews.sql',sha256:'b'.repeat(64)}]};
const make=(r=rows,s=source,rev=revision)=>buildManifest(s,{pgMajor:17,sections:fingerprint(r)},rev);
test('catalog fingerprint is order independent and emits only digests',()=>{
 const r=[...rows,{section:'columns',item:['fixture','private-definition']}];
 assert.deepEqual(fingerprint(r),fingerprint(r.slice().reverse()));
 assert.ok(!JSON.stringify(fingerprint(r)).includes('private-definition'));
 assert.throws(()=>fingerprint([]),/INCOMPLETE/);
 assert.throws(()=>fingerprint([...rows,{section:'unknown',item:[]}]),/INVALID/);
});
test('comparison fails closed for altered, missing or additional metadata and different migration bytes',()=>{
 const first=make();
 assert.deepEqual(compareManifests(first,make()),{schemaMatches:true,mismatches:[],revision,migrationCount:78,latestMigration:source.latest,releaseReady:false});
 for(const section of ['columns','indexes','constraints','relationPrivileges','columnPrivileges']){
  const changed=rows.map(r=>r.section===section?{...r,item:['changed']}:r);
  assert.deepEqual(compareManifests(first,make(changed)).mismatches,[section]);
 }
 assert.deepEqual(compareManifests(first,make([...rows,{section:'relations',item:['extra']}])).mismatches,['relations']);
 assert.deepEqual(compareManifests(first,make(rows,{...source,migrations:[{...source.migrations[0],sha256:'c'.repeat(64)}]})).mismatches,['migrationSha256']);
 assert.deepEqual(compareManifests(first,make(rows,source,'d'.repeat(40))).mismatches,['revision']);
 const partial=structuredClone(first);delete partial.sections.routines;
 assert.throws(()=>compareManifests(partial,first),/BASELINE_INVALID/);
 assert.throws(()=>compareManifests({...first,pgMajor:16},first),/BASELINE_INVALID/);
});
test('database collection uses one read-only snapshot and releases on success or error',async()=>{
 for(const bad of [false,true]){
  const calls=[];let released=false;
  const pool={connect:async()=>({query:async sql=>{
   calls.push(sql);
   if(sql===CATALOG_SQL){if(bad)throw new Error('test');return {rows};}
   if(sql.includes('server_version_num'))return {rows:[{version:170006}]};
   return {rows:[]};
  },release:()=>{released=true;}})};
  if(bad)await assert.rejects(collectSchema(pool),/test/);
  else assert.deepEqual(await collectSchema(pool),{pgMajor:17,sections:fingerprint(rows)});
  assert.equal(calls[0],'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  assert.equal(calls.at(-1),'ROLLBACK');
  assert.equal(released,true);
 }
});
