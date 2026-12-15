import test from 'node:test';
import assert from 'node:assert/strict';
import {createRussianCampaignRetirementHistory,createRussianCampaignMediaHistory} from '../server/russian-campaign-retirement-history.js';
const confirmation_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',row={confirmation_id,campaign_id:'fixture',campaign_name:'Fixture',retired_at:'2027-01-08T01:30:00Z',image_count:2,content_bytes:2048};
test('retirement history requires admin and returns bounded read-only receipts',async()=>{
 const calls=[];const service=createRussianCampaignRetirementHistory({pool:{query:async(sql,args)=>{calls.push({sql,args});return {rows:[{campaigns:2,images:'4',bytes:'4096',items:[row,{...row,confirmation_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'}]}]};}},requireAdmin:async token=>token==='ok'?{authorized:true,email:'fixture@example.test'}:null,now:()=>Date.parse('2027-01-09')});
 await assert.rejects(service.list('bad'),{code:'ADMIN_ACCESS_DENIED'});assert.equal(calls.length,0);
 await assert.rejects(service.list('ok',{limit:100}),{code:'ADMIN_INVALID_INPUT'});
 const result=await service.list('ok',{limit:1});
 assert.deepEqual(result.totals,{campaigns:2,images:4,contentBytes:4096});
 assert.equal(result.items.length,1);assert.equal(result.nextCursor,confirmation_id);
 assert.match(calls[0].sql,/^WITH totals AS/);assert.deepEqual(calls[0].args,[null,2]);
 assert.equal(result.items[0].contentBytes,2048);
});

test('combined history keeps distinct campaigns and separates file types and cursor',async()=>{
 const calls=[],video={...row,kind:'video',file_count:1,content_bytes:8192},image={...row,kind:'image',file_count:2};
 const service=createRussianCampaignMediaHistory({pool:{query:async(sql,args)=>{calls.push({sql,args});return {rows:[{operations:2,campaigns:1,images:'2',videos:'1',image_bytes:'2048',video_bytes:'8192',items:[video,image]}]};}},requireAdmin:async token=>token==='ok'?{authorized:true,email:'fixture@example.test'}:null});
 await assert.rejects(service.list('bad'),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(service.list('ok',{kind:'video',after:{kind:'image',id:confirmation_id}}),{code:'ADMIN_INVALID_INPUT'});
 const result=await service.list('ok',{limit:1});
 assert.deepEqual(result.totals,{operations:2,campaigns:1,images:2,videos:1,imageBytes:2048,videoBytes:8192,contentBytes:10240});
 assert.deepEqual(result.nextCursor,{kind:'video',id:confirmation_id});assert.equal(result.items[0].kind,'video');assert.match(calls[0].sql,/UNION ALL/);assert.deepEqual(calls[0].args,['all',null,null,2]);
});
