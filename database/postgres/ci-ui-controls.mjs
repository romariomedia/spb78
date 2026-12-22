import assert from 'node:assert/strict';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianUiControlsAdmin,presentation} from '../../server/russian-presentation.js';
import {defaultUiControls} from '../../shared/app-ui-controls.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool();
const admin=createRussianUiControlsAdmin({pool,requireAdmin:async t=>t==='fixture'?{authorized:true,email:'controls@example.test'}:null});
const ok={confirmed:true,reason:'Synthetic layout configuration'};
try{
 const before=await admin.get('fixture');
 const cities=structuredClone(before.cities);cities.spb.events=false;
 await assert.rejects(admin.save('bad',{revision:before.revision,cities,...ok}),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(admin.save('fixture',{revision:before.revision,cities,...ok,confirmed:false}),{code:'ADMIN_INVALID_INPUT'});
 const a=await admin.save('fixture',{revision:before.revision,cities,...ok});
 assert.equal(a.revision,before.revision+1);
 assert.equal(a.cities.spb.events,false);assert.equal(a.cities.khb.events,before.cities.khb.events);
 assert.deepEqual((await presentation(pool)).uiControls,a);
 assert.ok(!(await presentation(pool)).items.some(r=>r.slot==='guide.appControlsV1'));
 await assert.rejects(admin.save('fixture',{revision:before.revision,cities,...ok}),{code:'ADMIN_PRESENTATION_CONFLICT'});
 const {rows:[audit]}=await pool.query("SELECT before_snapshot,after_snapshot FROM sb78.admin_audit WHERE action='app_ui_controls.publish' AND admin_email='controls@example.test' ORDER BY created_at DESC LIMIT 1");
 assert.equal(audit.before_snapshot.revision,before.revision);assert.equal(audit.after_snapshot.reason,ok.reason);
 const b=await admin.save('fixture',{revision:a.revision,cities:defaultUiControls.cities,...ok});
 assert.deepEqual(b.cities,defaultUiControls.cities);
 console.log('APP_UI_CONTROLS_CI_OK');
}finally{await pool.end();}
