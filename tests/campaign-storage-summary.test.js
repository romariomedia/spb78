import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeCampaignStorage} from '../server/russian-campaign-storage-summary.js';
test('storage report uses fixed media scope, matching archive and external references',async()=>{
 const calls=[],pool={query:async(sql,args)=>{calls.push({sql,args});return {rows:[{state:'protected',count:2,bytes:'1024'},{state:'review_candidate',count:1,bytes:'512'}]};}};
 const result=await summarizeCampaignStorage(pool,'video',Date.parse('2027-01-08'),64*1024*1024);
 assert.equal(result.count,3);assert.equal(result.bytes,1536);assert.equal(result.states.grace.count,0);
 assert.match(calls[0].sql,/sb78\.campaign_video_archive_confirmations/);
 assert.match(calls[0].sql,/sb78\.campaign_video_retirement_receipts/);
 assert.match(calls[0].sql,/sb78\.place_catalog/);
 assert.match(calls[0].sql,/sb78\.city_public_catalog/);
 assert.match(calls[0].sql,/r\.confirmed_at<=\$1/);
 assert.equal(calls[0].args[1].toISOString(),'2027-01-01T00:00:00.000Z');
 await assert.rejects(summarizeCampaignStorage(pool,'other',0,1),/INVALID_CAMPAIGN_MEDIA_KIND/);
 assert.equal(calls.length,1);
});
