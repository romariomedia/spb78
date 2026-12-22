import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultUiControls,parseUiCities,parseUiControls} from '../shared/app-ui-controls.js';
import {createRussianUiControlsAdmin,presentation,presentationEdit} from '../server/russian-presentation.js';
test('typed visibility defaults, per city, bounded payload and reserved slot',()=>{
 const cities=structuredClone(defaultUiControls.cities);cities.spb.events=false;
 assert.equal(parseUiCities(cities).khb.events,true);
 assert.ok(JSON.stringify(cities).length<480);
 assert.throws(()=>parseUiCities({...cities,other:cities.spb}));
 assert.throws(()=>parseUiCities({...cities,spb:{...cities.spb,events:'false'}}));
 assert.throws(()=>parseUiControls({revision:-1,cities}));
 assert.throws(()=>presentationEdit({slot:'guide.appControlsV1',revision:0,confirmed:true,title:'Fake',body:'{}'}));
});
test('public controls cannot expose other presentation content; malformed row falls back',async()=>{
 const cities=structuredClone(defaultUiControls.cities);cities.khb.rinks=false;
 const row={slot:'guide.appControlsV1',revision:2,title:'SB78_UI_CONTROLS_V1',body:JSON.stringify(cities),tag:null,photoId:null};
 assert.deepEqual(await presentation({query:async()=>({rows:[row]})}),{items:[],uiControls:{revision:2,cities}});
 assert.deepEqual((await presentation({query:async()=>({rows:[{...row,body:'bad'}]})})).uiControls,defaultUiControls);
});
test('authorization precedes database access',async()=>{
 const source=createRussianUiControlsAdmin({pool:{query:()=>assert.fail('read before authorization'),connect:()=>assert.fail('write before authorization')},requireAdmin:async()=>({authorized:false})});
 await assert.rejects(()=>source.get('bad'),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(()=>source.save('bad',{}),{code:'ADMIN_ACCESS_DENIED'});
});
