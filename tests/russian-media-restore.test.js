import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import {exportRussianMedia} from '../server/russian-media-backup.js';
import {inspectRussianMediaArchive,restoreVerifiedMedia} from '../server/russian-media-restore.js';
const key=randomBytes(32),id='12345678-1234-1234-1234-123456789abc',content=Buffer.from('synthetic recovery media');
const row={id,owner_user_id:'fixture',provider_key:'private/fixture/'+id+'.jpg',public_url:'',mime_type:'image/jpeg',bytes:content.length,sha256:createHash('sha256').update(content).digest('hex'),visibility:'private',cleanup_state:'live'};
const poolFor=r=>({query:async(_,p)=>({rows:p[0]===null?[r]:[]})});
async function fixture(){
 const chunks=[];await exportRussianMedia({key,pool:poolFor(row),storage:{verifyPrivateBucket:async()=>true,get:async()=>content},write:async b=>chunks.push(Buffer.from(b))});
 const buffer=Buffer.concat(chunks),archive={key,size:buffer.length,readAt:async(p,n)=>buffer.subarray(p,p+n)};
 const stored=new Map(),staged=new Map();
 const storage={verifyPrivateBucket:async()=>true,put:async(k,b)=>{assert.ok(!stored.has(k));stored.set(k,Buffer.from(b));},get:async k=>stored.get(k)};
 const stage={put:async(i,b)=>{assert.ok(!staged.has(i));staged.set(i,Buffer.from(b));},get:async i=>staged.get(i),entries:async()=>[...staged.keys()]};
 return {buffer,archive,stored,storage,stage,pool:poolFor(row)};
}
test('verified archive round trip into isolated storage',async()=>{
 const f=await fixture();assert.equal((await inspectRussianMediaArchive(f.archive)).count,1);
 assert.deepEqual(await restoreVerifiedMedia(f),{objects:1,bytes:content.length});assert.deepEqual(f.stored.get(row.provider_key),content);
});
test('tampered archive and wrong key cause no storage writes',async()=>{
 for(const wrongKey of [false,true]){const f=await fixture();if(wrongKey)f.archive.key=randomBytes(32);else f.buffer[f.buffer.length-1]^=1;
 await assert.rejects(restoreVerifiedMedia(f));assert.equal(f.stored.size,0);}
});
test('mismatched restored registry causes no storage writes',async()=>{
 const f=await fixture();f.pool=poolFor({...row,owner_user_id:'another'});await assert.rejects(restoreVerifiedMedia(f));assert.equal(f.stored.size,0);
});
