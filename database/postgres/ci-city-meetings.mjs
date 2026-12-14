import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianCityMeetings} from '../../server/russian-city-meetings.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),ids=Array.from({length:3},()=>randomUUID()),[owner,a,b]=ids,catalogId='fixture-'+randomUUID(),eventId='event-'+randomUUID();
let at=Date.parse('2026-12-15T00:00:00Z');const svc=createRussianCityMeetings({pool,now:()=>at});
try{
 for(const id of ids)await pool.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic meeting','active')",[id]);
 await pool.query("INSERT INTO sb78.city_public_catalog(kind,id,city,card,published) VALUES('rink',$1,'spb','{}',true)",[catalogId]);
 await pool.query("INSERT INTO sb78.city_public_catalog(kind,id,city,card,published,starts_at) VALUES('event',$1,'spb',$2,true,$3)",[eventId,JSON.stringify({title:'Synthetic event'}),new Date(at+86400000)]);
 const body={kind:'rink',catalogId,requestId:randomUUID(),title:'Synthetic skating',date:'2026-12-16',time:'18:00',capacity:2,meetingPoint:'Fixture place',transport:'Metro',costs:'Separate payment'};
 const {meeting:m}=await svc.create(owner,body);assert.equal((await svc.create(owner,body)).meeting.id,m.id);await assert.rejects(svc.create(owner,{...body,title:'Changed'}),{code:'CITY_MEETING_CONFLICT'});
 const results=await Promise.allSettled([svc.membership(a,{meetingId:m.id,joined:true}),svc.membership(b,{meetingId:m.id,joined:true})]);assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(results.find(x=>x.status==='rejected').reason.code,'CITY_MEETING_FULL');
 const member=results[0].status==='fulfilled'?a:b,other=member===a?b:a;
 await assert.rejects(svc.history(other,{meetingId:m.id}),{code:'CITY_MEETING_DENIED'});
 assert.ok((await svc.inbox(owner)).meetings.some(x=>x.id===m.id));
 assert.ok((await svc.inbox(member)).meetings.some(x=>x.id===m.id));
 assert.ok(!(await svc.inbox(other)).meetings.some(x=>x.id===m.id));
 const msg={meetingId:m.id,requestId:randomUUID(),text:'Fixture message'};assert.equal((await svc.send(member,msg)).message.id,(await svc.send(member,msg)).message.id);
 await svc.membership(member,{meetingId:m.id,joined:false});await assert.rejects(svc.history(member,{meetingId:m.id}),{code:'CITY_MEETING_DENIED'});assert.ok(!(await svc.inbox(member)).meetings.some(x=>x.id===m.id));
 await svc.membership(member,{meetingId:m.id,joined:true});await svc.cancel(owner,{meetingId:m.id});assert.equal((await svc.history(member,{meetingId:m.id})).archived,true);await assert.rejects(svc.send(member,{...msg,requestId:randomUUID()}),{code:'CITY_MEETING_CLOSED'});
 const {meeting:f}=await svc.attend(a,{catalogId:eventId,joined:true});assert.equal(f.count,1);await assert.rejects(svc.history(b,{meetingId:f.id}),{code:'CITY_MEETING_DENIED'});await svc.attend(b,{catalogId:eventId,joined:true});assert.equal((await svc.history(b,{meetingId:f.id})).archived,false);at+=31*3600000;assert.equal((await svc.history(b,{meetingId:f.id})).archived,true);await assert.rejects(svc.attend(owner,{catalogId:eventId,joined:true}),{code:'CITY_MEETING_CLOSED'});
 assert.ok(!(await svc.inbox(owner)).meetings.some(x=>x.id===m.id));assert.ok(!(await svc.inbox(b)).meetings.some(x=>x.id===f.id));
 const ownArchive=await svc.archive(owner);assert.deepEqual(ownArchive.meetings.map(x=>x.id),[m.id]);assert.equal(ownArchive.hasMore,false);
 const fanArchive=await svc.archive(b);assert.ok(fanArchive.meetings.some(x=>x.id===f.id));assert.ok(fanArchive.meetings.every(x=>x.archived&&x.joined));
 assert.ok(!(await svc.archive(other)).meetings.some(x=>x.id===m.id));
 assert.ok(!(await svc.archive(owner)).meetings.some(x=>x.id===f.id));
 console.log('City meeting replay, capacity race, membership and fan archive verified');
}finally{
 await pool.query("UPDATE sb78.city_public_catalog SET published=false,archived=true WHERE id=ANY($1::varchar[])",[[catalogId,eventId]]).catch(()=>{});
 await pool.query('DELETE FROM sb78.users WHERE id=ANY($1::varchar[])',[ids]).catch(()=>{});await pool.end();
}
