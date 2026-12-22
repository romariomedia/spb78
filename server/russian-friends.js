import {readAppLimits} from './russian-presentation.js';
import {randomUUID} from 'node:crypto';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const valid=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(id);
async function notify(db,recipient,actor,kind,request){
 const id=randomUUID();
 const inserted=await db.query('INSERT INTO sb78.notifications(id,recipient_user_id,actor_user_id,kind,request_id) VALUES($1,$2,$3,$4,$5) ON CONFLICT(recipient_user_id,kind,request_id) DO NOTHING RETURNING id',[id,recipient,actor,kind,request]);
 if(inserted.rowCount)await db.query('INSERT INTO sb78.push_outbox(id,recipient_user_id,notification_id,kind) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',['push_'+id,recipient,id,kind]);
}
async function state(db,uid){
 const {rows:[r]}=await db.query(`SELECT u.status,u.raw_profile,
 ARRAY(SELECT p.id FROM sb78.friendships f JOIN sb78.users p ON p.id=f.friend_user_id WHERE f.user_id=u.id AND p.status='active' AND p.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT (COALESCE(u.raw_profile->'blockedUserIds','[]'::jsonb) ? p.id) AND NOT (COALESCE(p.raw_profile->'blockedUserIds','[]'::jsonb) ? u.id) ORDER BY p.id) AS friends,
 ARRAY(SELECT p.id FROM sb78.friend_requests f JOIN sb78.users p ON p.id=f.to_user_id WHERE f.from_user_id=u.id AND f.status='pending' AND p.status='active' AND p.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT (COALESCE(u.raw_profile->'blockedUserIds','[]'::jsonb) ? p.id) AND NOT (COALESCE(p.raw_profile->'blockedUserIds','[]'::jsonb) ? u.id) ORDER BY f.created_at,f.id) AS sent,
 ARRAY(SELECT p.id FROM sb78.friend_requests f JOIN sb78.users p ON p.id=f.from_user_id WHERE f.to_user_id=u.id AND f.status='pending' AND p.status='active' AND p.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT (COALESCE(u.raw_profile->'blockedUserIds','[]'::jsonb) ? p.id) AND NOT (COALESCE(p.raw_profile->'blockedUserIds','[]'::jsonb) ? u.id) ORDER BY f.created_at,f.id) AS received
 FROM sb78.users u WHERE u.id=$1`,[uid]);
 if(r?.status!=='active'||r.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCOUNT_UNAVAILABLE',403);
 return {friendIds:r.friends,friendRequestsSent:r.sent,friendRequestsReceived:r.received};
}
export function createRussianFriendService({pool,now=Date.now}){
 return {
 async notifications(uid){
  if(!valid(uid))throw fail('SOCIAL_INVALID_INPUT');
  const {rows}=await pool.query("SELECT n.id,n.actor_user_id,n.kind,n.request_id,n.created_at,n.read_at FROM sb78.notifications n JOIN sb78.users u ON u.id=n.recipient_user_id WHERE n.recipient_user_id=$1 AND u.status='active' ORDER BY n.created_at DESC,n.id DESC LIMIT 100",[uid]);
  return {notifications:rows.map(n=>({id:n.id,actorId:n.actor_user_id,kind:n.kind,requestId:n.request_id,createdAt:n.created_at,readAt:n.read_at}))};
 },
 async readNotification(uid,{notificationId}={}){
  if(!valid(uid)||typeof notificationId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(notificationId))throw fail('SOCIAL_INVALID_INPUT');
  const {rows}=await pool.query("UPDATE sb78.notifications n SET read_at=COALESCE(n.read_at,now()) WHERE n.id=$1 AND n.recipient_user_id=$2 AND EXISTS(SELECT 1 FROM sb78.users u WHERE u.id=$2 AND u.status='active') RETURNING read_at",[notificationId,uid]);
  if(!rows.length)throw fail('SOCIAL_NOTIFICATION_NOT_FOUND',404);
  return {id:notificationId,readAt:rows[0].read_at};
 },
 async list(uid){
  if(!valid(uid))throw fail('SOCIAL_INVALID_INPUT');
  const db=await pool.connect();
  try{await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   if(!(await db.query("SELECT 1 FROM sb78.users WHERE id=$1 AND status='active'",[uid])).rowCount)throw fail('SOCIAL_ACCOUNT_UNAVAILABLE',403);
   const result=await state(db,uid);await db.query('COMMIT');return result;
  }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
 },
 async mutate(uid,{operation:op,targetUserId:target}={}){
  if(!valid(uid)||!valid(target)||uid===target||!['send','accept','decline','cancel','remove'].includes(op))throw fail('SOCIAL_INVALID_INPUT');
  const db=await pool.connect();
  try{
   await db.query('BEGIN');
   const pair=[uid,target].sort();
   await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[JSON.stringify(['friends',...pair])]);
   const users=(await db.query('SELECT id,status,premium_until,raw_profile FROM sb78.users WHERE id=ANY($1::varchar[]) ORDER BY id COLLATE "C" FOR UPDATE',[pair])).rows;
   const me=users.find(x=>x.id===uid),other=users.find(x=>x.id===target);
   if(me?.status!=='active'||me.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCOUNT_UNAVAILABLE',403);
   if(!other)throw fail('SOCIAL_USER_NOT_FOUND',404);
   if(['send','accept'].includes(op)){
    if(other.status!=='active'||me.raw_profile?.isSuspended===true||other.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
    if([me,other].some((u,i)=>Array.isArray(u.raw_profile?.blockedUserIds)&&u.raw_profile.blockedUserIds.includes(i===0?target:uid)))throw fail('SOCIAL_ACCESS_DENIED',403);
   }
   const existing=(await db.query('SELECT 1 FROM sb78.friendships WHERE user_id=$1 AND friend_user_id=$2',[uid,target])).rowCount>0;
   const pending=(await db.query("SELECT id,from_user_id FROM sb78.friend_requests WHERE status='pending' AND ((from_user_id=$1 AND to_user_id=$2) OR (from_user_id=$2 AND to_user_id=$1))",[uid,target])).rows;
   const incoming=pending.some(x=>x.from_user_id===target),outgoing=pending.some(x=>x.from_user_id===uid);
   if((op==='accept'||op==='send')&&!existing){
    if(incoming){
     await db.query('INSERT INTO sb78.friendships(user_id,friend_user_id) VALUES($1,$2),($2,$1) ON CONFLICT DO NOTHING',[uid,target]);
     await db.query("UPDATE sb78.friend_requests SET status='accepted',updated_at=now() WHERE id=ANY($1::uuid[])",[pending.map(x=>x.id)]);
     await notify(db,target,uid,'friend_accepted',pending.find(x=>x.from_user_id===target).id);
    }else if(op==='accept')throw fail('SOCIAL_REQUEST_NOT_FOUND',404);
    else if(!outgoing){
     // Sender row is already locked, so the same free anti-spam cap applies across peers.
     const {rows:[quota]}=await db.query("SELECT count(*)::int AS n FROM sb78.friend_requests WHERE from_user_id=$1 AND created_at>=now()-interval '24 hours'",[uid]);
     if(quota.n>=(await readAppLimits(db)).friends)throw fail('SOCIAL_FRIEND_REQUEST_LIMIT',429);
     const request=randomUUID();
     await db.query('INSERT INTO sb78.friend_requests(id,from_user_id,to_user_id) VALUES($1,$2,$3)',[request,uid,target]);
     await notify(db,target,uid,'friend_request',request);
    }
   }else if(op==='decline'||op==='cancel'){
    await db.query("UPDATE sb78.friend_requests SET status='declined',updated_at=now() WHERE from_user_id=$1 AND to_user_id=$2 AND status='pending'",op==='cancel'?[uid,target]:[target,uid]);
   }else if(op==='remove'){
    await db.query('DELETE FROM sb78.friendships WHERE (user_id=$1 AND friend_user_id=$2) OR (user_id=$2 AND friend_user_id=$1)',[uid,target]);
    await db.query("UPDATE sb78.friend_requests SET status='declined',updated_at=now() WHERE id=ANY($1::uuid[])",[pending.map(x=>x.id)]);
   }
   const result=await state(db,uid);await db.query('COMMIT');return result;
  }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
 }
 };
}
