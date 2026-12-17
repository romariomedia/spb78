import {createHash,randomUUID} from 'node:crypto';
import {complaintDailyId} from './report-policy.js';
import {reviewMeetingViolation} from './russian-meeting-reliability.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uidOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const reasons=['unsafe','harassment','spam','fake','other'];
const states=['new','reviewing','resolved','dismissed'];
const clean=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():null;
const tx=async(pool,fn)=>{const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}};
const date=v=>new Date(v).toISOString();
const summary=r=>({id:r.id,source:r.source,reporterId:r.reporter_user_id,targetUserId:r.target_user_id,reason:r.reason,status:r.status,revision:r.revision,createdAt:date(r.created_at),updatedAt:date(r.updated_at)});
const columns='id,source,reporter_user_id,target_user_id,reason,status,revision,created_at,updated_at';
export function createRussianComplaints({pool,now=Date.now}={}){
 return Object.freeze({async submit(uid,input={}){
  const {targetUserId:target,chatId,reason}=input||{},details=clean(input?.details??'',800);
  if(!uidOk(uid)||!uidOk(target)||uid===target||!reasons.includes(reason)||details===null||Object.keys(input||{}).some(k=>!['targetUserId','chatId','reason','details'].includes(k)))throw fail('SOCIAL_INVALID_INPUT');
  const expected='direct_'+createHash('sha256').update(JSON.stringify([uid,target].sort())).digest('hex');
  if(chatId!==expected)throw fail('SOCIAL_REPORT_CHAT_REQUIRED',403);
  const at=now(),day=new Date(at).toISOString().slice(0,10),id=complaintDailyId(uid,target,chatId,at);
  return tx(pool,async db=>{
   // Serializes reporter quotas; pair lock matches direct-chat send/remove.
   await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['reporter:'+uid]);
   const pair=[uid,target].sort();
   await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[JSON.stringify(['friends',...pair])]);
   const {rows:users}=await db.query('SELECT id,status,raw_profile FROM sb78.users WHERE id=ANY($1::varchar[]) ORDER BY id FOR UPDATE',[pair]);
   const reporter=users.find(u=>u.id===uid);
   if(users.length!==2||reporter?.status!=='active'||reporter.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
   // A previous real direct chat remains reportable after a block or suspension.
   const members=await db.query("SELECT m.user_id FROM sb78.chat_members m JOIN sb78.chats c ON c.id=m.chat_id WHERE c.id=$1 AND c.kind='direct' ORDER BY m.user_id",[chatId]);
   if(members.rowCount!==2||members.rows.some((m,i)=>m.user_id!==pair[i]))throw fail('SOCIAL_REPORT_CHAT_REQUIRED',403);
   const old=await db.query('SELECT id FROM sb78.chat_reports WHERE id=$1',[id]);
   if(old.rowCount)throw fail('SOCIAL_REPORT_DUPLICATE',409);
   const {rows:[quota]}=await db.query('SELECT count(*)::int AS count FROM sb78.chat_reports WHERE reporter_user_id=$1 AND created_at >= $2',[uid,new Date(day+'T00:00:00.000Z')]);
   if(quota.count>=10)throw fail('SOCIAL_REPORT_RATE_LIMIT',429);
   const {rows}=await db.query('SELECT id,sender_user_id,content,created_at,deleted_at,source_payload FROM sb78.chat_messages WHERE chat_id=$1 AND sender_user_id=ANY($2::varchar[]) ORDER BY created_at DESC,id DESC LIMIT 5',[chatId,pair]);
   if(!rows.length)throw fail('SOCIAL_REPORT_EMPTY_CHAT',409);
   const excerpt=rows.reverse().map(m=>({senderId:m.sender_user_id,text:String(m.deleted_at?m.source_payload?.moderationText??'':m.content??'').slice(0,1000),createdAt:date(m.created_at),deletedAt:m.deleted_at?date(m.deleted_at):null}));
   await db.query('INSERT INTO sb78.chat_reports(id,reporter_user_id,target_user_id,chat_id,reason,details,excerpt,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$8)',[id,uid,target,chatId,reason,details,JSON.stringify(excerpt),new Date(at)]);
   return {ok:true,reportId:id};
  });
 }});
}
export function createRussianComplaintsAdmin({pool,requireAdmin,now=Date.now}={}){
 async function authorize(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 async function audit(db,email,action,id,before,after){await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,before_snapshot,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',[randomUUID(),email,action,'chatReport',id,JSON.stringify(before),JSON.stringify(after)]);}
 return Object.freeze({
  async list(token,input={}){
   await authorize(token);
   const {status='new',limit=20,cursor=null}=input||{};
   if(!['all',...states].includes(status)||!Number.isInteger(limit)||limit<1||limit>50||cursor!==null&&(!cursor||!hex(cursor.id)||typeof cursor.createdAt!=='string'||!Number.isFinite(Date.parse(cursor.createdAt))))throw fail('ADMIN_INVALID_INPUT');
   const {rows}=await pool.query("SELECT "+columns+" FROM sb78.chat_reports WHERE ($1='all' OR status=$1) AND ($2::timestamptz IS NULL OR (created_at,id)<($2::timestamptz,$3::char(64))) ORDER BY created_at DESC,id DESC LIMIT $4",[status,cursor?.createdAt??null,cursor?.id??null,limit+1]);
   const page=rows.slice(0,limit),last=page.at(-1);
   return {items:page.map(summary),nextCursor:rows.length>limit?{createdAt:date(last.created_at),id:last.id}:null};
  },
  async detail(token,{reportId,revision}={}){
   const email=await authorize(token);if(!hex(reportId)||!Number.isSafeInteger(revision)||revision<1)throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    const {rows:[r]}=await db.query('SELECT * FROM sb78.chat_reports WHERE id=$1 FOR SHARE',[reportId]);
    if(!r)throw fail('ADMIN_REPORT_NOT_FOUND',404);
    if(r.revision!==revision)throw fail('ADMIN_REPORT_STALE',409);
    await audit(db,email,'report.read',reportId,null,{revision});
    const message=r.source==='city'?(await db.query('SELECT moderation_hidden,moderation_revision FROM sb78.city_meeting_messages WHERE id=$1 AND meeting_id=$2',[r.city_message_id,r.city_meeting_id])).rows[0]:r.source==='training'?(await db.query('SELECT moderation_hidden,moderation_revision FROM sb78.chat_messages WHERE id=$1 AND chat_id=$2',[r.training_message_id,'training_'+r.training_id])).rows[0]:null;
    const meeting=r.source==='meeting'?(await db.query('SELECT response,appeal,attendance,confirmed_at,starts_at FROM sb78.match_meetings WHERE report_id=$1',[reportId])).rows[0]:null;
    return {...summary(r),details:r.details,excerpt:r.excerpt,reviewNote:r.review_note,meetingResponse:meeting?.response??'',meetingAppeal:meeting?.appeal??'',meetingBothAttested:meeting?.attendance?.length===2,cityModeration:message?{hidden:message.moderation_hidden,revision:message.moderation_revision}:null};
   });
  },
  async moderateMessage(token,{reportId,revision,messageRevision,hidden,note}={}){
   const email=await authorize(token),reason=clean(note,500);
   if(!hex(reportId)||!Number.isSafeInteger(revision)||revision<1||!Number.isSafeInteger(messageRevision)||messageRevision<1||typeof hidden!=='boolean'||reason===null||reason.length<5)throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    const {rows:[r]}=await db.query('SELECT * FROM sb78.chat_reports WHERE id=$1 FOR UPDATE',[reportId]);
    if(!r||!['city','training'].includes(r.source))throw fail('ADMIN_REPORT_NOT_FOUND',404);
    if(r.revision!==revision||!['reviewing','resolved'].includes(r.status))throw fail('ADMIN_REPORT_STALE',409);
    // Lock the meeting before the message, as in user history and report submission.
    const training=r.source==='training';
    if(training)await db.query('SELECT id FROM sb78.trainings WHERE id=$1 FOR UPDATE',[r.training_id]);
    else await db.query('SELECT id FROM sb78.city_meetings WHERE id=$1 FOR UPDATE',[r.city_meeting_id]);
    const {rows:[m]}=training?await db.query('SELECT id,moderation_hidden,moderation_revision FROM sb78.chat_messages WHERE id=$1 AND chat_id=$2 FOR UPDATE',[r.training_message_id,'training_'+r.training_id]):await db.query('SELECT id,moderation_hidden,moderation_revision FROM sb78.city_meeting_messages WHERE id=$1 AND meeting_id=$2 FOR UPDATE',[r.city_message_id,r.city_meeting_id]);
    if(!m)throw fail('ADMIN_REPORT_NOT_FOUND',404);
    if(m.moderation_revision!==messageRevision)throw fail('ADMIN_REPORT_STALE',409);
    if(m.moderation_hidden===hidden)return {ok:true,hidden,revision:messageRevision};
    const {rows:[next]}=await db.query(training?'UPDATE sb78.chat_messages SET moderation_hidden=$2,moderation_revision=moderation_revision+1 WHERE id=$1 RETURNING moderation_revision':'UPDATE sb78.city_meeting_messages SET moderation_hidden=$2,moderation_revision=moderation_revision+1 WHERE id=$1 RETURNING moderation_revision',[m.id,hidden]);
    await audit(db,email,hidden?'report.message.hide':'report.message.restore',reportId,{hidden:m.moderation_hidden,revision:messageRevision},{hidden,revision:next.moderation_revision,messageId:m.id,reason});
    return {ok:true,hidden,revision:next.moderation_revision};
   });
  },
  async review(token,{reportId,revision,status,note}={}){
   const email=await authorize(token),reason=clean(note,500);
   if(!hex(reportId)||!Number.isSafeInteger(revision)||revision<1||!['reviewing','resolved','dismissed'].includes(status)||reason===null||reason.length<5)throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    const {rows:[r]}=await db.query('SELECT '+columns+' FROM sb78.chat_reports WHERE id=$1 FOR UPDATE',[reportId]);
    if(!r)throw fail('ADMIN_REPORT_NOT_FOUND',404);
    if(r.revision!==revision||!((r.status==='new'&&status==='reviewing')||(r.status==='reviewing'&&['resolved','dismissed'].includes(status))))throw fail('ADMIN_REPORT_STALE',409);
    await reviewMeetingViolation(db,r,status,now());
    const {rows:[next]}=await db.query('UPDATE sb78.chat_reports SET status=$2,revision=revision+1,review_note=$3,updated_at=$4 WHERE id=$1 RETURNING '+columns,[reportId,status,reason,new Date(now())]);
    await audit(db,email,'report.review',reportId,{status:r.status,revision},{status,revision:next.revision});
    return {ok:true,report:summary(next)};
   });
  }
 });
}
