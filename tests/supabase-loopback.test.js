import test from 'node:test';
import assert from 'node:assert/strict';
import {privateOverride,verifyOnlyPortBindings} from '../ops/supabase-loopback.mjs';
const names={'api-gw':['supabase-envoy',[8000]],studio:['supabase-studio',[3000]],supavisor:['supabase-pooler',[5432,6543]]};
const config=()=>({name:'supabase',services:Object.fromEntries(Object.entries(names).map(([n,[container,ports]])=>[n,{container_name:container,ports:ports.map(p=>({target:p,published:String(p),protocol:'tcp'})),environment:{SECRET:'test-fixture'}}]))});
const localize=input=>{const result=structuredClone(input);for(const s of Object.values(result.services))for(const p of s.ports)p.host_ip='127.0.0.1';return result;};
test('override changes existing ports and adds missing services while retaining unrelated configuration',()=>{
 const before=['services:','  studio:','    environment:','      FOO: EXAMPLE','    ports:','      - "3000:3000"','    restart: unless-stopped','  auth:','    image: test','volumes:','  kept: {}',''].join('\n');
 const after=privateOverride(before);
 assert.match(after,/studio:\n    environment:\n      FOO: EXAMPLE\n    ports: !override\n      - "127.0.0.1:3000:3000"\n    restart: unless-stopped/);
 assert.match(after,/api-gw:\n    ports: !override\n      - "127.0.0.1:8000:8000"/);
 assert.match(after,/supavisor:\n    ports: !override\n      - "127.0.0.1:5432:5432"\n      - "127.0.0.1:6543:6543"/);
 assert.match(after,/auth:\n    image: test/);
 assert.match(after,/volumes:\n  kept: {}/);
});
test('config diff allows only the four exact bind changes, refuses unrelated service or secret changes',()=>{
 const before=config(),after=localize(before);
 assert.equal(verifyOnlyPortBindings(before,after).length,3);
 const unrelated=structuredClone(after);unrelated.services.studio.environment.SECRET='changed';
 assert.throws(()=>verifyOnlyPortBindings(before,unrelated),/not limited/);
 const publicPort=structuredClone(after);publicPort.services.studio.ports[0].host_ip='0.0.0.0';
 assert.throws(()=>verifyOnlyPortBindings(before,publicPort),/not limited/);
 const other=config();other.services.other={ports:[{published:'5000',target:5000}]};
 assert.throws(()=>verifyOnlyPortBindings(other,localize(other)),/extra published/);
});
