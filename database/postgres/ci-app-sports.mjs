import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianSportsCatalogAdmin,presentation} from '../../server/russian-presentation.js';
import {createRussianTrainerService} from '../../server/russian-trainers.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),admin=createRussianSportsCatalogAdmin({pool,requireAdmin:async t=>t==='fixture'?{authorized:true,email:'app-sports@example.test'}:null}),trainer=createRussianTrainerService({pool}),a=randomUUID(),b=randomUUID();
const ok={confirmed:true,reason:'Synthetic sports catalog'};
try{
 const before=await admin.get('fixture'),entries=[...before.entries,{name:'Бадминтон',active:true}];
 for(const uid of [a,b])await pool.query("INSERT INTO sb78.users(id,display_name,status,raw_profile) VALUES($1,'Synthetic trainer','active','{}'::jsonb)",[uid]);
 await assert.rejects(trainer.save(a,{enabled:true,sports:['Бадминтон']}),{code:'SOCIAL_INVALID_INPUT'});
 await assert.rejects(admin.save('bad',{revision:before.revision,entries,...ok}),{code:'ADMIN_ACCESS_DENIED'});
 const after=await admin.save('fixture',{revision:before.revision,entries,...ok});
 assert.equal(after.revision,before.revision+1);assert.deepEqual((await presentation(pool)).sportsCatalog,after);
 assert.deepEqual((await trainer.save(a,{enabled:true,sports:['Бадминтон']})).trainer.sports,['Бадминтон']);
 await assert.rejects(admin.save('fixture',{revision:before.revision,entries,...ok}),{code:'ADMIN_PRESENTATION_CONFLICT'});
 await assert.rejects(admin.save('fixture',{revision:after.revision,entries:before.entries,...ok}),{code:'ADMIN_SPORTS_CATALOG_IMMUTABLE'});
 const retired=await admin.save('fixture',{revision:after.revision,entries:entries.map(e=>e.name==='Бадминтон'?{...e,active:false}:e),...ok});
 assert.deepEqual((await trainer.save(a,{enabled:true,sports:['Бадминтон']})).trainer.sports,['Бадминтон']);
 await assert.rejects(trainer.save(b,{enabled:true,sports:['Бадминтон']}),{code:'SOCIAL_INVALID_INPUT'});
 assert.equal(retired.entries.find(e=>e.name==='Бадминтон').active,false);
 console.log('APP_SPORTS_CI_OK');
}finally{for(const uid of [a,b])await pool.query('DELETE FROM sb78.users WHERE id=$1',[uid]);await pool.end();}
