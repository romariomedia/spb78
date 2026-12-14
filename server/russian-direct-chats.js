import {createHash} from 'node:crypto';
const valid=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function createRussianDirectChatService({pool}){
 async function transaction(uid,target,fn){
  if(!valid(uid)||!valid(target)||uid===target)throw fail('SOCIAL_INVALID_INPUT');
  const pair=[uid,target].sort(),id='direct_'+hash(pair);
  const db=await pool.connect();
  try{
   await db.query('BEGIN');
   await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[JSON.stringify(['friends',...pair])]);
   const {rows:users}=await db.query('SELECT id,status,raw_profile FROM sb78.users WHERE id=ANY($1::varchar[]) ORDER BY id FOR UPDATE',[pair]);
   if(users.length!==2||users.some(u=>u.status!=='active'||u.raw_profile?.isSuspended===true||u.raw_profile?.blockedUserIds?.includes?.(u.id===uid?target:uid)))throw fail('SOCIAL_ACCESS_DENIED',403);
   const {rowCount}=await db.query('SELECT 1 FROM sb78.friendships WHERE (user_id=$1 AND friend_user_id=$2) OR (user_id=$2 AND friend_user_id=$1)',pair);
   if(rowCount!==2)throw fail('SOCIAL_ACCESS_DENIED',403);
   const result=await fn(db,id,pair);
   await db.query('COMMIT');return result;
  }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
 }
 const view=m=>({id:m.id,senderId:m.sender_user_id,text:m.deleted_at?null:m.content,createdAt:m.created_at,deletedAt:m.deleted_at,readAt:m.source_payload?.readAt??null});
 return {
  async send(uid,{targetUserId,requestId,text}={}){
   if(!valid(requestId)||typeof text!=='string'||!text.trim()||text.trim().length>2000)throw fail('SOCIAL_INVALID_INPUT');
   return transaction(uid,targetUserId,async(db,id,pair)=>{
    const messageId='dm_'+hash([id,uid,requestId]),content=text.trim();
    await db.query("INSERT INTO sb78.chats(id,kind) VALUES($1,'direct') ON CONFLICT DO NOTHING",[id]);
    await db.query('INSERT INTO sb78.chat_members(chat_id,user_id) VALUES($1,$2),($1,$3) ON CONFLICT(chat_id,user_id) DO UPDATE SET left_at=NULL',[id,...pair]);
    const inserted=await db.query('INSERT INTO sb78.chat_messages(id,chat_id,sender_user_id,content,created_at) VALUES($1,$2,$3,$4,now()) ON CONFLICT DO NOTHING RETURNING *',[messageId,id,uid,content]);
    const m=inserted.rows[0]||(await db.query('SELECT * FROM sb78.chat_messages WHERE id=$1 AND chat_id=$2 AND sender_user_id=$3',[messageId,id,uid])).rows[0];
    if(!m||m.content!==content)throw fail('SOCIAL_REQUEST_CONFLICT',409);
    if(inserted.rowCount)await db.query('UPDATE sb78.chats SET updated_at=now() WHERE id=$1',[id]);
    return {chatId:id,message:view(m)};
   });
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
    const {rows}=await db.query('SELECT m.* FROM sb78.chat_messages m WHERE m.chat_id=$1 AND ($2::varchar IS NULL OR (m.created_at,m.id)<(SELECT created_at,id FROM sb78.chat_messages WHERE id=$2 AND chat_id=$1)) ORDER BY m.created_at DESC,m.id DESC LIMIT 51',[id,beforeId??null]);
    const page=rows.slice(0,50);
    return {chatId:id,messages:page.map(view),nextCursor:rows.length>50?page[49].id:null};
   });
  }
 };
}
