import test from 'node:test';
import assert from 'node:assert/strict';
import {planPartnerMediaRetirement,createRussianPartnerMediaInventory,createRussianPartnerMediaAdmin} from '../server/russian-partner-media-inventory.js';
const at=Date.parse('2027-02-01T00:00:00Z'),old='2027-01-20T00:00:00Z',recent='2027-01-30T00:00:00Z',future='2027-03-01T00:00:00Z';
const file=n=>'/catalog-photos/partners/'+n+'.webp';
const row=(id,path,extra={})=>({id,ends_at:old,published:true,...extra,card:{coverUrl:path,mediaArchiveConfirmed:true,...extra.card}});
test('expired campaign files are review candidates, never automatic deletion',()=>{
 const p=planPartnerMediaRetirement([row('a',file('a')),row('b',file('b'),{card:{mediaArchiveConfirmed:false}})],[],at);
 assert.equal(p.reviewCandidates,1);assert.equal(p.awaitingArchive,1);
 assert.ok(p.items.every(x=>x.automaticDeletion===false));
 assert.equal(p.items[1].reasons[0],'archive_not_confirmed');
});
test('shared, draft, scheduled, grace-period and held media stay protected',()=>{
 const campaigns=[row('old',file('shared')),row('future',file('shared'),{ends_at:future}),row('draft',file('draft'),{published:false}),row('recent',file('recent'),{ends_at:recent}),row('held',file('held'),{card:{retentionHold:true}}),row('catalogue',file('catalogue'))];
 const p=planPartnerMediaRetirement(campaigns,[{media:[{url:file('catalogue')}]}],at);
 assert.equal(p.protected,5);assert.equal(p.reviewCandidates,0);
 assert.ok(p.items.find(x=>x.path===file('shared')).reasons.includes('current_or_scheduled'));
 assert.ok(p.items.find(x=>x.path===file('catalogue')).reasons.includes('catalogue_reference'));
});
test('unmanaged and unsafe paths are not retirement candidates',()=>{
 const p=planPartnerMediaRetirement([row('external','https://example.test/clip.mp4'),row('unsafe','/catalog-photos/partners/../other.webp'),row('other','/catalog-photos/asset-123.webp')],[],at);
 assert.equal(p.total,0);
});
test('inventory uses one read-only query and contains no storage mutation',async()=>{
 const calls=[];const pool={query:async sql=>{calls.push(sql);return {rows:[{campaigns:[row('old',file('old'))],other_cards:[]}]};}};
 const report=await createRussianPartnerMediaInventory({pool,now:()=>at}).preview();
 assert.equal(report.reviewCandidates,1);assert.equal(calls.length,1);assert.match(calls[0],/^SELECT /);
});

test('admin inventory requires authorization, supports filters and cursor pagination',async()=>{
 const report=planPartnerMediaRetirement([row('a',file('a')),row('b',file('b')),row('c',file('c'),{published:false})],[],at);
 const admin=createRussianPartnerMediaAdmin({inventory:{preview:async()=>report},requireAdmin:async token=>token==='ok'?{authorized:true,email:'fixture@example.test'}:null});
 await assert.rejects(admin.list('bad'),{code:'ADMIN_ACCESS_DENIED'});
 const first=await admin.list('ok',{state:'review_candidate',limit:1});
 assert.equal(first.total,3);assert.equal(first.items.length,1);assert.equal(first.nextCursor,file('a'));assert.equal(first.items[0].campaignCount,1);
 const second=await admin.list('ok',{state:'review_candidate',after:first.nextCursor,limit:1});
 assert.equal(second.items[0].path,file('b'));assert.equal(second.nextCursor,null);
 await assert.rejects(admin.list('ok',{after:'/other.webp'}),{code:'ADMIN_INVALID_INPUT'});
});
