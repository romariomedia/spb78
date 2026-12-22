import assert from 'node:assert/strict';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianAppHomeAdmin,presentation} from '../../server/russian-presentation.js';
import {defaultAppHome} from '../../shared/app-home.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),admin=createRussianAppHomeAdmin({pool,requireAdmin:async t=>t==='fixture'?{authorized:true,email:'app-home@example.test'}:null});
const ok={confirmed:true,reason:'Synthetic layout and announcement'};
try{
 const before=await admin.get('fixture'),value=structuredClone(before);
 value.layout.spb.reverse();
 value.notices.spb={title:'Synthetic notice',body:'Test only',kind:'info',startsAt:Date.now(),endsAt:Date.now()+86400000};
 await assert.rejects(admin.save('bad',{...value,...ok}),{code:'ADMIN_ACCESS_DENIED'});
 const after=await admin.save('fixture',{...value,...ok});
 assert.equal(after.revision,before.revision+1);
 assert.deepEqual(after.layout.khb,before.layout.khb);
 assert.deepEqual((await presentation(pool)).appHome,after);
 assert.ok(!(await presentation(pool)).items.some(r=>r.slot.startsWith('guide.app')));
 await assert.rejects(admin.save('fixture',{...value,...ok}),{code:'ADMIN_PRESENTATION_CONFLICT'});
 const {rows:[audit]}=await pool.query("SELECT before_snapshot,after_snapshot FROM sb78.admin_audit WHERE action='app_home.publish' AND admin_email='app-home@example.test' ORDER BY created_at DESC LIMIT 1");
 assert.equal(audit.before_snapshot.revision,before.revision);assert.equal(audit.after_snapshot.reason,ok.reason);
 const b=await admin.save('fixture',{...defaultAppHome,revision:after.revision,...ok});
 assert.equal(b.notices.spb,null);assert.deepEqual(b.layout,defaultAppHome.layout);
 console.log('APP_HOME_CI_OK');
}finally{await pool.end();}
