import {randomUUID} from 'node:crypto';
import {hasPremiumAccess} from '../shared/access-policy.js';
import {assertMatchEligible} from './match-service.js';
import {russianPlaceVisible} from './russian-place-catalog.js';
import {createMeetingReliability,assertMeetingAllowed} from './russian-meeting-reliability.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const valid=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(id);
const profile=r=>({...r.raw_profile,name:r.display_name,gender:r.gender,avatar:r.avatar_url,premiumUntil:r.premium_until?.toISOString?.()||r.premium_until,publicDissemination:{active:r.consent_active,version:r.consent_version,groups:r.consent_groups}});
async function state(db,uid,target){
  const {rows:[r]}=await db.query(`SELECT u.status,u.raw_profile,
   ARRAY(SELECT l.target_user_id FROM sb78.match_likes l JOIN sb78.users peer ON peer.id=l.target_user_id WHERE l.user_id=u.id AND peer.status='active' AND peer.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT (COALESCE(u.raw_profile->'blockedUserIds','[]'::jsonb) ? peer.id) AND NOT (COALESCE(peer.raw_profile->'blockedUserIds','[]'::jsonb) ? u.id) ORDER BY peer.id) AS liked,
   ARRAY(SELECT peer.id FROM sb78.match_pairs p JOIN sb78.users peer ON peer.id=CASE WHEN p.first_user_id=u.id THEN p.second_user_id ELSE p.first_user_id END WHERE p.active AND (p.first_user_id=u.id OR p.second_user_id=u.id) AND peer.status='active' AND peer.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT (COALESCE(u.raw_profile->'blockedUserIds','[]'::jsonb) ? peer.id) AND NOT (COALESCE(peer.raw_profile->'blockedUserIds','[]'::jsonb) ? u.id) ORDER BY peer.id) AS matches FROM sb78.users u WHERE u.id=$1`,[uid]);
  if(r?.status!=='active'||r.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
  return {likedUserIds:r.liked,matchIds:r.matches,isLiked:r.liked.includes(target),isMatch:r.matches.includes(target),isNewMatch:false};
}
const inviteView=(row,uid)=>({targetUserId:row.first_user_id===uid?row.second_user_id:row.first_user_id,version:row.version,status:row.invitation_status,kind:row.invitation_kind,inviterId:row.invitation_by,place:row.invitation_place??null});
const peerAllowed=(row,uid,target)=>row.status==='active'&&row.raw_profile?.isSuspended!==true&&!row.raw_profile?.blockedUserIds?.includes?.(row.id===uid?target:uid);
async function catalogChoice(db,uid,city,kind,id,at){
 if(!['spb','khb'].includes(city)||typeof id!=='string'||!/^[A-Za-z0-9_:-]{1,180}$/.test(id))throw fail('SOCIAL_INVALID_INPUT');
 let row;
 if(kind==='venue'){
  if(!await russianPlaceVisible(db,'venue',id,at))throw fail('SOCIAL_INVITATION_PLACE_UNAVAILABLE',409);
  row=(await db.query("SELECT card FROM sb78.place_catalog WHERE subject_type='venue' AND subject_id=$1 AND city=$2 AND published AND NOT archived",[id,city])).rows[0];
 }else if(['destination','rink','event'].includes(kind)){
  row=(await db.query("SELECT card FROM sb78.city_public_catalog WHERE kind=$1 AND id=$2 AND city=$3 AND published AND NOT archived AND ($1<>'event' OR (starts_at>$4 AND starts_at<=$5))",[kind,id,city,new Date(at),new Date(at+30*86400000)])).rows[0];
 }
 const title=row?.card?.name??row?.card?.title;
 if(typeof title!=='string'||!title.trim()||kind==='venue'&&row.card.status==='restricted')throw fail('SOCIAL_INVITATION_PLACE_UNAVAILABLE',409);
 const detail=kind==='event'?[row.card.dateKey,row.card.time,row.card.sport]:kind==='venue'?row.card.sports??[]:[row.card.format,row.card.priceText];
 return {kind,id,city,title:title.slice(0,180),address:String(row.card.address??'').slice(0,300),detail:detail.filter(v=>typeof v==='string'&&v.trim()).join(' · ').slice(0,500),suggestedBy:uid};
}
export function createRussianMatchService({pool,now=Date.now,freeMatchLimit=5,matchWindowDays=7}){
 if(!Number.isInteger(freeMatchLimit)||freeMatchLimit<0||freeMatchLimit>100||!Number.isInteger(matchWindowDays)||matchWindowDays<1||matchWindowDays>365)throw Error('Invalid match policy');
 return {...createMeetingReliability({pool,now}),async list(uid){
  if(!valid(uid))throw fail('SOCIAL_INVALID_INPUT');
  const {likedUserIds,matchIds}=await state(pool,uid);return {likedUserIds,matchIds};
 },async invitations(uid){
  if(!valid(uid))throw fail('SOCIAL_INVALID_INPUT');
  await state(pool,uid);
  const {rows}=await pool.query(`SELECT p.* FROM sb78.match_pairs p JOIN sb78.users me ON me.id=$1 JOIN sb78.users peer ON peer.id=CASE WHEN p.first_user_id=$1 THEN p.second_user_id ELSE p.first_user_id END
   WHERE p.active AND p.invitation_status IS NOT NULL AND (p.first_user_id=$1 OR p.second_user_id=$1) AND peer.status='active' AND peer.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
   AND NOT (COALESCE(me.raw_profile->'blockedUserIds','[]'::jsonb) ? peer.id) AND NOT (COALESCE(peer.raw_profile->'blockedUserIds','[]'::jsonb) ? me.id) ORDER BY p.updated_at DESC,p.version`,[uid]);
  return {invitations:rows.map(r=>inviteView(r,uid))};
 },async invitation(uid,input={}){
  const {targetUserId:target,version,operation,kind,placeId,city}=input||{};
  if(!valid(uid)||!valid(target)||uid===target||typeof version!=='string'||!/^[a-f0-9-]{36}$/.test(version)||!['training','leisure','accept','decline','place'].includes(operation))throw fail('SOCIAL_INVALID_INPUT');
  const pair=[uid,target].sort(),db=await pool.connect();
  try{
   await db.query('BEGIN');
   await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[JSON.stringify(['friends',...pair])]);
   const {rows:users}=await db.query('SELECT id,status,raw_profile FROM sb78.users WHERE id=ANY($1::varchar[]) ORDER BY id COLLATE "C" FOR UPDATE',[pair]);
   if(users.length!==2||users.some(u=>!peerAllowed(u,uid,target)))throw fail('SOCIAL_ACCESS_DENIED',403);
   const {rows:[row]}=await db.query('SELECT * FROM sb78.match_pairs WHERE first_user_id=$1 AND second_user_id=$2 AND active FOR UPDATE',pair);
   if(!row||row.version!==version||row.invitation_status===null)throw fail('SOCIAL_INVITATION_CHANGED',409);
   const status=row.invitation_status;
   let next=status,inviteKind=row.invitation_kind,by=row.invitation_by,place=row.invitation_place;
   if(operation==='training'||operation==='leisure'){
    if(status==='pending'&&by===uid&&inviteKind===operation){/* idempotent retry */}
    else if(status==='choice'){await assertMeetingAllowed(db,uid,now());await assertMeetingAllowed(db,target,now());next='pending';inviteKind=operation;by=uid;}
    else throw fail('SOCIAL_INVITATION_CHANGED',409);
   }else if(operation==='accept'){
    if(by===uid||!by||!['pending','accepted'].includes(status))throw fail('SOCIAL_INVITATION_CHANGED',409);
    if(status==='pending'){await assertMeetingAllowed(db,uid,now());await assertMeetingAllowed(db,target,now());}next='accepted';
   }else if(operation==='decline'){
    if(!['choice','pending','declined'].includes(status))throw fail('SOCIAL_INVITATION_CHANGED',409);
    next='declined';place=null;
   }else {
    if(status!=='accepted'||(inviteKind==='training'?kind!=='venue':!['destination','rink','event'].includes(kind)))throw fail('SOCIAL_INVITATION_CHANGED',409);
    if(users.find(u=>u.id===uid)?.raw_profile?.cityId!==city)throw fail('SOCIAL_INVALID_INPUT');
    place=await catalogChoice(db,uid,city,kind,placeId,now());
   }
   const {rows:[updated]}=await db.query('UPDATE sb78.match_pairs SET invitation_status=$3,invitation_kind=$4,invitation_by=$5,invitation_place=$6::jsonb,updated_at=now() WHERE first_user_id=$1 AND second_user_id=$2 RETURNING *',[...pair,next,inviteKind,by,place?JSON.stringify(place):null]);
   await db.query('COMMIT');return {invitation:inviteView(updated,uid)};
  }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
 },async mutate(uid,{targetUserId:target,operation='like'}={}){
  if(!valid(uid)||!valid(target)||uid===target||!['like','remove'].includes(operation))throw fail('SOCIAL_INVALID_INPUT');
  const pair=[uid,target].sort(),db=await pool.connect();
  try{
   await db.query('BEGIN');
   await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[JSON.stringify(['friends',...pair])]);
   const {rows}=await db.query(`SELECT u.*,c.active AS consent_active,c.version AS consent_version,c.groups AS consent_groups
    FROM sb78.users u LEFT JOIN sb78.public_dissemination_consents c ON c.user_id=u.id
    WHERE u.id=ANY($1::varchar[]) ORDER BY u.id COLLATE "C" FOR UPDATE OF u`,[pair]);
   if(rows.length!==2)throw fail('SOCIAL_USER_NOT_FOUND',404);
   const me=rows.find(r=>r.id===uid),other=rows.find(r=>r.id===target);
   if(me.status!=='active'||me.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
   if(operation==='remove'){
    await db.query('DELETE FROM sb78.match_likes WHERE (user_id=$1 AND target_user_id=$2) OR (user_id=$2 AND target_user_id=$1)',pair);
    await db.query('UPDATE sb78.match_pairs SET active=false,updated_at=now() WHERE first_user_id=$1 AND second_user_id=$2',pair);
   }else{
    if(other.status!=='active')throw fail('SOCIAL_ACCESS_DENIED',403);
    try{assertMatchEligible(profile(me),profile(other),uid,target);}catch(e){throw fail(e.status===403?'SOCIAL_ACCESS_DENIED':'SOCIAL_MATCH_PROFILE_REQUIRED',e.status===403?403:409);}
    const before=await state(db,uid,target);
    if(!before.isMatch){await assertMeetingAllowed(db,uid,now());await assertMeetingAllowed(db,target,now());}
    await db.query('INSERT INTO sb78.match_likes(user_id,target_user_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[uid,target]);
    const mutual=(await db.query('SELECT 1 FROM sb78.match_likes WHERE user_id=$1 AND target_user_id=$2',[target,uid])).rowCount>0;
    if(mutual&&!before.isMatch){
     const at=new Date(now()),cutoff=new Date(at.getTime()-matchWindowDays*86400000);
     for(const [user,peer] of [[me,target],[other,uid]]){
      const {rows:[quota]}=await db.query('SELECT count(*)::int AS used,COALESCE(bool_or(target_user_id=$3),false) AS seen FROM sb78.match_history WHERE user_id=$1 AND matched_at>$2',[user.id,cutoff,peer]);
      if(!hasPremiumAccess(profile(user),at.getTime())&&quota.used>=freeMatchLimit)throw fail('SOCIAL_MATCH_LIMIT',409);
      if(!quota.seen)await db.query('INSERT INTO sb78.match_history(user_id,target_user_id,matched_at) VALUES($1,$2,$3)',[user.id,peer,at]);
     }
     const version=randomUUID();
     await db.query(`INSERT INTO sb78.match_pairs(first_user_id,second_user_id,version,invitation_status) VALUES($1,$2,$3,'choice') ON CONFLICT(first_user_id,second_user_id) DO UPDATE SET active=true,version=EXCLUDED.version,invitation_status='choice',invitation_kind=NULL,invitation_by=NULL,invitation_place=NULL,updated_at=now()`,[...pair,version]);
     for(const [recipient,actor] of [[uid,target],[target,uid]]){
      const notificationId=randomUUID();
      const inserted=await db.query("INSERT INTO sb78.notifications(id,recipient_user_id,actor_user_id,kind,match_version) VALUES($1,$2,$3,'match',$4) ON CONFLICT DO NOTHING RETURNING id",[notificationId,recipient,actor,version]);
      if(inserted.rowCount)await db.query("INSERT INTO sb78.push_outbox(id,recipient_user_id,notification_id,kind) VALUES($1,$2,$3,'match') ON CONFLICT DO NOTHING",['push_'+notificationId,recipient,notificationId]);
     }
     const result=await state(db,uid,target);await db.query('COMMIT');return {...result,isNewMatch:true};
    }
   }
   const result=await state(db,uid,target);await db.query('COMMIT');return result;
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 }};
}
