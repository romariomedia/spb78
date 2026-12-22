import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultSportsCatalog,parseSportsCatalog,activeSports,packSportsEntries} from '../shared/app-sports-catalog.js';
import {presentation,presentationEdit,createRussianSportsCatalogAdmin} from '../server/russian-presentation.js';
test('sports list can add, reorder and archive without changing stable labels',()=>{
 const entries=structuredClone(defaultSportsCatalog.entries);entries.find(e=>e.name==='Футбол').active=false;entries.unshift({name:'Бадминтон',active:true});
 const value=parseSportsCatalog({revision:1,entries});
 assert.equal(activeSports(value)[0],'Бадминтон');assert.ok(!activeSports(value).includes('Футбол'));
 assert.ok(value.entries.some(e=>e.name==='Футбол'));
 assert.throws(()=>parseSportsCatalog({revision:1,entries:[...entries,{name:'бадминтон',active:true}]}));
 assert.throws(()=>parseSportsCatalog({revision:1,entries:entries.filter(e=>e.name!=='Бег')}));
 assert.throws(()=>parseSportsCatalog({revision:1,entries:[...entries,{name:'<script>',active:true}]}));
 assert.throws(()=>parseSportsCatalog({revision:1,entries:entries.map(e=>e.name==='Бег'?{...e,active:false}:e)}));
});
test('public sports catalogue is an atomic, bounded projection of presentation',async()=>{
 const entries=[...defaultSportsCatalog.entries,{name:'Бадминтон',active:true}],parts=packSportsEntries(entries);
 assert.equal(parts.length,8);assert.ok(parts.every(s=>s.length<=480));
 const rows=parts.map((body,i)=>({slot:'guide.appSportsV1Part'+i,revision:1,title:'SB78_APP_SPORTS_V1',body,tag:null,photoId:null}));
 assert.deepEqual(await presentation({query:async()=>({rows})}),{items:[],sportsCatalog:{revision:1,entries}});
 assert.deepEqual((await presentation({query:async()=>({rows:rows.slice(0,7)})})).sportsCatalog,defaultSportsCatalog);
 assert.throws(()=>presentationEdit({slot:rows[0].slot,revision:0,confirmed:true,title:'Fake',body:'{}'}));
});
test('sports admin authenticates before reads or writes',async()=>{
 const s=createRussianSportsCatalogAdmin({pool:{query:()=>assert.fail('read before auth'),connect:()=>assert.fail('write before auth')},requireAdmin:async()=>null});
 await assert.rejects(s.get('bad'),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(s.save('bad',{}),{code:'ADMIN_ACCESS_DENIED'});
});
