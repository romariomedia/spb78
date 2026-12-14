import test from 'node:test';
import assert from 'node:assert/strict';
import {russianPostgresConfig,verifyRussianDatabase,createRussianPostgresPool} from '../server/russian-postgres.js';
const env={SB_POSTGRES_URL:'postgres://sb78_api:fixture-password-only@127.0.0.1:5432/postgres'};
const valid={username:'sb78_api',unprivileged:true,runtime_member:true,schema_usage:true,no_schema_create:true,no_public_create:true,no_database_create:true,only_runtime_membership:true,runtime_not_inheriting:true,not_schema_owner:true,limited_users_access:true,no_foreign_data_access:true};
test('local PostgreSQL accepts only dedicated runtime credentials over the loopback address',()=>{
 assert.equal(russianPostgresConfig(env).host,'127.0.0.1');
 assert.equal(russianPostgresConfig(env).max,4);
 for(const url of [
  'postgres://postgres:fixture-password-only@127.0.0.1:5432/postgres',
  'postgres://sb78_api:fixture-password-only@other.example:5432/postgres',
  'postgres://sb78_api:short@127.0.0.1:5432/postgres',
  'postgres://sb78_api:fixture-password-only@127.0.0.1/postgres',
  'postgres://sb78_api:fixture-password-only@127.0.0.1:5432/postgres?options=unsafe',
  'not-a-url']){
  assert.throws(()=>russianPostgresConfig({SB_POSTGRES_URL:url}),/LOCAL_POSTGRES_CONFIG_INVALID/);
 }
});
test('actual SQL role verification rejects every missing privilege safeguard',async()=>{
 assert.deepEqual(await verifyRussianDatabase({query:async()=>({rows:[valid]})}),{ok:true,schema:'sb78',role:'sb78_api'});
 for(const key of Object.keys(valid).filter(key=>key!=='username')){
  const bad={...valid,[key]:false};
  await assert.rejects(verifyRussianDatabase({query:async()=>({rows:[bad]})}),{code:'LOCAL_POSTGRES_ROLE_UNSAFE'});
 }
 await assert.rejects(verifyRussianDatabase({query:async()=>({rows:[{...valid,username:'postgres'}]})}),{code:'LOCAL_POSTGRES_ROLE_UNSAFE'});
});
test('pool verifies connection role on creation and logs only generic errors',async()=>{
 let callback,config;class FakePool{constructor(c){config=c;}on(event,cb){assert.equal(event,'error');callback=cb;}}
 const errors=[];createRussianPostgresPool(env,{PoolClass:FakePool,onBackgroundError:v=>errors.push(v)});
 await config.onConnect({query:async()=>({rows:[valid]})});
 callback(Error('secret connection information'));
 assert.deepEqual(errors,['LOCAL_POSTGRES_BACKGROUND_ERROR']);
});
