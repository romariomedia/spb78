import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyMigrationInventory,inventory} from '../ops/russian-release-inventory.mjs';
test('migration inventory rejects missing, duplicate and reordered migrations',()=>{
 const files=['001_a.sql','002_b.sql','ci-fixture.sql'],line=f=>'< database/postgres/'+f;
 assert.deepEqual(verifyMigrationInventory(files,files.slice(0,2).map(line).join('\n')),files.slice(0,2));
 assert.throws(()=>verifyMigrationInventory(files,line(files[0])),/MISMATCH/);
 assert.throws(()=>verifyMigrationInventory(files,[files[1],files[0]].map(line).join('\n')),/MISMATCH/);
 assert.throws(()=>verifyMigrationInventory(['001_a.sql','003_c.sql'],''),/GAP/);
 assert.throws(()=>verifyMigrationInventory(['001_a.sql','001_b.sql'],''),/DUPLICATE/);
});
test('release inventory records checked migration digests without claiming APK readiness',async()=>{
 const r=await inventory();assert.ok(r.migrationCount>=64);assert.ok(r.migrations.every(x=>/^[a-f0-9]{64}$/.test(x.sha256)));
 assert.equal(r.releaseReady,false);assert.equal(r.android.migratedApkVerified,false);assert.equal(r.stage.liveDeviceVerified,false);
});
