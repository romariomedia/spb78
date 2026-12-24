import {createRussianFriendService} from '../../server/russian-friends.js';
import {createRussianPushOutbox} from '../../server/russian-push-outbox.js';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianMatchService} from '../../server/russian-matches.js';
import {createRussianDirectChatService} from '../../server/russian-direct-chats.js';
import {createRussianSocialService} from '../../server/russian-social.js';
import {createRussianComplaintsAdmin} from '../../server/russian-complaints.js';
import {assertMeetingAllowed,meetingPenalty,meetingReliability} from '../../server/russian-meeting-reliability.js';
import {seedRussianPlaces} from '../../server/russian-place-catalog.js';
import {seedRussianCityDirectory} from '../../server/russian-city-directory.js';
import {LEISURE_CATALOG} from '../../shared/leisure-destinations.js';
import {PUBLIC_DISSEMINATION_VERSION} from '../../server/public-consent.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool();
const [a,b,c]=Array.from({length:3},()=>randomUUID());
let clock=Date.parse('2027-02-01T12:00:00Z');
const matches=createRussianMatchService({pool,now:()=>clock,freeMatchLimit:1});
const social=createRussianSocialService({pool,now:()=>clock});
const chats=createRussianDirectChatService({pool});
const like=(uid,targetUserId)=>matches.mutate(uid,{targetUserId});
try{
 for(const [id,gender] of [[a,'male'],[b,'female'],[c,'female']]){
  await pool.query("INSERT INTO sb78.users(id,display_name,gender,avatar_url,raw_profile,status) VALUES($1,'Synthetic athlete',$2,'https://example.invalid/photo.jpg',$3::jsonb,'active')",[id,gender,JSON.stringify({activeLooking:true,genderSet:true,cityId:'spb'})]);
 }
 await assert.rejects(like(a,b),{code:'SOCIAL_MATCH_PROFILE_REQUIRED'});
 for(const id of [a,b,c])await social.consent(id,{operation:'grant',confirmed:true,version:PUBLIC_DISSEMINATION_VERSION,groups:['identity','profile']});
 assert.equal((await like(a,b)).isMatch,false);
 assert.deepEqual(await matches.list(a),{likedUserIds:[b],matchIds:[]});
 await assert.rejects(chats.history(a,{targetUserId:b}),{code:'SOCIAL_ACCESS_DENIED'});
 const inbox=createRussianFriendService({pool,now:()=>clock});
 assert.deepEqual((await inbox.notifications(b)).notifications,[]);
 const results=await Promise.all([like(b,a),like(b,a)]);
 assert.equal(results.filter(r=>r.isNewMatch).length,1);
 assert.ok(results.every(r=>r.isMatch));
 assert.deepEqual(await matches.list(a),{likedUserIds:[b],matchIds:[b]});
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile || $2::jsonb WHERE id=$1",[b,JSON.stringify({blockedUserIds:[a]})]);
 assert.deepEqual(await matches.list(a),{likedUserIds:[],matchIds:[]});
 const unrelated=await like(a,c);assert.deepEqual(unrelated.likedUserIds,[c]);assert.deepEqual(unrelated.matchIds,[]);
 await matches.mutate(a,{targetUserId:c,operation:'remove'});
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile - 'blockedUserIds' WHERE id=$1",[b]);
 for(const [recipient,actor] of [[a,b],[b,a]]){
  const events=(await inbox.notifications(recipient)).notifications;
  assert.equal(events.length,1);
  assert.equal(events[0].kind,'match');
  assert.equal(events[0].actorId,actor);
  assert.equal(events[0].readAt,null);
  await assert.rejects(inbox.readNotification(c,{notificationId:events[0].id}),{code:'SOCIAL_NOTIFICATION_NOT_FOUND'});
  const receipt=await inbox.readNotification(recipient,{notificationId:events[0].id});
  assert.ok(receipt.readAt);
  assert.deepEqual(await inbox.readNotification(recipient,{notificationId:events[0].id}),receipt);
 }
 assert.deepEqual((await inbox.notifications(c)).notifications,[]);
 const delivered=[];
 const worker=createRussianPushOutbox({pool,now:()=>clock,deliver:async event=>{delivered.push(event);return {delivered:1};}});
 const jobs=await pool.query("SELECT status FROM sb78.push_outbox WHERE recipient_user_id=ANY($1::varchar[]) AND kind='match'",[[a,b]]);
 assert.equal(jobs.rowCount,2);
 for(let i=0;i<100&&await worker.runOnce();i++){}
 assert.equal(delivered.filter(e=>e.kind==='match').length,0);
 const fresh=(await matches.invitations(a)).invitations[0];
 assert.equal(fresh.status,'choice');assert.equal(fresh.targetUserId,b);
 await assert.rejects(chats.history(a,{targetUserId:b}),{code:'SOCIAL_INVITATION_REQUIRED'});
 await assert.rejects(chats.send(a,{targetUserId:b,requestId:randomUUID(),text:'Must not send'}),{code:'SOCIAL_INVITATION_REQUIRED'});
 await assert.rejects(matches.invitation(c,{targetUserId:a,version:fresh.version,operation:'accept'}),{code:'SOCIAL_INVITATION_CHANGED'});
 await assert.rejects(matches.invitation(a,{targetUserId:b,version:fresh.version,operation:'cafe'}),{code:'SOCIAL_INVALID_INPUT'});
 const proposed=(await matches.invitation(a,{targetUserId:b,version:fresh.version,operation:'training'})).invitation;
 assert.equal(proposed.status,'pending');assert.equal(proposed.inviterId,a);
 await assert.rejects(matches.invitation(a,{targetUserId:b,version:fresh.version,operation:'accept'}),{code:'SOCIAL_INVITATION_CHANGED'});
 await assert.rejects(chats.history(b,{targetUserId:a}),{code:'SOCIAL_INVITATION_REQUIRED'});
 assert.equal((await matches.invitation(b,{targetUserId:a,version:fresh.version,operation:'accept'})).invitation.status,'accepted');
 assert.equal((await matches.invitations(a)).invitations[0].status,'accepted');
 const venueId='invite-venue-'+randomUUID(),venueCard={name:'Synthetic invitation venue',address:'Synthetic address',sports:['Футбол'],priceText:'1000',photos:['https://example.test/venue.jpg'],isPublished:true};
 await seedRussianPlaces(pool,[{type:'venue',id:venueId,city:'spb',card:venueCard}],{apply:true});
 const choice={operation:'place',kind:'venue',placeId:venueId,city:'spb',version:fresh.version};
 await assert.rejects(matches.invitation(a,{...choice,targetUserId:b,kind:'rink'}),{code:'SOCIAL_INVITATION_CHANGED'});
 await assert.rejects(matches.invitation(a,{...choice,targetUserId:b,kind:'restaurant'}),{code:'SOCIAL_INVITATION_CHANGED'});
 await assert.rejects(matches.invitation(a,{...choice,targetUserId:b,placeId:'cafe-not-in-catalog'}),{code:'SOCIAL_INVITATION_PLACE_UNAVAILABLE'});
 await assert.rejects(matches.invitation(a,{...choice,targetUserId:b,city:'khb'}),{code:'SOCIAL_INVALID_INPUT'});
 await assert.rejects(matches.invitation(a,{...choice,targetUserId:b,placeId:'missing'}),{code:'SOCIAL_INVITATION_PLACE_UNAVAILABLE'});
 const shared=(await matches.invitation(a,{...choice,targetUserId:b})).invitation.place;
 assert.equal(shared.id,venueId);assert.equal(shared.suggestedBy,a);assert.equal(shared.title,venueCard.name);
 assert.deepEqual((await matches.invitations(b)).invitations[0].place,shared);
 await chats.send(a,{targetUserId:b,requestId:randomUUID(),text:'Synthetic match message'});
 assert.equal((await chats.list(b)).chats.length,1);
 await matches.mutate(a,{targetUserId:b,operation:'remove'});
 assert.deepEqual(await matches.list(a),{likedUserIds:[],matchIds:[]});
 await assert.rejects(chats.history(a,{targetUserId:b}),{code:'SOCIAL_ACCESS_DENIED'});
 assert.equal((await chats.list(b)).chats.length,0);
 await like(a,c);
 await assert.rejects(like(c,a),{code:'SOCIAL_MATCH_LIMIT'});
 assert.deepEqual((await inbox.notifications(c)).notifications,[]);
 clock+=8*86400000;
 assert.equal((await like(c,a)).isNewMatch,true);
 const second=(await matches.invitations(c)).invitations[0];
 await matches.invitation(c,{targetUserId:a,version:second.version,operation:'leisure'});
 await matches.invitation(a,{targetUserId:c,version:second.version,operation:'decline'});
 assert.equal((await matches.invitations(c)).invitations[0].status,'declined');
 await assert.rejects(chats.history(c,{targetUserId:a}),{code:'SOCIAL_INVITATION_REQUIRED'});
 for(let i=0;i<100&&await worker.runOnce();i++){}
 const matchEvents=delivered.filter(e=>e.kind==='match');
 assert.equal(matchEvents.length,2);
 assert.deepEqual(matchEvents.map(e=>e.recipientUserId).sort(),[a,c].sort());
 assert.ok(matchEvents.every(e=>e.notificationId&&!e.messageId));
 // A fresh version must not accept stale responses from the previous declined match.
 await matches.mutate(a,{targetUserId:c,operation:'remove'});clock+=8*86400000;
 await like(a,c);await like(c,a);
 const leisure=(await matches.invitations(a)).invitations[0];
 assert.notEqual(leisure.version,second.version);
 await assert.rejects(matches.invitation(a,{targetUserId:c,version:second.version,operation:'accept'}),{code:'SOCIAL_INVITATION_CHANGED'});
 await matches.invitation(a,{targetUserId:c,version:leisure.version,operation:'leisure'});
 await matches.invitation(c,{targetUserId:a,version:leisure.version,operation:'accept'});
 const suffix=randomUUID(),date=new Date(clock+86400000).toISOString().slice(0,10),eventId='invite-event-'+suffix,rinkId='invite-rink-'+suffix,destinationId='invite-destination-'+suffix,draftId='invite-draft-'+suffix;
 const event={id:eventId,title:'Synthetic invitation event',description:'Fixture only',category:'spectator',audienceMode:'spectator',sport:'Хоккей',locationName:'Fixture',address:'Fixture address',officialSourceUrl:'https://example.test/fixture',ticketUrl:'https://example.test/tickets',ticketVerified:true,dateKey:date,time:'19:00',startsAt:Date.parse(date+'T19:00:00+03:00'),status:'published'};
 await seedRussianCityDirectory(pool,[{kind:'destination',city:'spb',card:{...LEISURE_CATALOG.find(x=>x.category==='destination'),id:destinationId}},{kind:'rink',city:'spb',card:{...LEISURE_CATALOG.find(x=>x.category==='rink'),id:rinkId}},{kind:'event',city:'spb',card:event},{kind:'event',city:'spb',card:{...event,id:draftId,status:'draft'}}],{apply:true,now:clock});
 for(const [kind,id] of [['destination',destinationId],['rink',rinkId],['event',eventId]]){
  const next=(await matches.invitation(c,{targetUserId:a,version:leisure.version,operation:'place',kind,city:'spb',placeId:id})).invitation.place;
  assert.equal(next.id,id);assert.equal(next.suggestedBy,c);
  assert.deepEqual((await matches.invitations(a)).invitations[0].place,next);
 }
 await assert.rejects(matches.invitation(c,{targetUserId:a,version:leisure.version,operation:'place',kind:'event',city:'spb',placeId:draftId}),{code:'SOCIAL_INVITATION_PLACE_UNAVAILABLE'});
 await assert.rejects(matches.invitation(c,{targetUserId:a,version:leisure.version,operation:'place',kind:'cafe',city:'spb',placeId:destinationId}),{code:'SOCIAL_INVITATION_CHANGED'});
 // Confirmed meeting lifecycle, review and sanctions. Real PostgreSQL, synthetic clock.
 const admin=createRussianComplaintsAdmin({pool,now:()=>clock,requireAdmin:async token=>token==='fixture'?{authorized:true,email:'moderator@example.test'}:null});
 await matches.invitation(a,{targetUserId:c,version:leisure.version,operation:'place',kind:'rink',city:'spb',placeId:rinkId});
 const propose=()=>matches.meeting(a,{operation:'propose',id:randomUUID(),targetUserId:c,version:leisure.version,startsAt:new Date(clock+3600000).toISOString()});
 const action=(uid,id,operation,text)=>matches.meeting(uid,{id,operation,...(text?{text}:{})});
 const cancelled=(await propose()).meeting;
 await assert.rejects(action(a,cancelled.id,'confirm'),{code:'SOCIAL_MEETING_CHANGED'});
 await assert.rejects(action(b,cancelled.id,'confirm'),{code:'SOCIAL_ACCESS_DENIED'});
 await action(c,cancelled.id,'confirm');await action(a,cancelled.id,'cancel');
 assert.equal((await matches.meetings(c)).meetings.find(m=>m.id===cancelled.id).status,'cancelled');
 assert.equal((await matches.meetings(c)).reliability.count,0);
 assert.deepEqual([1,2,3,4,5].map(meetingPenalty),[0,0,7,30,30]);
 let last;
 for(let level=1;level<=4;level++){
  const m=(await propose()).meeting;last=m;
  await action(c,m.id,'confirm');
  await assert.rejects(action(a,m.id,'report','Too early'),{code:'SOCIAL_MEETING_REPORT_WINDOW'});
  clock=Date.parse(m.startsAt)+31*60000;await action(a,m.id,'attend');
  await action(a,m.id,'report','Fixture: participant did not arrive.');
  await action(a,m.id,'report','Fixture: participant did not arrive.'); // idempotency
  const report=(await admin.list('fixture',{status:'new',limit:50})).items.find(x=>x.source==='meeting'&&x.reporterId===a&&x.targetUserId===c);
  assert.ok(report);assert.equal((await matches.meetings(c)).reliability.count,level-1);
  await admin.review('fixture',{reportId:report.id,revision:1,status:'reviewing',note:'Review fixture'});
  await assert.rejects(admin.review('fixture',{reportId:report.id,revision:2,status:'resolved',note:'Premature decision'}),{code:'ADMIN_REPORT_RESPONSE_PENDING'});
  await action(c,m.id,'respond','Fixture response for review.');
  const detail=await admin.detail('fixture',{reportId:report.id,revision:3});assert.equal(detail.meetingResponse,'Fixture response for review.');
  await admin.review('fixture',{reportId:report.id,revision:3,status:'resolved',note:'Confirmed by fixture moderator'});
  const policy=(await matches.meetings(c)).reliability;assert.equal(policy.count,level);assert.equal(!!policy.blockedUntil,level>=3);
  if(level===3){await assert.rejects(propose(),{code:'SOCIAL_MEETING_RESTRICTED'});await assert.rejects(assertMeetingAllowed(pool,c,clock),{code:'SOCIAL_MEETING_RESTRICTED'});clock+=8*86400000;}
  if(level===4){await action(c,m.id,'appeal','Fixture appeal with new evidence.');await admin.review('fixture',{reportId:report.id,revision:5,status:'dismissed',note:'New evidence, revoke violation'});assert.equal((await matches.meetings(c)).reliability.count,3);assert.equal((await matches.meetings(c)).reliability.blockedUntil,null);}
 }
 assert.ok(last);assert.equal((await meetingReliability(pool,a,clock)).count,0);
 console.log('Match and confirmed meeting reliability integration passed');
}finally{await pool.end();}
