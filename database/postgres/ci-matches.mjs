import {createRussianFriendService} from '../../server/russian-friends.js';
import {createRussianPushOutbox} from '../../server/russian-push-outbox.js';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianMatchService} from '../../server/russian-matches.js';
import {createRussianDirectChatService} from '../../server/russian-direct-chats.js';
import {createRussianSocialService} from '../../server/russian-social.js';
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
  await pool.query("INSERT INTO sb78.users(id,display_name,gender,avatar_url,raw_profile,status) VALUES($1,'Synthetic athlete',$2,'https://example.invalid/photo.jpg',$3::jsonb,'active')",[id,gender,JSON.stringify({activeLooking:true,genderSet:true})]);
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
 const proposed=(await matches.invitation(a,{targetUserId:b,version:fresh.version,operation:'training'})).invitation;
 assert.equal(proposed.status,'pending');assert.equal(proposed.inviterId,a);
 await assert.rejects(matches.invitation(a,{targetUserId:b,version:fresh.version,operation:'accept'}),{code:'SOCIAL_INVITATION_CHANGED'});
 await assert.rejects(chats.history(b,{targetUserId:a}),{code:'SOCIAL_INVITATION_REQUIRED'});
 assert.equal((await matches.invitation(b,{targetUserId:a,version:fresh.version,operation:'accept'})).invitation.status,'accepted');
 assert.equal((await matches.invitations(a)).invitations[0].status,'accepted');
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
 console.log('Match integration passed');
}finally{await pool.end();}
