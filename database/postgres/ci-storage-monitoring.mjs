import assert from 'node:assert/strict';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianStorageMonitoring} from '../../server/russian-storage-monitoring.js';
import {beginMaintenance} from '../../server/russian-maintenance-status.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool();
try{
 const monitor=createRussianStorageMonitoring({pool,requireAdmin:async token=>token==='fixture'?{authorized:true,email:'ci@example.test'}:null});
 await assert.rejects(monitor.dashboard('invalid'),{code:'ADMIN_ACCESS_DENIED'});
 const first=await monitor.dashboard('fixture');assert.equal(first.mode,'read_only');assert.equal(first.vpsDiskBytes,null);assert.ok(first.allocatedDatabaseBytes>0);assert.equal(first.jobs.length,5);assert.equal(first.groups.length,3);assert.equal(first.external.length,3);
 assert.ok(first.retired.events>=5);assert.ok(first.retired.eventPosters>=3);assert.ok(first.retired.eventBytes>0);
 const old=await beginMaintenance(pool,'event'),recent=await beginMaintenance(pool,'event');
 await old('failed');assert.equal((await monitor.dashboard('fixture')).jobs.find(x=>x.job==='event').status,'running');
 await recent('warning');assert.equal((await monitor.dashboard('fixture')).jobs.find(x=>x.job==='event').status,'warning');
 const retry=await beginMaintenance(pool,'event');await retry('completed');const last=(await monitor.dashboard('fixture')).jobs.find(x=>x.job==='event');assert.equal(last.status,'completed');assert.ok(Date.parse(last.finishedAt)>=Date.parse(last.startedAt));
 await assert.rejects(beginMaintenance(pool,'arbitrary'));
 const {rows:[expected]}=await pool.query('SELECT count(*)::int AS count,COALESCE(sum(octet_length(bytes)),0)::bigint AS bytes FROM sb78.catalog_photo_assets');
 assert.deepEqual((await monitor.dashboard('fixture')).groups.find(x=>x.kind==='catalog'),{kind:'catalog',count:expected.count,bytes:Number(expected.bytes)});
 console.log('Storage monitoring: isolated read-only counters, access checks and bounded latest run status passed');
}finally{await pool.end();}
