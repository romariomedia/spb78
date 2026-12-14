import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {resolveRussianIdentity} from '../../server/russian-auth.js';
// Real integration test limited to an explicitly isolated, synthetic CI DB.
if(process.env.SB_MIGRATION_CI!=='yes')throw new Error('Integration test must run only in disposable CI');
const pool=createRussianPostgresPool();
const client=await pool.connect();
try{
 await client.query('BEGIN');
 const id='test-'+randomUUID();
 const supabaseId=randomUUID();
 await client.query('INSERT INTO sb78.users(id,display_name) VALUES ($1,$2)',[id,'Synthetic athlete']);
 await client.query('INSERT INTO sb78.user_identities(user_id,provider,provider_user_id) VALUES($1,$2,$3)',[id,'supabase',supabaseId]);
 assert.deepEqual(await resolveRussianIdentity(client,{provider:'supabase',providerUserId:supabaseId}),{uid:id});
 const row=await client.query('SELECT display_name FROM sb78.users WHERE id=$1',[id]);
 assert.equal(row.rows[0].display_name,'Synthetic athlete');
 await client.query('ROLLBACK');
 const remaining=await client.query('SELECT 1 FROM sb78.users WHERE id=$1',[id]);
 assert.equal(remaining.rowCount,0);
 await assert.rejects(client.query('SELECT id FROM auth.users'),{code:'42501'});
 await assert.rejects(client.query('CREATE TABLE sb78.denied_to_runtime (x int)'),{code:'42501'});
 console.log('PostgreSQL 17: isolated schema, restricted connection, synthetic identity and rollback verified.');
}finally{
 await client.query('ROLLBACK').catch(()=>{});
 client.release();
 await pool.end();
}
