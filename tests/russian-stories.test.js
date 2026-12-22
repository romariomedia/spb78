import test from 'node:test';
import assert from 'node:assert/strict';
import {createRussianStories} from '../server/russian-stories.js';
const now=Date.parse('2026-12-15T12:00:00Z');
const uid='test-user',asset='12345678-1234-4234-8234-123456789abc',requestId='12345678-1234-4234-8234-123456789def';
const input={mediaAssetId:asset,requestId,caption:' Тренировка ',confirmed:true};
function fixture({verified=true,count=0,video=false,allowVideos=false,existing=null,at=now}={}){
 const calls=[],user={id:uid,status:'active',is_verified:verified,premium_until:null,raw_profile:{}};
 const row={id:'a'.repeat(64),author_user_id:uid,display_name:'Test',media_asset_id:asset,media_type:video?'video':'image',caption:'Тренировка',created_at:new Date(at),expires_at:new Date(at+86400000)};
 const query=async(sql,args=[])=>{
  calls.push({sql,args});
  if(sql.includes('SELECT id,display_name'))return {rows:[user]};
  if(sql.includes('SELECT s.*'))return {rows:[row]};
  if(sql.includes('SELECT * FROM sb78.stories'))return {rows:existing?[existing]:[]};
  if(sql.includes('count(*)'))return {rows:[{n:count}]};
  if(sql.includes('SELECT id FROM sb78.media_assets'))return {rowCount:video&&!args[3]?0:1,rows:[{id:asset}]};
  return {rows:[],rowCount:1};
 };
 const pool={query,connect:async()=>({query,release(){}})};
 return {service:createRussianStories({pool,now:()=>at,allowVideos}),calls,row};
}
test('story listing exposes video capability and excludes video when disabled',async()=>{
 for(const allowVideos of [false,true]){
  const {service,calls}=fixture({video:true,allowVideos});
  const result=await service.list(uid);
  assert.equal(result.videoEnabled,allowVideos);
  assert.equal(result.stories.length,allowVideos?1:0);
  assert.match(calls[1].sql,/expires_at>\$2/);
  assert.match(calls[1].sql,/removed_at IS NULL/);
 }
});
test('photo story transaction sets exactly 24 hour lifetime',async()=>{
 const {service,calls}=fixture();
 assert.match((await service.create(uid,input)).id,/^[a-f0-9]{64}$/);
 const insert=calls.find(c=>c.sql.startsWith('INSERT INTO sb78.stories'));
 assert.equal(insert.args[5]-insert.args[4],86400000);
 assert.equal(insert.args[3],'Тренировка');
 assert.equal(calls.at(-1).sql,'COMMIT');
});
test('video creation respects feature flag',async()=>{
 const off=fixture({video:true});
 await assert.rejects(off.service.create(uid,input),{code:'STORY_MEDIA_NOT_FOUND'});
 assert.equal(off.calls.at(-1).sql,'ROLLBACK');
 const on=fixture({video:true,allowVideos:true});
 await on.service.create(uid,input);
 assert.equal(on.calls.at(-1).sql,'COMMIT');
});
test('verification and common daily quota apply before media insertion',async()=>{
 for(const [options,code] of [[{verified:false},'STORY_PROFILE_REQUIRED'],[{count:5},'STORY_LIMIT']]){
  const {service,calls}=fixture(options);
  await assert.rejects(service.create(uid,input),{code});
  assert.ok(!calls.some(c=>c.sql.startsWith('INSERT INTO')));
  assert.equal(calls.at(-1).sql,'ROLLBACK');
 }
});
test('retry returns existing story without inserting another row',async()=>{
 const {service,calls}=fixture({existing:{media_asset_id:asset,caption:'Тренировка',expires_at:new Date(now+86400000),removed_at:null}});
 await service.create(uid,input);
 assert.ok(!calls.some(c=>c.sql.startsWith('INSERT INTO')));
 assert.equal(calls.at(-1).sql,'COMMIT');
});

test('verified free account may post stories after beta',async()=>{const {service}=fixture({at:Date.parse('2027-01-02T00:00:00Z')});assert.match((await service.create(uid,input)).id,/^[a-f0-9]{64}$/);});
