import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianCatalogPhotos} from '../../server/russian-catalog-photos.js';
import {createRussianCityDirectory} from '../../server/russian-city-directory.js';
import {createRussianCityMeetings} from '../../server/russian-city-meetings.js';
import {normalizeCityDirectoryCard} from '../../shared/city-directory-policy.js';
import {createRussianCityEventRetention} from '../../server/russian-city-event-retention.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),suffix=randomUUID(),uid=randomUUID(),other=randomUUID(),ids=[];
const auth=async token=>token==='fixture'?{authorized:true,email:'ci@example.test'}:null;
const photos=createRussianCatalogPhotos({pool,requireAdmin:auth}),retention=createRussianCityEventRetention({pool});
const age=async asset=>pool.query("UPDATE sb78.event_poster_candidates SET last_touched_at=now()-interval '8 days' WHERE asset_id=$1",[asset.id]);
const present=async asset=>!!(await pool.query('SELECT 1 FROM sb78.catalog_photo_assets WHERE id=$1',[asset.id])).rowCount;
const upload=async(i,eventPoster=true)=>photos.upload('fixture',await sharp({create:{width:91+i,height:63,channels:3,background:{r:11+i*23,g:72,b:163}}}).png().toBuffer(),'image/png',{eventPoster});
let placeId='retention-place-'+suffix;
try{
 const {rows:[clock]}=await pool.query('SELECT now() AS at');
 const now=Date.parse(clock.at),old=Math.floor((now-10*86400000)/60000)*60000,future=Math.floor((now+3*86400000)/60000)*60000;
 const event=async(key,at,photo,{published=true,archived=false,hold=false,cancelled=false}={})=>{
  const id='retention-'+key+'-'+suffix;ids.push(id);
  const local=new Date(at+3*3600000).toISOString();
  const card=normalizeCityDirectoryCard('event',{id,title:'Synthetic '+key,sport:'Хоккей',league:'Fixture',dateKey:local.slice(0,10),time:local.slice(11,16),startsAt:at,locationName:'Fixture',address:'Fixture address',description:'Fixture only',officialSourceUrl:'https://example.test/fixture',checkedAt:local.slice(0,10),coverUrl:photo,category:'spectator',audienceMode:'spectator',status:'published',ticketUrl:'https://example.test/tickets',ticketVerified:true});
  if(hold)card.retentionHold=true;if(cancelled)card.eventStatus='cancelled';
  await pool.query("INSERT INTO sb78.city_public_catalog(kind,id,city,card,starts_at,published,archived,updated_at) VALUES('event',$1,'spb',$2::jsonb,$3,$4,$5,$6)",[id,JSON.stringify(card),new Date(at),published,archived,new Date(cancelled?now-8*86400000:now)]);
  return id;
 };
 for(const u of [uid,other])await pool.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic retention','active')",[u]);
 const [expired,shared,draft,held,orphan,generic,reuploaded,cancelled,place]=await (async()=>{const out=[];for(let i=0;i<9;i++)out.push(await upload(i,i!==5));return out;})();
 for(const a of [expired,shared,draft,held,orphan,reuploaded,cancelled,place])await age(a);
 const refreshed=await upload(6);assert.equal(refreshed.id,reuploaded.id);
 const oldId=await event('old',old,expired.path),sharedOld=await event('shared-old',old,shared.path),futureId=await event('future',future,shared.path);
 const draftId=await event('draft',future,draft.path,{published:false});
 const holdId=await event('hold',old,held.path,{hold:true});
 const cancelledId=await event('cancelled',future,cancelled.path,{published:false,archived:true,cancelled:true});
 const staticId=await event('static',old,'/catalog-photos/events/fixture.webp');
 const placeEvent=await event('place',old,place.path);
 await pool.query("INSERT INTO sb78.place_catalog(subject_type,subject_id,city,card) VALUES('venue',$1,'spb',$2::jsonb)",[placeId,JSON.stringify({name:'Synthetic place',photos:[place.path]})]);
 const past=createRussianCityMeetings({pool,now:()=>old-3600000});
 const {meeting:fan}=await past.attend(uid,{catalogId:oldId,joined:true});
 await past.send(uid,{meetingId:fan.id,requestId:randomUUID(),text:'Archive retained'});
 const preview=await retention.preview();assert.equal(preview.dryRun,true);assert.ok(preview.eventsDueInBatch>=5);assert.equal(await present(expired),true);
 await assert.rejects(retention.runBatch(51));
 const lock=await pool.connect();try{await lock.query('BEGIN');await lock.query('SELECT id FROM sb78.city_public_catalog WHERE kind=\'event\' AND id=$1 FOR UPDATE',[oldId]);assert.equal((await retention.runBatch()).busy,true);}finally{await lock.query('ROLLBACK');lock.release();}
 const total={archivedEvents:0,postersDeleted:0,bytesDeleted:0,staticPostersDetached:0};
 for(let i=0;i<20;i++){const x=await retention.runBatch();assert.equal(x.busy,false);for(const k of Object.keys(total))total[k]+=x[k];if(!x.archivedEvents&&!x.postersDeleted)break;}
 assert.ok(total.archivedEvents>=5);assert.ok(total.postersDeleted>=3);assert.ok(total.bytesDeleted>=expired.bytes+orphan.bytes+cancelled.bytes);assert.ok(total.staticPostersDetached>=1);
 for(const a of [expired,orphan,cancelled])assert.equal(await present(a),false);
 for(const a of [shared,draft,held,generic,reuploaded,place])assert.equal(await present(a),true);
 const row=async id=>(await pool.query("SELECT published,archived,card,event_media_retired_at FROM sb78.city_public_catalog WHERE kind='event' AND id=$1",[id])).rows[0];
 for(const id of [oldId,sharedOld,staticId,placeEvent,cancelledId]){const x=await row(id);assert.equal(x.published,false);assert.equal(x.archived,true);assert.equal(x.card.photo,'');assert.equal(x.card.ticketUrl,'');assert.ok(x.event_media_retired_at);}
 assert.equal((await row(oldId)).card.eventStatus,'completed');assert.equal((await row(cancelledId)).card.eventStatus,'cancelled');
 assert.equal((await row(futureId)).card.photo,shared.path);assert.equal((await row(draftId)).card.photo,draft.path);assert.equal((await row(holdId)).card.photo,held.path);
 assert.equal((await pool.query('SELECT path FROM sb78.event_static_poster_review WHERE event_id=$1',[staticId])).rows[0].path,'/catalog-photos/events/fixture.webp');
 const service=createRussianCityDirectory({pool,now:()=>now}),meetings=createRussianCityMeetings({pool,now:()=>now});
 assert.equal((await service.list(uid,{kind:'event',city:'spb',eventId:oldId})).items[0].eventStatus,'completed');
 assert.equal((await service.list(other,{kind:'event',city:'spb',eventId:oldId})).items.length,0);
 assert.ok((await meetings.archive(uid)).meetings.some(x=>x.id===fan.id));
 assert.equal((await meetings.history(uid,{meetingId:fan.id})).messages[0].text,'Archive retained');
 assert.equal((await meetings.history(uid,{meetingId:fan.id})).archived,true);
 await assert.rejects(meetings.send(uid,{meetingId:fan.id,requestId:randomUUID(),text:'Cannot send'}),{code:'CITY_MEETING_CLOSED'});
 assert.equal((await retention.runBatch()).archivedEvents,0);assert.equal((await retention.runBatch()).postersDeleted,0);
 const {rows:[priv]}=await pool.query("SELECT has_table_privilege('sb78_runtime','sb78.catalog_photo_assets','DELETE') AS broad_delete,has_function_privilege('anon','sb78.retire_city_event_media(integer)','EXECUTE') AS anonymous_delete");
 assert.deepEqual(priv,{broad_delete:false,anonymous_delete:false});
 console.log('Event retention: bounded cleanup, shared/draft/hold protection, archive history and access verified');
}finally{
 await pool.query("UPDATE sb78.city_public_catalog SET published=false,archived=true WHERE id=ANY($1::varchar[])",[ids]).catch(()=>{});
 await pool.query("UPDATE sb78.place_catalog SET published=false,archived=true WHERE subject_type='venue' AND subject_id=$1",[placeId]).catch(()=>{});
 for(const u of [uid,other])await pool.query('DELETE FROM sb78.users WHERE id=$1',[u]).catch(()=>{});
 await pool.end();
}
