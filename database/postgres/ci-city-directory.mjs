import {createRussianPlaceAdmin} from '../../server/russian-place-catalog.js';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {createRussianPushDevices} from '../../server/russian-push-devices.js';
import {createRussianPushOutbox} from '../../server/russian-push-outbox.js';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {seedRussianCityDirectory,createRussianCityDirectory,patchRussianLeisureContent} from '../../server/russian-city-directory.js';
import {LEISURE_CATALOG} from '../../shared/leisure-destinations.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),uid=randomUUID(),suffix=randomUUID(),now=Date.parse('2026-12-15T00:00:00Z'),id='fixture-'+suffix,expired='expired-'+suffix,fresh='fresh-'+suffix,hidden='hidden-'+suffix;
const other=randomUUID(),optout=randomUUID(),pushId='push-fixture-'+suffix,mutedId='muted-fixture-'+suffix;
const event=(id,date)=>({id,title:'Synthetic event',description:'Fixture only',category:'spectator',audienceMode:'spectator',sport:'Хоккей',locationName:'Fixture',address:'Fixture address',officialSourceUrl:'https://example.test/fixture',ticketUrl:'https://example.test/tickets',ticketVerified:true,dateKey:date,time:'19:00',startsAt:Date.parse(date+'T19:00:00+03:00'),status:'published'});
const entries=[{kind:'rink',city:'spb',card:{...LEISURE_CATALOG.find(x=>x.category==='rink'),id}},{kind:'event',city:'spb',card:event(expired,'2026-12-13')},{kind:'event',city:'spb',card:event(fresh,'2026-12-20')},{kind:'event',city:'spb',card:{...event(hidden,'2026-12-21'),status:'draft'}}];
try{
 await pool.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic directory','active')",[uid]);
 assert.deepEqual(await seedRussianCityDirectory(pool,entries,{now}),{created:0,preserved:0,wouldCreate:3,pastSkipped:1});
 assert.deepEqual(await seedRussianCityDirectory(pool,entries,{now,apply:true}),{created:3,preserved:0,wouldCreate:0,pastSkipped:1});
 assert.equal((await seedRussianCityDirectory(pool,entries,{now,apply:true})).preserved,3);
 const service=createRussianCityDirectory({pool,now:()=>now});
 const devices=createRussianPushDevices({pool,key:randomBytes(32).toString('hex')});
 for(const [u,sport,events] of [[uid,'Хоккей',true],[other,'Футбол',true],[optout,'Хоккей',false]]){
  if(u!==uid)await pool.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic push','active')",[u]);
  await pool.query('UPDATE sb78.users SET raw_profile=$2::jsonb WHERE id=$1',[u,JSON.stringify({cityId:'spb',sports:[sport],notificationSettings:{events}})]);
  await devices.register(u,{token:'synthetic-'+randomUUID(),platform:'android'});
 }
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM sb78.push_outbox WHERE event_catalog_id=$1',[fresh])).rows[0].n,0);
 const published=[{kind:'event',city:'spb',card:event(pushId,'2026-12-22')},{kind:'event',city:'spb',card:event(mutedId,'2026-12-23')}];
 await seedRussianCityDirectory(pool,published,{now,notifyNewEvents:true});
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM sb78.push_outbox WHERE event_catalog_id=$1',[pushId])).rows[0].n,0);
 await seedRussianCityDirectory(pool,published,{now,apply:true,notifyNewEvents:true});
 await seedRussianCityDirectory(pool,published,{now,apply:true,notifyNewEvents:true});
 const jobs=await pool.query('SELECT recipient_user_id,event_catalog_id FROM sb78.push_outbox WHERE event_catalog_id=ANY($1::varchar[]) ORDER BY event_catalog_id',[[pushId,mutedId]]);
 assert.equal(jobs.rows.length,2);assert.ok(jobs.rows.every(x=>x.recipient_user_id===uid));
 await pool.query('UPDATE sb78.city_public_catalog SET published=false,archived=true WHERE id=$1',[mutedId]);
 const sent=[],worker=createRussianPushOutbox({pool,now:()=>now,deliver:async e=>{sent.push(e);return {delivered:1};}});
 for(let i=0;i<200;i++){if(!await worker.runOnce())break;}
 assert.equal(sent.filter(e=>e.catalogId===pushId&&e.recipientUserId===uid&&e.kind==='event_new').length,1);
 assert.equal(sent.filter(e=>e.catalogId===mutedId).length,0);
 const events=await service.list(uid,{kind:'event',city:'spb'});assert.ok(events.items.some(x=>x.id===fresh));assert.ok(!events.items.some(x=>x.id===hidden||x.id===expired));
 assert.ok((await service.list(uid,{kind:'rink',city:'spb'})).items.some(x=>x.id===id));
 const input={kind:'rink',id,revision:1,description:'Synthetic detail',photos:['/catalog-photos/test/one.webp','/catalog-photos/test/two.webp']};
 assert.equal((await patchRussianLeisureContent(pool,input)).applied,false);
 assert.equal((await patchRussianLeisureContent(pool,input,{apply:true})).revision,2);
 const edited=(await service.list(uid,{kind:'rink'})).items.find(x=>x.id===id);assert.deepEqual(edited.photos,input.photos);assert.equal(edited.description,input.description);assert.equal(edited.photo,input.photos[0]);
 await assert.rejects(patchRussianLeisureContent(pool,input,{apply:true}),{code:'CITY_DIRECTORY_STALE'});
 await assert.rejects(patchRussianLeisureContent(pool,{...input,revision:2,photos:['https://example.test/x.jpg']},{apply:true}),{code:'CITY_DIRECTORY_INVALID'});
 const admin=createRussianPlaceAdmin({pool,requireAdmin:async t=>t==='fixture'?{authorized:true,email:'ci@example.test'}:null});
 const listed=(await admin.list('fixture',{subjectType:'rink',city:'spb',search:id})).items.find(x=>x.subject_id===id);
 assert.equal(listed.revision,2);
 const updated=await admin.mutate('fixture',{subjectType:'rink',subjectId:id,city:'spb',revision:2,operation:'save',card:{description:'Updated rink detail',photos:input.photos.slice().reverse(),isPublished:false,address:'must not change'}});
 assert.equal(updated.published,true);assert.equal(updated.card.address,edited.address);assert.equal(updated.card.photo,input.photos[1]);
 await pool.query("UPDATE sb78.city_public_catalog SET published=false,archived=true WHERE id=$1",[id]);
 await seedRussianCityDirectory(pool,entries,{now,apply:true});assert.ok(!(await service.list(uid,{kind:'rink',city:'spb'})).items.some(x=>x.id===id));
 assert.equal((await service.list(uid,{kind:'event',city:'khb'})).items.length,0);
 await assert.rejects(seedRussianCityDirectory(pool,[{kind:'event',city:'spb',card:{...event('bad','2026-12-20'),officialSourceUrl:'javascript:alert(1)'}}],{now}));
 await pool.query("UPDATE sb78.users SET status='suspended' WHERE id=$1",[uid]);await assert.rejects(service.list(uid,{kind:'rink'}),{code:'SOCIAL_ACCESS_DENIED'});
 console.log('City directory dry run, replay, archive protection, event cutoff and access passed');
}finally{
 // CI cleanup using supported runtime UPDATE; catalogue intentionally denies DELETE.
 await pool.query("UPDATE sb78.city_public_catalog SET published=false,archived=true WHERE id=ANY($1::varchar[])",[[id,expired,fresh,hidden,pushId,mutedId]]).catch(()=>{});
 for(const u of [uid,other,optout])await pool.query('DELETE FROM sb78.users WHERE id=$1',[u]).catch(()=>{});await pool.end();
}
