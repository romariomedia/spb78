import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createDecipheriv,randomBytes} from 'node:crypto';
import {exportRussianMedia} from '../server/russian-media-backup.js';
const id='12345678-1234-1234-1234-123456789abc',bytes=Buffer.from('synthetic media'),key=randomBytes(32);
const record={id,owner_user_id:'fixture',provider_key:'private/fixture/'+id+'.jpg',public_url:'',mime_type:'image/jpeg',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),visibility:'private',cleanup_state:'live'};
function fixture({row=record,content=bytes,changed=false}={}){
 let scans=0;const chunks=[];
 return {chunks,options:{key,write:async b=>chunks.push(Buffer.from(b)),pool:{query:async(_,params)=>{if(params[0]!==null)return {rows:[]};scans++;return {rows:[changed&&scans===3?{...row,sha256:'a'.repeat(64)}:row]};}},storage:{verifyPrivateBucket:async()=>true,get:async()=>content}}};
}
function decrypt(buf){
 const header=buf.subarray(0,22);assert.equal(header.subarray(0,10).toString(),'SB78MEDIA1');
 const d=createDecipheriv('aes-256-gcm',key,header.subarray(10));d.setAAD(header);d.setAuthTag(buf.subarray(-16));
 return Buffer.concat([d.update(buf.subarray(22,-16)),d.final()]).toString().trim().split('\n').map(JSON.parse);
}
test('encrypted media archive preserves content and detects tampering',async()=>{
 const {options,chunks}=fixture();assert.deepEqual(await exportRussianMedia(options),{objects:1,bytes:bytes.length});
 const archive=Buffer.concat(chunks),lines=decrypt(archive);
 assert.equal(lines[1].key,record.provider_key);assert.deepEqual(Buffer.from(lines[1].data,'base64'),bytes);assert.equal(lines[2].count,1);
 assert.equal(archive.includes(Buffer.from(record.provider_key)),false);
 const altered=Buffer.from(archive);altered[30]^=1;assert.throws(()=>decrypt(altered));
});
test('refuses corrupt bytes, unsafe key, queued cleanup and changed registry',async()=>{
 for(const [params,message] of [[{content:Buffer.from('wrong')},'MEDIA_BACKUP_INTEGRITY_FAILED'],[{row:{...record,provider_key:'private/other/'+id+'.jpg'}},'MEDIA_BACKUP_REGISTRY_INVALID'],[{row:{...record,cleanup_state:'queued'}},'MEDIA_BACKUP_CLEANUP_IN_PROGRESS'],[{changed:true},'MEDIA_BACKUP_REGISTRY_CHANGED']]){
  await assert.rejects(exportRussianMedia(fixture(params).options),{message});
 }
});
