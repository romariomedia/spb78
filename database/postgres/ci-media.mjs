import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianMediaService} from '../../server/russian-media.js';

if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Media integration must run only on disposable CI PostgreSQL');
const pool=createRussianPostgresPool();
const owner=randomUUID(),stranger=randomUUID(),objects=new Map(),assets=[];
const bytes=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.from('synthetic media fixture')]);
const storage={
 async put(key,value,mime){assert.equal(mime,'image/png');objects.set(key,Buffer.from(value));},
 async get(key){return objects.get(key);},
 async remove(key){objects.delete(key);}
};
const media=createRussianMediaService({pool,storage});
try{
 for(const id of [owner,stranger])await pool.query(
  "INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic media test','active')",[id]
 );
 const result=await media.upload(owner,bytes,'image/png');assets.push(result.id);
 assert.equal(result.bytes,bytes.length);
 const {rows}=await pool.query(
  "SELECT owner_user_id,provider,provider_key,public_url,media_type,mime_type,metadata->>'visibility' AS visibility FROM sb78.media_assets WHERE id=$1",
  [result.id]
 );
 assert.equal(rows.length,1);assert.equal(rows[0].owner_user_id,owner);
 assert.equal(rows[0].provider,'supabase_storage');
 assert.equal(rows[0].public_url,'');assert.equal(rows[0].visibility,'private');
 assert.equal(rows[0].mime_type,'image/png');
 assert.match(rows[0].provider_key,/^private\//);
 assert.deepEqual((await media.read(owner,result.id)).bytes,bytes);
 await assert.rejects(media.read(stranger,result.id),{code:'MEDIA_NOT_FOUND'});
 await assert.rejects(media.upload(owner,Buffer.from('fake'),'image/jpeg'),{code:'MEDIA_INVALID_FILE'});
 assert.equal(objects.size,1);
 console.log('Russian media PostgreSQL: private asset registry, owner-only read, no public URL, format validation verified.');
}finally{
 for(const id of assets)await pool.query('DELETE FROM sb78.media_assets WHERE id=$1',[id]).catch(()=>{});
 for(const id of [owner,stranger])await pool.query('DELETE FROM sb78.users WHERE id=$1',[id]).catch(()=>{});
 await pool.end();
}
