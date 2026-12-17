import {createHash} from 'node:crypto';
import {CHAT_DELETE_WINDOW_MS,CHAT_RATE_LIMIT_MS} from './chat-policy.js';
const valid=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function createRussianDirectChatService({pool,now=Date.now}){
 async function transaction(uid,target,fn){
  if(!valid(uid)||!valid(target)||uid===target)throw fail('SOCIAL_INVALID_INPUT');
  const pair=[uid,target].sort(),id='direct_'+hash(pair);
  const db=await pool.connect();
  try{
   await db.query('BEGIN');
   await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[JSON.stringify(['friends',...pair])]);
   const {rows:users}=await db.query('SELECT id,status,raw_profile FROM sb78.users WHERE id=ANY($1::varchar[]) ORDER BY id COLLATE "C" FOR UPDATE',[pair]);
   if(users.length!==2||users.some(u=>u.status!=='active'||u.raw_profile?.isSuspended===true||u.raw_profile?.blockedUserIds?.includes?.(u.id===uid?target:uid)))throw fail('SOCIAL_ACCESS_DENIED',403);
   // A new active match must complete its invitation before any direct chat access.
   if((await db.query("SELECT 1 FROM sb78.match_pairs WHERE first_user_id=$1 AND second_user_id=$2 AND active AND invitation_status IS NOT NULL AND invitation_status<>'accepted'",pair)).rowCount)throw fail('SOCIAL_INVITATION_REQUIRED',409);
   const {rowCount}=await db.query('SELECT 1 FROM sb78.friendships WHERE (user_id=$1 AND friend_user_id=$2) OR (user_id=$2 AND friend_user_id=$1)',pair);
   if(rowCount!==2&&!(await db.query('SELECT 1 FROM sb78.match_pairs WHERE first_user_id=$1 AND second_user_id=$2 AND active',pair)).rowCount){
    const booking=await db.query("SELECT 1 FROM sb78.trainer_bookings WHERE status='accepted' AND chat_id=$3 AND ((trainer_user_id=$1 AND client_user_id=$2) OR (trainer_user_id=$2 AND client_user_id=$1))",[...pair,id]);
    if(!booking.rowCount)throw fail('SOCIAL_ACCESS_DENIED',403);
   }
   const result=await fn(db,id,pair);
   await db.query('COMMIT');return result;
  }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
 }
 const view=m=>({id:m.id,senderId:m.sender_user_id,text:m.deleted_at?null:m.content,createdAt:m.created_at,deletedAt:m.deleted_at,readAt:m.source_payload?.readAt??null,replyToId:m.deleted_at?null:m.source_payload?.replyToId??null});
 return {
  async send(uid,{targetUserId,requestId,text,replyToId}={}){
   if(!valid(requestId)||typeof text!=='string'||!text.trim()||text.trim().length>2000)throw fail('SOCIAL_INVALID_INPUT');
   return transaction(uid,targetUserId,async(db,id,pair)=>{
    const messageId='dm_'+hash([id,uid,requestId]),content=text.trim();
    if(replyToId!==undefined&&(typeof replyToId!=='string'||!/^dm_[a-f0-9]{64}$/.test(replyToId)))throw fail('SOCIAL_INVALID_INPUT');
    const existing=(await db.query('SELECT * FROM sb78.chat_messages WHERE id=$1 AND chat_id=$2',[messageId,id])).rows[0];
    if(existing){
     if((existing.deleted_at?existing.source_payload?.moderationText:existing.content)!==content||(existing.source_payload?.replyToId??null)!==(replyToId??null))throw fail('SOCIAL_REQUEST_CONFLICT',409);
     return {chatId:id,message:view(existing)};
    }
    if(replyToId&&!(await db.query('SELECT 1 FROM sb78.chat_messages WHERE id=$1 AND chat_id=$2 AND deleted_at IS NULL',[replyToId,id])).rowCount)throw fail('SOCIAL_INVALID_INPUT');
    if((await db.query("SELECT 1 FROM sb78.chat_messages WHERE chat_id=$1 AND sender_user_id=$2 AND created_at>clock_timestamp()-($3::int * interval '1 millisecond') LIMIT 1",[id,uid,CHAT_RATE_LIMIT_MS])).rowCount)throw fail('SOCIAL_CHAT_RATE_LIMIT',429);
    await db.query("INSERT INTO sb78.chats(id,kind) VALUES($1,'direct') ON CONFLICT DO NOTHING",[id]);
    await db.query('INSERT INTO sb78.chat_members(chat_id,user_id) VALUES($1,$2),($1,$3) ON CONFLICT(chat_id,user_id) DO UPDATE SET left_at=NULL',[id,...pair]);
    const inserted=await db.query('INSERT INTO sb78.chat_messages(id,chat_id,sender_user_id,content,created_at,source_payload) VALUES($1,$2,$3,$4,clock_timestamp(),$5::jsonb) ON CONFLICT DO NOTHING RETURNING *',[messageId,id,uid,content,JSON.stringify({replyToId:replyToId??null})]);
    const m=inserted.rows[0]||(await db.query('SELECT * FROM sb78.chat_messages WHERE id=$1 AND chat_id=$2 AND sender_user_id=$3',[messageId,id,uid])).rows[0];
    if(!m||(m.deleted_at?m.source_payload?.moderationText:m.content)!==content)throw fail('SOCIAL_REQUEST_CONFLICT',409);
    if(inserted.rowCount){
     await db.query('UPDATE sb78.chats SET updated_at=now() WHERE id=$1',[id]);
     await db.query("INSERT INTO sb78.push_outbox(id,recipient_user_id,message_id,kind) VALUES($1,$2,$3,'direct_message') ON CONFLICT DO NOTHING",['push_'+hash([messageId,targetUserId]),targetUserId,messageId]);
    }
    return {chatId:id,message:view(m)};
   });
  },
  async typing(uid,{targetUserId,typing}={}){
   if(typeof typing!=='boolean')throw fail('SOCIAL_INVALID_INPUT');
   return transaction(uid,targetUserId,async(db,id)=>{
    await db.query("UPDATE sb78.chats SET source_payload=jsonb_set(source_payload,ARRAY[$2::text],to_jsonb(CASE WHEN $3::boolean THEN clock_timestamp()+interval '5 seconds' ELSE clock_timestamp() END),true) WHERE id=$1 AND kind='direct'",[id,'typing_'+uid,typing]);
    return {chatId:id,typing};
   });
  },
  async typingStatus(uid,{targetUserId}={}){
   return transaction(uid,targetUserId,async(db,id)=>{
    const {rows}=await db.query("SELECT COALESCE((source_payload->>$2)::timestamptz>clock_timestamp(),false) AS typing FROM sb78.chats WHERE id=$1 AND kind='direct'",[id,'typing_'+targetUserId]);
    return {chatId:id,typing:rows[0]?.typing??false};
   });
  },
  async remove(uid,{targetUserId,messageId}={}){
   if(typeof messageId!=='string'||!/^dm_[a-f0-9]{64}$/.test(messageId))throw fail('SOCIAL_INVALID_INPUT');
   return transaction(uid,targetUserId,async(db,id)=>{
    const m=(await db.query('SELECT * FROM sb78.chat_messages WHERE id=$1 AND chat_id=$2 FOR UPDATE',[messageId,id])).rows[0];
    if(!m||m.sender_user_id!==uid)throw fail('SOCIAL_ACCESS_DENIED',403);
    if(m.deleted_at)return {chatId:id,message:view(m)};
    if(now()-new Date(m.created_at).getTime()>CHAT_DELETE_WINDOW_MS)throw fail('SOCIAL_DELETE_WINDOW_EXPIRED',409);
    const {rows}=await db.query("UPDATE sb78.chat_messages SET deleted_at=now(),source_payload=jsonb_set(source_payload,'{moderationText}',to_jsonb(content),true),content=NULL WHERE id=$1 RETURNING *",[messageId]);
    return {chatId:id,message:view(rows[0])};
   });
  },
  async list(uid){
   if(!valid(uid))throw fail('SOCIAL_INVALID_INPUT');
   const {rows}=await pool.query(`WITH selected AS MATERIALIZED (SELECT c.id,c.updated_at,other.user_id AS target,
    (f.user_id IS NOT NULL AND g.user_id IS NOT NULL) AS is_friend,
    EXISTS(SELECT 1 FROM sb78.match_pairs p WHERE p.active AND ((p.first_user_id=u.id AND p.second_user_id=v.id) OR (p.first_user_id=v.id AND p.second_user_id=u.id))) AS is_match,
    EXISTS(SELECT 1 FROM sb78.trainer_bookings b WHERE b.status='accepted' AND b.chat_id=c.id AND ((b.trainer_user_id=u.id AND b.client_user_id=v.id) OR (b.trainer_user_id=v.id AND b.client_user_id=u.id))) AS is_trainer
    FROM sb78.chats c JOIN sb78.chat_members mine ON mine.chat_id=c.id AND mine.user_id=$1 AND mine.left_at IS NULL
    JOIN sb78.chat_members other ON other.chat_id=c.id AND other.user_id<>$1 AND other.left_at IS NULL
    JOIN sb78.users u ON u.id=$1 JOIN sb78.users v ON v.id=other.user_id
    LEFT JOIN sb78.friendships f ON f.user_id=$1 AND f.friend_user_id=v.id
    LEFT JOIN sb78.friendships g ON g.user_id=v.id AND g.friend_user_id=$1
    WHERE ((f.user_id IS NOT NULL AND g.user_id IS NOT NULL) OR EXISTS(SELECT 1 FROM sb78.match_pairs p WHERE p.active AND ((p.first_user_id=u.id AND p.second_user_id=v.id) OR (p.first_user_id=v.id AND p.second_user_id=u.id))) OR EXISTS(SELECT 1 FROM sb78.trainer_bookings b WHERE b.status='accepted' AND b.chat_id=c.id AND ((b.trainer_user_id=u.id AND b.client_user_id=v.id) OR (b.trainer_user_id=v.id AND b.client_user_id=u.id)))) AND c.kind='direct' AND u.status='active' AND v.status='active'
    AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND v.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
    AND NOT EXISTS(SELECT 1 FROM sb78.match_pairs p WHERE p.active AND p.invitation_status IS NOT NULL AND p.invitation_status<>'accepted' AND ((p.first_user_id=u.id AND p.second_user_id=v.id) OR (p.first_user_id=v.id AND p.second_user_id=u.id)))
    AND NOT COALESCE((u.raw_profile->'blockedUserIds') ? v.id,false) AND NOT COALESCE((v.raw_profile->'blockedUserIds') ? u.id,false)
    ORDER BY c.updated_at DESC,c.id DESC LIMIT 100)
    SELECT c.*,
    (SELECT count(*)::int FROM sb78.chat_messages m WHERE m.chat_id=c.id AND m.sender_user_id=c.target AND m.deleted_at IS NULL AND NOT(m.source_payload ? 'readAt')) AS unread,
    last.id AS message_id,last.sender_user_id,last.content,last.created_at,last.deleted_at,last.source_payload
    FROM selected c LEFT JOIN LATERAL (SELECT id,sender_user_id,content,created_at,deleted_at,source_payload FROM sb78.chat_messages WHERE chat_id=c.id ORDER BY created_at DESC,id DESC LIMIT 1) last ON true
    ORDER BY c.updated_at DESC,c.id DESC`,[uid]);
   return {chats:rows.map(r=>({chatId:r.id,targetUserId:r.target,updatedAt:r.updated_at,unreadCount:r.unread,isFriend:r.is_friend,isMatch:r.is_match,isTrainer:r.is_trainer,lastMessage:r.message_id?view({...r,id:r.message_id}):null}))};
  },
  async read(uid,{targetUserId,messageId}={}){
   if(typeof messageId!=='string'||!/^dm_[a-f0-9]{64}$/.test(messageId))throw fail('SOCIAL_INVALID_INPUT');
   return transaction(uid,targetUserId,async(db,id)=>{
    if(!(await db.query('SELECT 1 FROM sb78.chat_messages WHERE id=$1 AND chat_id=$2',[messageId,id])).rowCount)throw fail('SOCIAL_INVALID_INPUT');
    await db.query("UPDATE sb78.chat_messages SET source_payload=jsonb_set(source_payload,'{readAt}',to_jsonb(now()),true) WHERE chat_id=$1 AND sender_user_id=$2 AND NOT(source_payload ? 'readAt') AND (created_at,id)<=(SELECT created_at,id FROM sb78.chat_messages WHERE id=$3 AND chat_id=$1)",[id,targetUserId,messageId]);
    return {chatId:id,readThrough:messageId};
   });
  },
  async unread(uid,{targetUserId}={}){
   return transaction(uid,targetUserId,async(db,id)=>{
    const {rows}=await db.query("SELECT count(*)::int AS count FROM sb78.chat_messages WHERE chat_id=$1 AND sender_user_id=$2 AND deleted_at IS NULL AND NOT(source_payload ? 'readAt')",[id,targetUserId]);
    return {chatId:id,unreadCount:rows[0].count};
   });
  },
  async history(uid,{targetUserId,beforeId}={}){
   if(beforeId!==undefined&&(typeof beforeId!=='string'||!/^dm_[a-f0-9]{64}$/.test(beforeId)))throw fail('SOCIAL_INVALID_INPUT');
   return transaction(uid,targetUserId,async(db,id)=>{
    if(beforeId&&!(await db.query('SELECT 1 FROM sb78.chat_messages WHERE id=$1 AND chat_id=$2',[beforeId,id])).rowCount)throw fail('SOCIAL_INVALID_INPUT');
    const fields='SELECT m.id,m.sender_user_id,m.content,m.created_at,m.deleted_at,m.source_payload FROM sb78.chat_messages m WHERE m.chat_id=$1';
    const {rows}=await db.query(fields+(beforeId?' AND (m.created_at,m.id)<(SELECT created_at,id FROM sb78.chat_messages WHERE id=$2 AND chat_id=$1)':'')+' ORDER BY m.created_at DESC,m.id DESC LIMIT 51',beforeId?[id,beforeId]:[id]);
    const page=rows.slice(0,50);
    return {chatId:id,messages:page.map(view),nextCursor:rows.length>50?page[49].id:null};
   });
  }
 };
}
