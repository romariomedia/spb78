import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,symlink,chmod,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {cpuCounters,cpuPercent,availableMemory,createRussianSystemDiagnostics} from '../server/russian-system-diagnostics.js';
import {parseBackupReceipt,readBackupReceipt,recordBackupSuccess} from '../server/russian-backup-status.js';
test('resource samples reject inconsistent counters and missing memory',()=>{
 const cpus=(user,idle)=>[{times:{user,nice:0,sys:0,idle,irq:0}}];
 assert.equal(cpuPercent(cpuCounters(cpus(10,90)),cpuCounters(cpus(60,140))),50);
 assert.equal(cpuPercent(cpuCounters(cpus(10,90)),cpuCounters(cpus(10,90))),null);
 assert.equal(cpuPercent(cpuCounters(cpus(10,90)),cpuCounters(cpus(1,2))),null);
 assert.equal(cpuCounters([]),null);
 assert.equal(availableMemory('MemTotal: 2048 kB\nMemAvailable: 1000 kB\n',2097152),1024000);
 assert.equal(availableMemory('MemFree: 1 kB',2097152),null);
 assert.equal(availableMemory('MemAvailable: 4000 kB',2097152),null);
});
test('backup receipts expose only validated metadata and reject unsafe files',{skip:typeof process.getuid!=='function'},async()=>{
 const root=await mkdtemp(join(tmpdir(),'sb78-receipt-')),dir=join(root,'status'),owner=process.getuid(),now=Date.parse('2026-12-15T10:00:00Z');
 try{
  assert.equal(await readBackupReceipt('database',{dir,owner,now}),null);
  await recordBackupSuccess('database',1024,{dir,owner,now});
  assert.equal((await stat(dir)).mode&0o777,0o755);
  assert.deepEqual(await readBackupReceipt('database',{dir,owner,now}),{kind:'database',completedAt:new Date(now).toISOString(),bytes:1024});
  await recordBackupSuccess('database',2048,{dir,owner,now});assert.equal((await readBackupReceipt('database',{dir,owner,now})).bytes,2048);
  assert.throws(()=>parseBackupReceipt(JSON.stringify({kind:'database',bytes:10,completedAt:new Date(now+120000).toISOString()}),'database',now));
  assert.throws(()=>parseBackupReceipt(JSON.stringify({kind:'database',bytes:10,completedAt:new Date(now).toISOString(),path:'private'}),'database',now));
  await chmod(join(dir,'database.json'),0o666);assert.equal(await readBackupReceipt('database',{dir,owner,now}),null);
  await writeFile(join(root,'other'),'{}');await symlink(join(root,'other'),join(dir,'media.json'));assert.equal(await readBackupReceipt('media',{dir,owner,now}),null);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('diagnostics requires admin for every read and coalesces fixed local probes',async()=>{
 const calls=[],queries=[];let clock=Date.parse('2026-12-15T10:00:00Z'),samples=0,auths=0;
 const source=createRussianSystemDiagnostics({pool:{query:async sql=>{queries.push(sql);return {rows:[]};}},requireAdmin:async token=>{auths++;return token==='admin'?{authorized:true,email:'fixture@example.test'}:null;},adminStageKey:'b'.repeat(64),now:()=>clock,resources:async()=>{samples++;return {cpu:{cores:2,usagePercent:50},memory:null,disk:null};},backupReader:async()=>null,fetchImpl:async(url,init)=>{calls.push({url,init});if(url.includes(':3013/'))throw Error('offline');const stage=url.includes(':3012/')?'russian-admin':'russian-admin-ui';return new Response(JSON.stringify({status:'ok',stage,production:false}),{headers:{'content-type':'application/json'}});}});
 await assert.rejects(source.dashboard('other'),{code:'ADMIN_ACCESS_DENIED'});assert.equal(samples,0);
 const [a,b]=await Promise.all([source.dashboard('admin'),source.dashboard('admin')]);assert.deepEqual(a,b);assert.equal(samples,1);assert.equal(queries.length,1);assert.equal(calls.length,3);
 assert.deepEqual(a.services.map(x=>[x.id,x.status]),[['database','ok'],['user_api','unknown'],['admin_api','ok'],['user_ui','unavailable'],['admin_ui','ok']]);
 assert.equal(calls.find(x=>x.url.includes(':3012/')).init.headers['X-SB78-Admin-Stage-Key'],'b'.repeat(64));
 assert.ok(calls.every(x=>x.url.startsWith('http://127.0.0.1:')&&x.init.redirect==='error'));
 assert.ok(!JSON.stringify(a).includes('b'.repeat(64)));assert.ok(a.backups.every(x=>x.completedAt===null&&x.bytes===null));
 await assert.rejects(source.dashboard('other'),{code:'ADMIN_ACCESS_DENIED'});assert.equal(auths,4);
 await source.dashboard('admin');assert.equal(samples,1);clock+=15001;await source.dashboard('admin');assert.equal(samples,2);
});
