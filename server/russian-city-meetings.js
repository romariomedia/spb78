import {PUBLIC_DISSEMINATION_VERSION} from '../shared/public-consent-policy.js';
import {createHash} from 'node:crypto';
import {hasPremiumAccess} from '../shared/access-policy.js';
const fail=(code,status=400)=>Object.assign(Error('CITY_MEETING_'+code),{code:'CITY_MEETING_'+code,status});
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,180}$/.test(v);
const kinds=['destination','rink','event'],hash=v=>createHash('sha256').update(v).digest('hex');
const field=(v,max,min=0)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)throw fail('INVALID');return v.trim();};
const blocked=u=>Array.isArray(u.raw_profile?.blockedUserIds)?u.raw_profile.blockedUserIds.filter(idOk):[];
async function tx(pool,fn){const db=await pool.connect();try{await db.query('BEGIN');const r=await fn(db);await db.query('COMMIT');return r;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}}
async function actor(db,uid){const {rows:[u]}=await db.query("SELECT id,gender,raw_profile,premium_until FROM sb78.users WHERE id=$1 AND status='active' AND raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb",[uid]);if(!u)throw fail('DENIED',403);return u;}
async function catalog(db,kind,id,archiveUid=null){if(!kinds.includes(kind)||!idOk(id))throw fail('INVALID');const {rows:[r]}=await db.query("SELECT c.* FROM sb78.city_public_catalog c WHERE c.kind=$1 AND c.id=$2 AND (c.city='spb' OR c.kind='event') AND ((c.published AND NOT c.archived) OR (c.kind='event' AND c.archived AND c.card->>'eventStatus' IN ('cancelled','completed') AND EXISTS(SELECT 1 FROM sb78.city_meetings m JOIN sb78.city_meeting_members x ON x.meeting_id=m.id AND x.user_id=$3 AND x.joined WHERE m.kind='event' AND m.catalog_id=c.id AND ((c.card->>'eventStatus'='cancelled' AND m.status='cancelled') OR (c.card->>'eventStatus'='completed' AND m.starts_at=c.starts_at))))) FOR SHARE",[kind,id,archiveUid]);if(!r)throw fail('NOT_FOUND',404);return r;}
function archived(r,at){return r.status!=='open'||Date.parse(r.starts_at)+(r.kind==='event'?6:24)*3600000<=at;}
async function row(db,id,u){
 if(!idOk(id))throw fail('INVALID');
 const {rows:[key]}=await db.query('SELECT kind,catalog_id FROM sb78.city_meetings WHERE id=$1',[id]);if(!key)throw fail('NOT_FOUND',404);
 const c=await catalog(db,key.kind,key.catalog_id,u.id);
 const {rows:[r]}=await db.query('SELECT * FROM sb78.city_meetings WHERE id=$1 FOR UPDATE',[id]);if(!r)throw fail('NOT_FOUND',404);
 if(r.kind==='event'&&Date.parse(c.starts_at)!==Date.parse(r.starts_at))throw fail('CONFLICT',409);
 if(r.owner_user_id&&r.owner_user_id!==u.id){const o=await actor(db,r.owner_user_id);if(blocked(u).includes(o.id)||blocked(o).includes(u.id))throw fail('DENIED',403);}
 return r;
}
function formatView(r,uid,at,m){
 return {...r.details,...(r.city?{city:r.city}:{}),id:r.id,kind:r.kind,catalogId:r.catalog_id,title:r.title,startsAt:new Date(r.starts_at).getTime(),capacity:r.capacity,count:m.count,joined:m.joined,owner:r.owner_user_id===uid,archived:archived(r,at),status:r.status};
}
async function views(db,rows,uid,at,user=null){
 if(!rows.length)return [];
 const ids=rows.map(r=>r.id);
 const {rows:counts}=await db.query("SELECT meeting_id,count(*) FILTER(WHERE joined)::int AS count,COALESCE(bool_or(joined AND user_id=$2),false) AS joined FROM sb78.city_meeting_members WHERE meeting_id=ANY($1::varchar[]) GROUP BY meeting_id",[ids,uid]);
 const members=new Map(counts.map(r=>[r.meeting_id,r]));
 let unreadCounts=new Map();
 if(user){
  const {rows:unreadRows}=await db.query("SELECT m.meeting_id,count(*)::int AS n FROM sb78.city_meeting_messages m JOIN sb78.city_meeting_members x ON x.meeting_id=m.meeting_id AND x.user_id=$2 AND x.joined JOIN sb78.users s ON s.id=m.sender_user_id WHERE m.meeting_id=ANY($1::varchar[]) AND NOT m.moderation_hidden AND m.message_seq>x.last_read_seq AND s.id<>$2 AND s.status='active' AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? $2,false) AND NOT (s.id=ANY($3::varchar[])) GROUP BY m.meeting_id",[ids,uid,blocked(user)]);
  unreadCounts=new Map(unreadRows.map(r=>[r.meeting_id,r.n]));
 }
 return rows.map(r=>({...formatView(r,uid,at,members.get(r.id)??{count:0,joined:false}),...(user?{unreadCount:unreadCounts.get(r.id)??0}:{})}));
}
async function view(db,r,uid,at){
 const result=(await views(db,[r],uid,at))[0];
 if(r.kind!=='event')return result;
 const u=await actor(db,uid);
 const {rows}=await db.query("SELECT s.id,s.display_name,s.raw_profile->>'avatarAssetId' AS avatar FROM sb78.city_meeting_members m JOIN sb78.users s ON s.id=m.user_id JOIN sb78.public_dissemination_consents c ON c.user_id=s.id AND c.active AND c.version=$4 AND c.groups ? 'identity' WHERE m.meeting_id=$1 AND m.joined AND s.status='active' AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? $2,false) AND NOT (s.id=ANY($3::varchar[])) ORDER BY s.id LIMIT 100",[r.id,uid,blocked(u),PUBLIC_DISSEMINATION_VERSION]);
 return {...result,participants:rows.map(p=>({id:p.id,name:(p.display_name||'Спортсмен').slice(0,180),avatarAssetId:typeof p.avatar==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.avatar)?p.avatar:null}))};
}
async function requireJoined(db,id,uid){if(!(await db.query('SELECT 1 FROM sb78.city_meeting_members WHERE meeting_id=$1 AND user_id=$2 AND joined',[id,uid])).rowCount)throw fail('DENIED',403);}
async function unread(db,r,u){
 const {rows:[q]}=await db.query("SELECT count(*)::int AS n FROM sb78.city_meeting_messages m JOIN sb78.city_meeting_members x ON x.meeting_id=m.meeting_id AND x.user_id=$2 AND x.joined JOIN sb78.users s ON s.id=m.sender_user_id WHERE m.meeting_id=$1 AND NOT m.moderation_hidden AND m.message_seq>x.last_read_seq AND s.id<>$2 AND s.status='active' AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? $2,false) AND NOT (s.id=ANY($3::varchar[]))",[r.id,u.id,blocked(u)]);
 return q.n;
}
async function change(db,r,uid,joined,at){
 const old=await view(db,r,uid,at);if(old.joined===joined)return old;
 if(!joined&&r.owner_user_id===uid)throw fail('DENIED',403);
 if(joined&&(r.status!=='open'||Date.parse(r.starts_at)<=at))throw fail('CLOSED',409);
 if(joined&&old.count>=r.capacity)throw fail('FULL',409);
 await db.query('INSERT INTO sb78.city_meeting_members(meeting_id,user_id,joined,last_read_seq) VALUES($1::varchar,$2::varchar,$3,COALESCE((SELECT max(message_seq) FROM sb78.city_meeting_messages WHERE meeting_id=$1::varchar),0)) ON CONFLICT(meeting_id,user_id) DO UPDATE SET joined=EXCLUDED.joined,last_read_seq=GREATEST(sb78.city_meeting_members.last_read_seq,EXCLUDED.last_read_seq)',[r.id,uid,joined]);return view(db,r,uid,at);
}
export function createRussianCityMeetings({pool,now=Date.now}={}){
 return Object.freeze({
 async archive(uid){
  return tx(pool,async db=>{const u=await actor(db,uid),at=now();
   const {rows}=await db.query("SELECT m.*,c.city AS city FROM sb78.city_meetings m JOIN sb78.city_meeting_members x ON x.meeting_id=m.id AND x.user_id=$1 AND x.joined JOIN sb78.city_public_catalog c ON c.kind=m.kind AND c.id=m.catalog_id LEFT JOIN sb78.users o ON o.id=m.owner_user_id WHERE (c.city='spb' OR c.kind='event') AND ((c.published AND NOT c.archived) OR (m.kind='event' AND c.archived AND ((m.status='cancelled' AND c.card->>'eventStatus'='cancelled') OR c.card->>'eventStatus'='completed'))) AND (m.status<>'open' OR m.starts_at + CASE WHEN m.kind='event' THEN interval '6 hours' ELSE interval '24 hours' END <= $2) AND ((m.kind='event' AND c.starts_at=m.starts_at) OR (m.kind<>'event' AND o.status='active' AND o.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(o.raw_profile->'blockedUserIds' ? $1,false) AND NOT (o.id=ANY($3::varchar[])))) ORDER BY m.starts_at DESC,m.id DESC LIMIT 101",[uid,new Date(at),blocked(u)]);
   return {meetings:await views(db,rows.slice(0,100),uid,at),hasMore:rows.length>100};
  });
 },
 async inbox(uid){
  return tx(pool,async db=>{const u=await actor(db,uid),at=now();
   const {rows}=await db.query("SELECT m.*,c.city AS city FROM sb78.city_meetings m JOIN sb78.city_meeting_members x ON x.meeting_id=m.id AND x.user_id=$1 AND x.joined JOIN sb78.city_public_catalog c ON c.kind=m.kind AND c.id=m.catalog_id LEFT JOIN sb78.users o ON o.id=m.owner_user_id WHERE (c.city='spb' OR c.kind='event') AND c.published AND NOT c.archived AND (m.status='open' AND m.starts_at + CASE WHEN m.kind='event' THEN interval '6 hours' ELSE interval '24 hours' END > $2) AND ((m.kind='event' AND c.starts_at=m.starts_at) OR (m.kind<>'event' AND o.status='active' AND o.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(o.raw_profile->'blockedUserIds' ? $1,false) AND NOT (o.id=ANY($3::varchar[])))) ORDER BY m.starts_at,m.id LIMIT 101",[uid,new Date(at),blocked(u)]);
   return {meetings:await views(db,rows.slice(0,100),uid,at,u),hasMore:rows.length>100};
  });
 },
 async list(uid,{kind,catalogId}={}){
  return tx(pool,async db=>{const u=await actor(db,uid),c=await catalog(db,kind,catalogId,u.id),at=now();
   if(kind==='event'){const {rows:[r]}=await db.query('SELECT * FROM sb78.city_meetings WHERE id=$1',['fan_'+hash(c.id)]);if(r&&Date.parse(r.starts_at)!==Date.parse(c.starts_at))throw fail('CONFLICT',409);return {meetings:r?[await view(db,{...r,city:c.city},uid,at)]:[],canAttend:c.published&&!c.archived&&Date.parse(c.starts_at)>at&&Date.parse(c.starts_at)<=at+30*86400000};}
   const {rows}=await db.query("SELECT m.* FROM sb78.city_meetings m JOIN sb78.users o ON o.id=m.owner_user_id WHERE m.kind=$1 AND m.catalog_id=$2 AND o.status='active' AND o.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(o.raw_profile->'blockedUserIds' ? $3,false) AND NOT (o.id=ANY($4::varchar[])) AND ((m.status='open' AND m.starts_at>$5) OR EXISTS(SELECT 1 FROM sb78.city_meeting_members x WHERE x.meeting_id=m.id AND x.user_id=$3 AND x.joined)) ORDER BY m.starts_at,m.id LIMIT 100",[kind,catalogId,uid,blocked(u),new Date(at)]);
   return {meetings:await views(db,rows,uid,at),canAttend:false};
  });
 },
 async create(uid,b={}){
  if(!['destination','rink'].includes(b.kind)||!idOk(b.catalogId)||!idOk(b.requestId)||b.requestId.length<8)throw fail('INVALID');
  const date=field(b.date,10,10),time=field(b.time,5,5),start=Date.parse(date+'T'+time+':00+03:00'),capacity=b.capacity,gender=b.participantGender??'any';
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!Number.isFinite(start)||new Date(start+3*3600000).toISOString().slice(0,10)!==date||!Number.isInteger(capacity)||capacity<2||capacity>30||!['any','male','female'].includes(gender))throw fail('INVALID');
  const title=field(b.title,120,3),details={meetingPoint:field(b.meetingPoint,300,5),description:field(b.description??'',2000),transport:field(b.transport,300,3),costs:field(b.costs,300,3)},id='out_'+hash(uid+':'+b.requestId),fingerprint=hash(JSON.stringify([b.kind,b.catalogId,title,start,capacity,gender,details]));
  return tx(pool,async db=>{const u=await actor(db,uid);await catalog(db,b.kind,b.catalogId);await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['city-create:'+uid]);
   const {rows:[old]}=await db.query('SELECT * FROM sb78.city_meetings WHERE id=$1',[id]);if(old){if(old.fingerprint!==fingerprint)throw fail('CONFLICT',409);return {meeting:await view(db,old,uid,now())};}
   const at=now();if(start<=at||start>at+366*86400000)throw fail('INVALID');if(!hasPremiumAccess({premiumUntil:u.premium_until},at))throw fail('PREMIUM_REQUIRED',403);
   const {rows:[q]}=await db.query("SELECT count(*)::int AS n FROM sb78.city_meetings WHERE owner_user_id=$1 AND (created_at AT TIME ZONE 'Europe/Moscow')::date=$2::date",[uid,new Date(at+3*3600000).toISOString().slice(0,10)]);if(q.n>=5)throw fail('LIMIT',429);
   const {rows:[r]}=await db.query('INSERT INTO sb78.city_meetings(id,kind,catalog_id,owner_user_id,title,starts_at,capacity,gender_filter,details,fingerprint,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11) RETURNING *',[id,b.kind,b.catalogId,uid,title,new Date(start),capacity,gender,JSON.stringify(details),fingerprint,new Date(at)]);
   await db.query('INSERT INTO sb78.city_meeting_members(meeting_id,user_id) VALUES($1,$2)',[id,uid]);return {meeting:await view(db,r,uid,at)};
  });
 },
 async attend(uid,{catalogId,joined}={}){
  if(typeof joined!=='boolean')throw fail('INVALID');
  return tx(pool,async db=>{await actor(db,uid);const c=await catalog(db,'event',catalogId),at=now(),id='fan_'+hash(c.id);
   if(joined&&Date.parse(c.starts_at)>at&&Date.parse(c.starts_at)<=at+30*86400000)await db.query("INSERT INTO sb78.city_meetings(id,kind,catalog_id,title,starts_at,capacity) VALUES($1,'event',$2,$3,$4,100) ON CONFLICT DO NOTHING",[id,c.id,c.card.title,c.starts_at]);
   const {rows:[r]}=await db.query('SELECT * FROM sb78.city_meetings WHERE id=$1 FOR UPDATE',[id]);if(!r){if(!joined)return {meeting:null};throw fail('CLOSED',409);}if(Date.parse(r.starts_at)!==Date.parse(c.starts_at))throw fail('CONFLICT',409);
   return {meeting:await change(db,{...r,city:c.city},uid,joined,at)};
  });
 },
 async membership(uid,{meetingId,joined}={}){
  if(typeof joined!=='boolean')throw fail('INVALID');return tx(pool,async db=>{const u=await actor(db,uid),r=await row(db,meetingId,u);if(r.kind==='event')throw fail('INVALID');
   if(joined&&r.gender_filter!=='any'&&r.owner_user_id!==uid&&(u.gender!==r.gender_filter||u.raw_profile?.genderSet!==true))throw fail('DENIED',403);
   return {meeting:await change(db,r,uid,joined,now())};
  });
 },
 async cancel(uid,{meetingId}={}){return tx(pool,async db=>{const u=await actor(db,uid),r=await row(db,meetingId,u);if(r.owner_user_id!==uid)throw fail('DENIED',403);const {rows:[x]}=await db.query("UPDATE sb78.city_meetings SET status='cancelled' WHERE id=$1 RETURNING *",[r.id]);return {meeting:await view(db,x,uid,now())};});},
 async report(uid,input={}){
  const {meetingId,messageId,reason}=input||{},details=input?.details??'';
  if(!idOk(meetingId)||!idOk(messageId)||!['unsafe','harassment','spam','fake','other'].includes(reason)||typeof details!=='string'||details.trim().length>800||Object.keys(input||{}).some(k=>!['meetingId','messageId','reason','details'].includes(k)))throw fail('INVALID');
  return tx(pool,async db=>{await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['reporter:'+uid]);const u=await actor(db,uid),r=await row(db,meetingId,u);await requireJoined(db,r.id,uid);
   const {rows:[m]}=await db.query("SELECT m.id,m.sender_user_id,m.content,m.created_at FROM sb78.city_meeting_messages m JOIN sb78.users s ON s.id=m.sender_user_id WHERE m.meeting_id=$1 AND m.id=$2 AND NOT m.moderation_hidden AND s.id<>$3 AND s.status='active' AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? $3,false) AND NOT (s.id=ANY($4::varchar[]))",[r.id,messageId,uid,blocked(u)]);
   if(!m)throw fail('REPORT_DENIED',403);
   const at=now(),day=new Date(at).toISOString().slice(0,10),id=hash(JSON.stringify(['city-report',uid,m.id,day]));
   const existing=await db.query('SELECT id FROM sb78.chat_reports WHERE id=$1',[id]);if(existing.rowCount)return {ok:true,reportId:id};
   const {rows:[q]}=await db.query('SELECT count(*)::int AS count FROM sb78.chat_reports WHERE reporter_user_id=$1 AND created_at >= $2',[uid,new Date(day+'T00:00:00.000Z')]);if(q.count>=10)throw fail('REPORT_LIMIT',429);
   const excerpt=[{senderId:m.sender_user_id,text:m.content.slice(0,1000),createdAt:new Date(m.created_at).toISOString(),deletedAt:null}];
   await db.query("INSERT INTO sb78.chat_reports(id,reporter_user_id,target_user_id,source,city_meeting_id,city_message_id,reason,details,excerpt,created_at,updated_at) VALUES($1,$2,$3,'city',$4,$5,$6,$7,$8::jsonb,$9,$9)",[id,uid,m.sender_user_id,r.id,m.id,reason,details.trim(),JSON.stringify(excerpt),new Date(at)]);
   return {ok:true,reportId:id};
  });
 },
 async read(uid,{meetingId,messageId}={}){
  if(!idOk(messageId))throw fail('INVALID');
  return tx(pool,async db=>{const u=await actor(db,uid),r=await row(db,meetingId,u);await requireJoined(db,r.id,uid);
   const {rows:[m]}=await db.query("SELECT m.message_seq FROM sb78.city_meeting_messages m JOIN sb78.users s ON s.id=m.sender_user_id WHERE m.meeting_id=$1 AND m.id=$2 AND NOT m.moderation_hidden AND s.status='active' AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? $3,false) AND NOT (s.id=ANY($4::varchar[]))",[r.id,messageId,uid,blocked(u)]);
   if(!m)throw fail('NOT_FOUND',404);
   await db.query("UPDATE sb78.city_meeting_members SET last_read_seq=GREATEST(last_read_seq,$3::bigint) WHERE meeting_id=$1 AND user_id=$2 AND joined",[r.id,uid,m.message_seq]);
   return {meetingId:r.id,unreadCount:await unread(db,r,u)};
  });
 },
 async history(uid,{meetingId,cursor=null}={}){
  if(cursor!==null&&(!cursor||!idOk(cursor.id)||typeof cursor.at!=='string'||!Number.isFinite(Date.parse(cursor.at))))throw fail('INVALID');
  return tx(pool,async db=>{const u=await actor(db,uid),r=await row(db,meetingId,u);await requireJoined(db,r.id,uid);
   if(cursor&&!(await db.query("SELECT 1 FROM sb78.city_meeting_messages WHERE meeting_id=$1 AND id=$2 AND date_trunc('milliseconds',created_at)=date_trunc('milliseconds',$3::timestamptz)",[r.id,cursor.id,cursor.at])).rowCount)throw fail('INVALID');
   const {rows}=await db.query("SELECT m.* FROM sb78.city_meeting_messages m JOIN sb78.users s ON s.id=m.sender_user_id WHERE m.meeting_id=$1 AND NOT m.moderation_hidden AND s.status='active' AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? $2,false) AND NOT (s.id=ANY($3::varchar[])) AND ($4::timestamptz IS NULL OR (m.created_at,m.id)<(SELECT created_at,id FROM sb78.city_meeting_messages WHERE meeting_id=$1 AND id=$5::varchar)) ORDER BY m.created_at DESC,m.id DESC LIMIT 51",[r.id,uid,blocked(u),cursor?.at??null,cursor?.id??null]);
   const page=rows.slice(0,50),last=page.at(-1);return {archived:archived(r,now()),readThroughId:page.reduce((latest,m)=>!latest||BigInt(m.message_seq)>BigInt(latest.message_seq)?m:latest,null)?.id??null,messages:page.reverse().map(m=>({id:m.id,text:m.content,createdAt:new Date(m.created_at).toISOString(),mine:m.sender_user_id===uid})),nextCursor:rows.length>50?{id:last.id,at:new Date(last.created_at).toISOString()}:null};
  });
 },
 async send(uid,{meetingId,requestId,text}={}){
  if(!idOk(requestId)||requestId.length<8)throw fail('INVALID');const content=field(text,2000,1);
  return tx(pool,async db=>{const u=await actor(db,uid),r=await row(db,meetingId,u);await requireJoined(db,r.id,uid);
   const id='cm_'+hash(r.id+':'+uid+':'+requestId),{rows:[old]}=await db.query('SELECT * FROM sb78.city_meeting_messages WHERE id=$1',[id]);if(old){if(old.content!==content)throw fail('CONFLICT',409);if(old.moderation_hidden)throw fail('MESSAGE_HIDDEN',409);return {message:{id:old.id,text:old.content,createdAt:new Date(old.created_at).toISOString(),mine:true}};}
   const at=now();if(archived(r,at))throw fail('CLOSED',409);await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['city-send:'+uid]);
   const {rows:[q]}=await db.query('SELECT count(*)::int AS n FROM sb78.city_meeting_messages WHERE sender_user_id=$1 AND created_at>$2',[uid,new Date(at-60000)]);if(q.n>=10)throw fail('LIMIT',429);
   const {rows:[m]}=await db.query('INSERT INTO sb78.city_meeting_messages(id,meeting_id,sender_user_id,content,created_at) VALUES($1,$2,$3,$4,$5) RETURNING *',[id,r.id,uid,content,new Date(at)]);
   await db.query("INSERT INTO sb78.push_outbox(id,recipient_user_id,city_message_id,kind) SELECT 'citypush_'||md5($1::varchar||':'||x.user_id),x.user_id,$1::varchar,'city_message' FROM sb78.city_meeting_members x JOIN sb78.users u ON u.id=x.user_id WHERE x.meeting_id=$2::varchar AND x.joined AND x.user_id<>$3::varchar AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(u.raw_profile->'blockedUserIds' ? $3::varchar,false) AND NOT (u.id=ANY($4::varchar[])) ON CONFLICT DO NOTHING",[m.id,r.id,uid,blocked(u)]);
   return {message:{id:m.id,text:m.content,createdAt:new Date(m.created_at).toISOString(),mine:true}};
  });
 }
 });
}
