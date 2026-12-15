import test from 'node:test';
import assert from 'node:assert/strict';
import {createRussianCampaignRetirementHistory} from '../server/russian-campaign-retirement-history.js';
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
