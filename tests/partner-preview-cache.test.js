import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const out=await build({entryPoints:['src/services/partnerPreviewCache.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {createPartnerPreviewCache}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
const blob=n=>new Blob([new Uint8Array(n)]);
test('preview cache is bounded by bytes and entries, LRU eviction and TTL',()=>{
 let at=0;const cache=createPartnerPreviewCache({maxEntries:2,maxBytes:10,ttl:100,now:()=>at});
 cache.put('a',blob(4));cache.put('b',blob(4));assert.ok(cache.get('a'));
 cache.put('c',blob(4));assert.equal(cache.get('b'),null);assert.deepEqual(cache.size(),{entries:2,bytes:8});
 cache.put('d',blob(11));assert.equal(cache.get('d'),null);
 at=100;assert.equal(cache.get('a'),null);assert.deepEqual(cache.size(),{entries:0,bytes:0});
});
test('preview cache instances are isolated and can be cleared',()=>{
 const a=createPartnerPreviewCache(),b=createPartnerPreviewCache();
 a.put('asset',blob(12));assert.equal(b.get('asset'),null);a.clear();assert.equal(a.get('asset'),null);
});
