import {createHash} from 'node:crypto';
import {russianPlaceVisible} from './russian-place-catalog.js';
const fail=(code,status=409)=>Object.assign(Error(code),{code,status});
const day=86400000,minute=60000,valid=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const date=v=>v?new Date(v).toISOString():null;
export function meetingPenalty(level){return level<3?0:level===3?7:30;}
export async function meetingReliability(db,uid,at){
 const {rows:[r]}=await db.query("SELECT count(*) FILTER(WHERE confirmed_at>$2)::int AS count,max(blocked_until) AS blocked_until FROM sb78.meeting_violations WHERE user_id=$1 AND revoked_at IS NULL",[uid,new Date(at-90*day)]);
 return {count:r.count,blockedUntil:r.blocked_until&&+new Date(r.blocked_until)>at?date(r.blocked_until):null};
}
export async function assertMeetingAllowed(db,uid,at){
 if((await meetingReliability(db,uid,at)).blockedUntil)throw fail('SOCIAL_MEETING_RESTRICTED',403);
}
export async function reviewMeetingViolation(db,r,status,at){
 if(r.source!=='meeting'||!['resolved','dismissed'].includes(status))return;
 const {rows:[m]}=await db.query('SELECT * FROM sb78.match_meetings WHERE report_id=$1',[r.id]);
 if(!m||!r.target_user_id){if(status==='dismissed')return;throw fail('ADMIN_REPORT_STALE');}
 if(status==='resolved'&&!m.response&&at<+new Date(r.created_at)+day)throw fail('ADMIN_REPORT_RESPONSE_PENDING');
 await db.query('SELECT id FROM sb78.users WHERE id=$1 FOR UPDATE',[r.target_user_id]);
 if(status==='dismissed'){await db.query('UPDATE sb78.meeting_violations SET revoked_at=$2 WHERE report_id=$1 AND revoked_at IS NULL',[r.id,new Date(at)]);return;}
 const old=(await db.query('SELECT report_id FROM sb78.meeting_violations WHERE report_id=$1',[r.id])).rows[0];if(old)return;
 const level=(await meetingReliability(db,r.target_user_id,at)).count+1,days=meetingPenalty(level);
 await db.query('INSERT INTO sb78.meeting_violations(report_id,user_id,confirmed_at,level,blocked_until) VALUES($1,$2,$3,$4,$5)',[r.id,r.target_user_id,new Date(at),level,days?new Date(at+days*day):null]);
}
const other=(m,uid)=>m.first_user_id===uid?m.second_user_id:m.first_user_id;
function view(m,uid,at){
 const start=+new Date(m.starts_at),report=m.report_id?{status:m.report_status,accused:m.report_target===uid,response:m.report_target===uid?m.response:'',appeal:m.report_target===uid?m.appeal:'',level:m.report_target===uid?m.violation_level??null:null,decision:m.report_target===uid?m.report_note??'':''}:null;
 return {id:m.id,version:m.match_version,targetUserId:other(m,uid),proposedBy:m.proposed_by,place:m.place,startsAt:date(m.starts_at),status:m.status,confirmedAt:date(m.confirmed_at),cancelledAt:date(m.cancelled_at),cancelledBy:m.cancelled_by,attended:m.attendance.includes(uid),canConfirm:m.status==='proposed'&&m.proposed_by!==uid&&at<start,canCancel:['proposed','confirmed'].includes(m.status)&&at<start,canAttend:m.status==='confirmed'&&at>=start-15*minute&&at<=start+48*60*minute&&!m.attendance.includes(uid),canReport:['confirmed','completed'].includes(m.status)&&m.attendance.includes(uid)&&at>=start+30*minute&&at<=start+48*60*minute,canRespond:!!report&&report.accused&&['new','reviewing'].includes(report.status)&&!m.response,canAppeal:!!report&&report.accused&&report.status==='resolved'&&!m.appeal&&at<=+new Date(m.report_updated)+7*day,report};
}
async function checkPlace(db,p,at){
 if(p.kind==='venue'){
  if(!await russianPlaceVisible(db,'venue',p.id,at))throw fail('SOCIAL_INVITATION_PLACE_UNAVAILABLE');
  if(!(await db.query("SELECT 1 FROM sb78.place_catalog WHERE subject_type='venue' AND subject_id=$1 AND city=$2 AND published AND NOT archived AND COALESCE(card->>'status','')<>'restricted'",[p.id,p.city])).rowCount)throw fail('SOCIAL_INVITATION_PLACE_UNAVAILABLE');
 }else if(!['destination','rink','event'].includes(p.kind)||!(await db.query("SELECT 1 FROM sb78.city_public_catalog WHERE kind=$1 AND id=$2 AND city=$3 AND published AND NOT archived AND ($1<>'event' OR starts_at>$4)",[p.kind,p.id,p.city,new Date(at)])).rowCount)throw fail('SOCIAL_INVITATION_PLACE_UNAVAILABLE');
}
const select="SELECT m.*,r.status AS report_status,r.target_user_id AS report_target,r.updated_at AS report_updated,r.review_note AS report_note,v.level AS violation_level FROM sb78.match_meetings m LEFT JOIN sb78.chat_reports r ON r.id=m.report_id LEFT JOIN sb78.meeting_violations v ON v.report_id=r.id AND v.revoked_at IS NULL";
async function get(db,id,uid,at){const {rows:[m]}=await db.query(select+' WHERE m.id=$1 AND (m.first_user_id=$2 OR m.second_user_id=$2)',[id,uid]);if(!m)throw fail('SOCIAL_ACCESS_DENIED',403);return view(m,uid,at);}
export function createMeetingReliability({pool,now=Date.now}){
 return {async meetings(uid){
  if(!valid(uid))throw fail('SOCIAL_INVALID_INPUT',400);
  const at=now(),u=(await pool.query('SELECT status,raw_profile FROM sb78.users WHERE id=$1',[uid])).rows[0];if(u?.status!=='active'||u.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
  const {rows}=await pool.query(select+' WHERE (m.first_user_id=$1 OR m.second_user_id=$1) AND (m.starts_at>$2 OR (r.status IN (\'new\',\'reviewing\'))) ORDER BY m.starts_at DESC LIMIT 100',[uid,new Date(at-90*day)]);
  return {meetings:rows.map(m=>view(m,uid,at)),reliability:await meetingReliability(pool,uid,at)};
 },async meeting(uid,input={}){
  const {operation,id,version,targetUserId:target,startsAt,text}=input||{};
  if(!valid(uid)||!uuid(id)||!['propose','confirm','cancel','attend','report','respond','appeal'].includes(operation))throw fail('SOCIAL_INVALID_INPUT',400);
  const at=now(),db=await pool.connect();
  try{
   await db.query('BEGIN');
   const own=(await db.query('SELECT status,raw_profile FROM sb78.users WHERE id=$1',[uid])).rows[0];
   if(own?.status!=='active'||own.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
   if(operation==='propose'){
    const start=typeof startsAt==='string'?Date.parse(startsAt):NaN;
    if(!valid(target)||target===uid||!uuid(version)||!Number.isFinite(start)||start<at+30*minute||start>at+30*day)throw fail('SOCIAL_MEETING_TIME_INVALID',400);
    const pair=[uid,target].sort();
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[JSON.stringify(['friends',...pair])]);
    const {rows:users}=await db.query('SELECT id,status,raw_profile FROM sb78.users WHERE id=ANY($1::varchar[]) ORDER BY id COLLATE "C" FOR UPDATE',[pair]);
    if(users.length!==2||users.some(u=>u.status!=='active'||u.raw_profile?.isSuspended===true||u.raw_profile?.blockedUserIds?.includes?.(u.id===uid?target:uid)))throw fail('SOCIAL_ACCESS_DENIED',403);
    await assertMeetingAllowed(db,uid,at);await assertMeetingAllowed(db,target,at);
    const match=(await db.query("SELECT invitation_place FROM sb78.match_pairs WHERE first_user_id=$1 AND second_user_id=$2 AND version=$3 AND active AND invitation_status='accepted'",[...pair,version])).rows[0];
    if(!match?.invitation_place)throw fail('SOCIAL_MEETING_PLACE_REQUIRED');
    await checkPlace(db,match.invitation_place,at);
    const old=(await db.query('SELECT * FROM sb78.match_meetings WHERE id=$1',[id])).rows[0];
    if(old){if(old.proposed_by!==uid||old.match_version!==version||+new Date(old.starts_at)!==start)throw fail('SOCIAL_MEETING_CHANGED');}
    else{
     if((await db.query("SELECT 1 FROM sb78.match_meetings WHERE match_version=$1 AND status IN ('proposed','confirmed') AND starts_at>$2",[version,new Date(at-48*60*minute)])).rowCount)throw fail('SOCIAL_MEETING_EXISTS');
     await db.query('INSERT INTO sb78.match_meetings(id,match_version,first_user_id,second_user_id,proposed_by,place,starts_at,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$8)',[id,version,...pair,uid,JSON.stringify(match.invitation_place),new Date(start),new Date(at)]);
    }
   }else{
    const {rows:[m]}=await db.query('SELECT * FROM sb78.match_meetings WHERE id=$1 AND (first_user_id=$2 OR second_user_id=$2) FOR UPDATE',[id,uid]);
    if(!m)throw fail('SOCIAL_ACCESS_DENIED',403);
    const start=+new Date(m.starts_at),peer=other(m,uid);
    if(operation==='confirm'){
     if(m.status==='confirmed'&&m.proposed_by!==uid){/* retry */}
     else{
      if(m.status!=='proposed'||m.proposed_by===uid||at>=start)throw fail('SOCIAL_MEETING_CHANGED');
      await assertMeetingAllowed(db,uid,at);await assertMeetingAllowed(db,peer,at);
      const active=await db.query("SELECT 1 FROM sb78.match_pairs p JOIN sb78.users u ON u.id=p.first_user_id JOIN sb78.users v ON v.id=p.second_user_id WHERE p.version=$1 AND p.active AND p.invitation_status='accepted' AND p.first_user_id=$2 AND p.second_user_id=$3 AND u.status='active' AND v.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND v.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(u.raw_profile->'blockedUserIds' ? v.id,false) AND NOT COALESCE(v.raw_profile->'blockedUserIds' ? u.id,false)",[m.match_version,m.first_user_id,m.second_user_id]);
      if(!active.rowCount)throw fail('SOCIAL_MEETING_CHANGED');
      await checkPlace(db,m.place,at);
      await db.query("UPDATE sb78.match_meetings SET status='confirmed',confirmed_at=$2,updated_at=$2 WHERE id=$1",[id,new Date(at)]);
     }
    }else if(operation==='cancel'){
     if(m.status!=='cancelled'){if(!['proposed','confirmed'].includes(m.status)||at>=start)throw fail('SOCIAL_MEETING_CHANGED');await db.query("UPDATE sb78.match_meetings SET status='cancelled',cancelled_by=$2,cancelled_at=$3,updated_at=$3 WHERE id=$1",[id,uid,new Date(at)]);}
    }else if(operation==='attend'){
     if(!m.attendance.includes(uid)){if(m.status!=='confirmed'||at<start-15*minute||at>start+48*60*minute)throw fail('SOCIAL_MEETING_CHANGED');const attendance=[...m.attendance,uid];await db.query("UPDATE sb78.match_meetings SET attendance=$2,status=$3,updated_at=$4 WHERE id=$1",[id,attendance,attendance.length===2?'completed':'confirmed',new Date(at)]);}
    }else if(operation==='report'){
     if(m.report_id){const r=(await db.query('SELECT reporter_user_id FROM sb78.chat_reports WHERE id=$1',[m.report_id])).rows[0];if(r?.reporter_user_id!==uid)throw fail('SOCIAL_MEETING_CHANGED');}
     else{
      if(!['confirmed','completed'].includes(m.status)||!m.attendance.includes(uid)||at<start+30*minute||at>start+48*60*minute)throw fail('SOCIAL_MEETING_REPORT_WINDOW');
      if(typeof text!=='string'||text.trim().length<5||text.trim().length>500)throw fail('SOCIAL_INVALID_INPUT',400);
      const rid=createHash('sha256').update('meeting:'+id).digest('hex'),details=('Подтверждённая встреча: '+m.place.title+' · '+date(m.starts_at)+' (UTC). Заявитель отметил своё присутствие (самоотчёт, не доказательство). Отмена до начала не зарегистрирована. Комментарий: '+text.trim()).slice(0,800);
      await db.query("INSERT INTO sb78.chat_reports(id,source,reporter_user_id,target_user_id,reason,details,excerpt,created_at,updated_at) VALUES($1,'meeting',$2,$3,'no_show',$4,'[]'::jsonb,$5,$5)",[rid,uid,peer,details,new Date(at)]);
      await db.query("UPDATE sb78.match_meetings SET status='reported',report_id=$2,updated_at=$3 WHERE id=$1",[id,rid,new Date(at)]);
     }
    }else{
     if(!m.report_id||typeof text!=='string'||text.trim().length<5||text.trim().length>500)throw fail('SOCIAL_INVALID_INPUT',400);
     const {rows:[r]}=await db.query('SELECT * FROM sb78.chat_reports WHERE id=$1 FOR UPDATE',[m.report_id]);
     if(r?.target_user_id!==uid)throw fail('SOCIAL_ACCESS_DENIED',403);
     if(operation==='respond'){
      if(m.response===text.trim()){/* retry */}else{if(m.response||!['new','reviewing'].includes(r.status))throw fail('SOCIAL_MEETING_CHANGED');await db.query('UPDATE sb78.match_meetings SET response=$2,updated_at=$3 WHERE id=$1',[id,text.trim(),new Date(at)]);await db.query('UPDATE sb78.chat_reports SET revision=revision+1,updated_at=$2 WHERE id=$1',[r.id,new Date(at)]);}
     }else{
      if(m.appeal===text.trim()){/* retry */}else{if(m.appeal||r.status!=='resolved'||at>+new Date(r.updated_at)+7*day)throw fail('SOCIAL_MEETING_CHANGED');await db.query('UPDATE sb78.match_meetings SET appeal=$2,updated_at=$3 WHERE id=$1',[id,text.trim(),new Date(at)]);await db.query("UPDATE sb78.chat_reports SET status='reviewing',revision=revision+1,updated_at=$2 WHERE id=$1",[r.id,new Date(at)]);}
     }
    }
   }
   const result=await get(db,id,uid,at);await db.query('COMMIT');return {meeting:result};
  }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
 }};
}
