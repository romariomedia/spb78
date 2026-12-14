import {randomUUID} from 'node:crypto';
import {hasPremiumAccess} from '../shared/access-policy.js';
import {assertMatchEligible} from './match-service.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const valid=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(id);
const profile=r=>({...r.raw_profile,name:r.display_name,gender:r.gender,avatar:r.avatar_url,premiumUntil:r.premium_until?.toISOString?.()||r.premium_until,publicDissemination:{active:r.consent_active,version:r.consent_version,groups:r.consent_groups}});
async function state(db,uid,target){
 const likes=(await db.query('SELECT target_user_id FROM sb78.match_likes WHERE user_id=$1 ORDER BY target_user_id',[uid])).rows.map(r=>r.target_user_id);
 const matches=(await db.query('SELECT CASE WHEN first_user_id=$1 THEN second_user_id ELSE first_user_id END AS id FROM sb78.match_pairs WHERE active AND (first_user_id=$1 OR second_user_id=$1) ORDER BY id',[uid])).rows.map(r=>r.id);
 return {likedUserIds:likes,matchIds:matches,isLiked:likes.includes(target),isMatch:matches.includes(target),isNewMatch:false};
}
export function createRussianMatchService({pool,now=Date.now,freeMatchLimit=5,matchWindowDays=7}){
 if(!Number.isInteger(freeMatchLimit)||freeMatchLimit<0||freeMatchLimit>100||!Number.isInteger(matchWindowDays)||matchWindowDays<1||matchWindowDays>365)throw Error('Invalid match policy');
 return {async mutate(uid,{targetUserId:target,operation='like'}={}){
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
   if(me.status!=='active')throw fail('SOCIAL_ACCESS_DENIED',403);
   if(operation==='remove'){
    await db.query('DELETE FROM sb78.match_likes WHERE (user_id=$1 AND target_user_id=$2) OR (user_id=$2 AND target_user_id=$1)',pair);
    await db.query('UPDATE sb78.match_pairs SET active=false,updated_at=now() WHERE first_user_id=$1 AND second_user_id=$2',pair);
   }else{
    if(other.status!=='active')throw fail('SOCIAL_ACCESS_DENIED',403);
    try{assertMatchEligible(profile(me),profile(other),uid,target);}catch(e){throw fail(e.status===403?'SOCIAL_ACCESS_DENIED':'SOCIAL_MATCH_PROFILE_REQUIRED',e.status===403?403:409);}
    const before=await state(db,uid,target);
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
     await db.query('INSERT INTO sb78.match_pairs(first_user_id,second_user_id,version) VALUES($1,$2,$3) ON CONFLICT(first_user_id,second_user_id) DO UPDATE SET active=true,version=EXCLUDED.version,updated_at=now()',[...pair,version]);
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
