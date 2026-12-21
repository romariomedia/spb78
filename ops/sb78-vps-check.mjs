// Standalone operator check. No env files, npm packages, writes or application rows.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {CATALOG_SQL,fingerprint} from './russian-schema-preflight.mjs';

export function classify(actual,baselines){
 const keys=Object.keys(actual);
 const compare=b=>keys.filter(k=>actual[k].count!==b?.[k]?.count||actual[k].sha256!==b?.[k]?.sha256);
 const differences=Object.fromEntries(['source078','replayed078','target'].map(k=>[k,compare(baselines[k])]));
 const matches=Object.keys(differences).filter(k=>!differences[k].length);
 const state=matches.length===1?matches[0]:'unknown';
 return {state,...(state==='unknown'?{differences}:{}),releaseReady:false};
}
export function readSnapshot(container='supabase-db',database='postgres'){
 const sql=`BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
 SET LOCAL search_path=pg_catalog;
 SET LOCAL statement_timeout='20s';
 SET LOCAL lock_timeout='2s';
 SELECT current_setting('server_version_num');
 SELECT row_to_json(catalog)::text FROM (${CATALOG_SQL}) AS catalog;
 ROLLBACK;`;
 const data=execFileSync('docker',['exec','-i','-u','postgres',container,'psql','-X','-w','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',database],
  {input:sql,encoding:'utf8',timeout:30000,maxBuffer:32*1024*1024,stdio:['pipe','pipe','pipe']});
 const [version,...rows]=data.trim().split('\n');
 if(Math.floor(Number(version)/10000)!==17)throw Error('UNSUPPORTED_POSTGRES');
 return fingerprint(rows.map(line=>JSON.parse(line)));
}
if(process.argv[1]&&resolve(process.argv[1])===import.meta.filename){
 try{
  if(process.argv.length!==3||process.argv[2]!=='--check')throw Error('USAGE');
  const expected=JSON.parse(readFileSync(new URL('./baselines.json',import.meta.url),'utf8'));
  if(!/^[a-f0-9]{40}$/.test(expected.revision))throw Error('BASELINE_INVALID');
  const result=classify(readSnapshot(),expected);
  console.log(JSON.stringify({referenceRevision:expected.revision,targetMigration:expected.latest,...result},null,2));
  if(result.state==='unknown')process.exitCode=1;
 }catch(e){
  console.error(['UNSUPPORTED_POSTGRES','USAGE','BASELINE_INVALID'].includes(e.message)?e.message:'READ_ONLY_CHECK_FAILED');
  process.exitCode=2;
 }
}
