import test from 'node:test';
import assert from 'node:assert/strict';
import {createRussianPartnerDraftInventory} from '../server/russian-partner-draft-inventory.js';
test('partner draft inventory is authorized, read only and separates references and grace',async()=>{
 const calls=[],pool={query:async(sql,args)=>{calls.push({sql,args});return {rows:[{kind:'image',state:'referenced',count:2,bytes:'1024'},{kind:'video',state:'review_candidate',count:1,bytes:'8192'}]};}};
 const report=createRussianPartnerDraftInventory({pool,requireAdmin:async t=>t==='ok'?{authorized:true,email:'fixture@example.test'}:null,now:()=>Date.parse('2027-02-01T00:00:00Z')});
 await assert.rejects(report.summary('bad'),{code:'ADMIN_ACCESS_DENIED'});assert.equal(calls.length,0);
 const r=await report.summary('ok');assert.equal(r.automaticDeletion,false);assert.equal(r.kinds.image.count,2);assert.equal(r.kinds.video.states.review_candidate.bytes,8192);assert.equal(r.kinds.video.states.grace.count,0);assert.equal(calls[0].args[0].toISOString(),'2027-01-02T00:00:00.000Z');assert.match(calls[0].sql,/sb78\.stories/);assert.match(calls[0].sql,/GREATEST\(a.created_at,COALESCE\(det.detached_at,c.updated_at\)\)/);assert.doesNotMatch(calls[0].sql,/\b(?:DELETE|UPDATE|INSERT)\b/i);
});

test('partner draft list is bounded, filtered and does not expose storage paths',async()=>{
 const id='12345678-1234-1234-1234-123456789012',other='12345678-1234-1234-1234-123456789013',calls=[];
 const row={kind:'video',id,state:'review_candidate',bytes:'8192',created_at:'2026-12-01T00:00:00Z',detached_at:null,provider_key:'private/fixture'};
 const report=createRussianPartnerDraftInventory({pool:{query:async(sql,args)=>{calls.push({sql,args});return {rows:[row,{...row,id:other}]};}},requireAdmin:async token=>token==='ok'?{authorized:true,email:'fixture@example.test'}:null,now:()=>Date.parse('2027-02-01T00:00:00Z')});
 await assert.rejects(report.list('bad'),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(report.list('ok',{limit:51}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(report.list('ok',{after:'invalid'}),{code:'ADMIN_INVALID_INPUT'});
 assert.equal(calls.length,0);
 const result=await report.list('ok',{limit:1});
 assert.equal(result.items.length,1);assert.equal(result.nextCursor,id);assert.equal(result.items[0].bytes,8192);assert.equal('provider_key' in result.items[0],false);assert.equal(result.automaticDeletion,false);
 assert.deepEqual(calls[0].args.slice(1),['video','review_candidate',null,2]);
});
