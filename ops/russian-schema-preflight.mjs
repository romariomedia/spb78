#!/usr/bin/env node
// Compare catalog metadata only; never read application rows or replay migrations.
import {createHash} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {inventory} from './russian-release-inventory.mjs';

const groups=['relations','columns','constraints','indexes','sequences','routines','triggers','policies','schemaPrivileges','relationPrivileges','columnPrivileges','routinePrivileges'];
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const isSha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const isRevision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const safeCount=value=>Number.isSafeInteger(value)&&value>=0;
const fail=code=>{throw Error(code);};

// Stable names, definitions and effective permissions, never OIDs, data rows,
// statistics, sequence values, credentials, or raw definitions in output.
export const CATALOG_SQL=`
WITH ns AS (SELECT oid FROM pg_namespace WHERE nspname='sb78'),
rels AS (SELECT c.* FROM pg_class c JOIN ns ON c.relnamespace=ns.oid WHERE c.relkind IN ('r','p','v','m','f','S')),
cols AS (SELECT r.relname,r.oid AS relid,a.* FROM rels r JOIN pg_attribute a ON a.attrelid=r.oid WHERE a.attnum>0 AND NOT a.attisdropped AND r.relkind<>'S'),
routines AS (SELECT p.* FROM pg_proc p JOIN ns ON p.pronamespace=ns.oid WHERE p.prokind<>'a'),
roles(role) AS (VALUES ('sb78_runtime'),('sb78_api'),('anon'),('authenticated'),('service_role'))
SELECT 'relations' AS section,jsonb_build_array(relname,relkind,relpersistence,relrowsecurity,relforcerowsecurity,
 CASE WHEN relkind IN ('v','m') THEN pg_get_viewdef(oid,false) END) AS item FROM rels
UNION ALL SELECT 'columns',jsonb_build_array(c.relname,c.attname,format_type(c.atttypid,c.atttypmod),c.attnotnull,c.attidentity,c.attgenerated,
 CASE WHEN c.attcollation<>0 THEN c.attcollation::regcollation::text END,pg_get_expr(d.adbin,d.adrelid,false))
 FROM cols c LEFT JOIN pg_attrdef d ON d.adrelid=c.relid AND d.adnum=c.attnum
UNION ALL SELECT 'constraints',jsonb_build_array(r.relname,c.conname,c.contype,pg_get_constraintdef(c.oid,false),c.convalidated,c.condeferrable,c.condeferred)
 FROM pg_constraint c JOIN rels r ON c.conrelid=r.oid
UNION ALL SELECT 'indexes',jsonb_build_array(r.relname,i.relname,pg_get_indexdef(i.oid),x.indisvalid,x.indisready,x.indislive)
 FROM pg_index x JOIN rels r ON x.indrelid=r.oid JOIN pg_class i ON i.oid=x.indexrelid
UNION ALL SELECT 'sequences',jsonb_build_array(r.relname,format_type(s.seqtypid,NULL),s.seqstart::text,s.seqincrement::text,s.seqmax::text,s.seqmin::text,s.seqcache::text,s.seqcycle)
 FROM pg_sequence s JOIN rels r ON r.oid=s.seqrelid
UNION ALL SELECT 'routines',jsonb_build_array(p.proname,pg_get_function_identity_arguments(p.oid),pg_get_functiondef(p.oid))
 FROM routines p
UNION ALL SELECT 'triggers',jsonb_build_array(r.relname,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid,false))
 FROM pg_trigger t JOIN rels r ON r.oid=t.tgrelid WHERE NOT t.tgisinternal
UNION ALL SELECT 'policies',jsonb_build_array(r.relname,p.polname,p.polcmd,p.polpermissive,
 (SELECT jsonb_agg(CASE WHEN a.roleid=0 THEN 'public' ELSE pg_get_userbyid(a.roleid) END ORDER BY CASE WHEN a.roleid=0 THEN 'public' ELSE pg_get_userbyid(a.roleid) END) FROM unnest(p.polroles) a(roleid)),
 pg_get_expr(p.polqual,p.polrelid,false),pg_get_expr(p.polwithcheck,p.polrelid,false))
 FROM pg_policy p JOIN rels r ON r.oid=p.polrelid
UNION ALL SELECT 'schemaPrivileges',jsonb_build_array(role,priv,has_schema_privilege(role,ns.oid,priv))
 FROM ns CROSS JOIN roles CROSS JOIN (VALUES ('USAGE'),('CREATE'),('USAGE WITH GRANT OPTION'),('CREATE WITH GRANT OPTION')) v(priv)
UNION ALL SELECT 'relationPrivileges',jsonb_build_array(r.relname,role,priv,
 CASE WHEN r.relkind='S' THEN has_sequence_privilege(role,r.oid,priv) ELSE has_table_privilege(role,r.oid,priv) END)
 FROM rels r CROSS JOIN roles CROSS JOIN LATERAL unnest(CASE WHEN r.relkind='S' THEN ARRAY['USAGE','SELECT','UPDATE'] ELSE ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] END) p(privilege) CROSS JOIN (VALUES (''),(' WITH GRANT OPTION')) g(suffix) CROSS JOIN LATERAL (SELECT p.privilege||g.suffix AS priv) v
UNION ALL SELECT 'columnPrivileges',jsonb_build_array(c.relname,c.attname,role,priv,has_column_privilege(role,c.relid,c.attnum,priv))
 FROM cols c CROSS JOIN roles CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('REFERENCES')) p(privilege) CROSS JOIN (VALUES (''),(' WITH GRANT OPTION')) g(suffix) CROSS JOIN LATERAL (SELECT p.privilege||g.suffix AS priv) v
UNION ALL SELECT 'routinePrivileges',jsonb_build_array(p.proname,pg_get_function_identity_arguments(p.oid),role,priv,has_function_privilege(role,p.oid,priv))
 FROM routines p CROSS JOIN roles CROSS JOIN (VALUES ('EXECUTE'),('EXECUTE WITH GRANT OPTION')) v(priv)
`;

// PostgreSQL 17 re-parses a varchar constant array cast as individual text
// casts on pg_restore. Preserve literal values, order, operators and all ACLs.
export function canonicalCatalogItem({section,item}){
 const field=section==='constraints'&&item[2]==='c'?3:section==='indexes'?2:-1;
 if(field<0||typeof item[field]!=='string')return item;
 const sql=item[field];
 const canonical=sql.replace(/'(?:''|[^'])*'|"(?:""|[^"])*"|\(ARRAY\[('[a-zA-Z0-9_-]+'::character varying(?:, '[a-zA-Z0-9_-]+'::character varying)*)\]\)::text\[\]/g,
  (match,values)=>values?'ARRAY['+values.split(', ').map(v=>'('+v+')::text').join(', ')+']':match);
 return item.map((value,i)=>i===field?canonical:value);
}
export function fingerprint(rows){
 const by=Object.fromEntries(groups.map(g=>[g,[]]));
 for(const row of rows){
  if(!Object.hasOwn(by,row.section)||!Array.isArray(row.item))fail('SCHEMA_CATALOG_INVALID');
  by[row.section].push(JSON.stringify(canonicalCatalogItem(row)));
 }
 // An empty schema or missing catalog sections must not become an accepted baseline.
 for(const g of ['relations','columns','constraints','indexes','schemaPrivileges','relationPrivileges','columnPrivileges'])if(!by[g].length)fail('SCHEMA_CATALOG_INCOMPLETE');
 return Object.fromEntries(groups.map(g=>[g,{count:by[g].length,sha256:hash(by[g].sort())}]));
}

export async function collectSchema(pool){
 const client=await pool.connect();let inTransaction=false;
 try{
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');inTransaction=true;
  await client.query('SET LOCAL search_path = pg_catalog');
  await client.query("SET LOCAL statement_timeout = '15s'");
  const {rows:[version]}=await client.query("SELECT current_setting('server_version_num')::integer AS version");
  const pgMajor=Math.floor(version?.version/10000);
  if(pgMajor!==17)fail('SCHEMA_POSTGRES_MAJOR_UNSUPPORTED');
  const {rows}=await client.query(CATALOG_SQL);
  return {pgMajor,sections:fingerprint(rows)};
 }finally{
  try{if(inTransaction)await client.query('ROLLBACK');}finally{client.release();}
 }
}

export function buildManifest(source,snapshot,revision){
 if(!isRevision(revision))fail('SCHEMA_REVISION_INVALID');
 return {formatVersion:1,revision,pgMajor:snapshot.pgMajor,migrationCount:source.migrationCount,latestMigration:source.latest,
  migrationSha256:hash(source.migrations),sections:snapshot.sections};
}
function validManifest(m){
 return m&&m.formatVersion===1&&isRevision(m.revision)&&m.pgMajor===17&&Number.isSafeInteger(m.migrationCount)&&m.migrationCount>0&&
  typeof m.latestMigration==='string'&&/^\d{3}_[a-z0-9_]+\.sql$/.test(m.latestMigration)&&isSha(m.migrationSha256)&&
  m.sections&&Object.keys(m.sections).length===groups.length&&groups.every(g=>m.sections[g]&&safeCount(m.sections[g].count)&&isSha(m.sections[g].sha256));
}
export function compareManifests(expected,actual){
 if(!validManifest(expected)||!validManifest(actual))fail('SCHEMA_BASELINE_INVALID');
 const mismatches=['revision','pgMajor','migrationCount','latestMigration','migrationSha256'].filter(k=>expected[k]!==actual[k]);
 for(const g of groups)if(expected.sections[g].count!==actual.sections[g].count||expected.sections[g].sha256!==actual.sections[g].sha256)mismatches.push(g);
 return {schemaMatches:mismatches.length===0,mismatches,revision:actual.revision,migrationCount:actual.migrationCount,
  latestMigration:actual.latestMigration,releaseReady:false};
}

async function main(args){
 const [mode,revision,file]=args;
 if(!isRevision(revision)||!(mode==='--capture'&&args.length===2||mode==='--compare'&&args.length===3))fail('SCHEMA_PREFLIGHT_USAGE');
 if(mode==='--capture'&&(process.env.SB_MIGRATION_CI!=='yes'||process.env.GITHUB_ACTIONS!=='true'||revision!==process.env.GITHUB_SHA))fail('SCHEMA_CAPTURE_CI_ONLY');
 let expected;
 if(mode==='--compare'){
  if((await stat(file)).size>32768)fail('SCHEMA_BASELINE_INVALID');
  expected=JSON.parse(await readFile(file,'utf8'));
  if(!validManifest(expected))fail('SCHEMA_BASELINE_INVALID');
 }
 const {createRussianPostgresPool}=await import('../server/russian-postgres.js');
 const source=await inventory();
 const pool=createRussianPostgresPool();
 try{
  const actual=buildManifest(source,await collectSchema(pool),revision);
  if(mode==='--capture')console.log(JSON.stringify(actual));
  else{
   const result=compareManifests(expected,actual);
   console.log(JSON.stringify(result));
   if(!result.schemaMatches)process.exitCode=1;
  }
 }finally{await pool.end();}
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(import.meta.filename)){
 main(process.argv.slice(2)).catch(error=>{
  // Never emit postgres errors, definitions, connection strings or stack traces.
  console.error(/^SCHEMA_[A-Z_]+$/.test(error?.message||'')?error.message:'SCHEMA_PREFLIGHT_FAILED');
  process.exitCode=2;
 });
}
