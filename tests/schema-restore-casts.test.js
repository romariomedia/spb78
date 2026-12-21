import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalCatalogItem} from '../ops/russian-schema-preflight.mjs';
test('PG17 restored literal casts compare equally without masking a changed check, index or permission',()=>{
 const original="(ARRAY['spb'::character varying, 'khb'::character varying])::text[]";
 const restored="ARRAY[('spb'::character varying)::text, ('khb'::character varying)::text]";
 const check=s=>canonicalCatalogItem({section:'constraints',item:['registration_intents','city_check','c','CHECK (city = ANY ('+s+'))',true,false,false]});
 assert.deepEqual(check(original),check(restored));
 assert.notDeepEqual(check(original),check(restored.replace('khb','msk')));
 assert.notDeepEqual(check(original),check(restored.replace('::text','::integer')));
 const acl=['test',true,original];
 assert.deepEqual(canonicalCatalogItem({section:'relationPrivileges',item:acl}),acl);
 const index=s=>canonicalCatalogItem({section:'indexes',item:['test','ix','WHERE x = ANY ('+s+')',true]});
 assert.deepEqual(index(original),index(restored));
 assert.notDeepEqual(index(original),index(restored.replace('spb','khb')));
});