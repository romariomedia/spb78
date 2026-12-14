import {createHash,randomUUID} from 'node:crypto';
import {verifiedRussianTrainer} from './russian-trainers.js';
import {PUBLIC_DISSEMINATION_VERSION} from './public-consent.js';
import {COMMERCIAL_LAUNCH_AT} from './business-billing.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const valid=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const idValid=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const versionValid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const text=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const active=u=>u?.status==='active'&&u.raw_profile?.isSuspended!==true;
const view=r=>({id:r.id,version:r.version,trainerId:r.trainer_user_id,clientId:r.client_user_id,trainerName:r.trainer_name,clientName:r.client_name,sport:r.sport,hourlyRate:r.hourly_rate,currency:'RUB',durationMinutes:60,serviceDescription:r.service_description,preferredTime:r.preferred_time,note:r.note,status:r.status,chatId:r.chat_id||'',createdAt:new Date(r.created_at).toISOString(),updatedAt:new Date(r.updated_at).toISOString()});
async function eligible(db,user,at){
 const t=verifiedRussianTrainer(user.raw_profile);
 if(!t)throw fail('SOCIAL_TRAINER_UNAVAILABLE',409);
 const {rows:[consent]}=await db.query('SELECT active,version,groups FROM sb78.public_dissemination_consents WHERE user_id=$1 FOR SHARE',[user.id]);
 if(!consent?.active||consent.version!==PUBLIC_DISSEMINATION_VERSION||!consent.groups?.includes('trainer'))throw fail('SOCIAL_TRAINER_UNAVAILABLE',409);
 const {rows:[settings]}=await db.query("SELECT commercial_enabled FROM sb78.business_listing_settings WHERE id='main' FOR SHARE");
 if(!settings)throw fail('SOCIAL_NOT_CONFIGURED',503);
 const {rows:[e]}=await db.query('SELECT * FROM sb78.trainer_listing_entitlements WHERE trainer_user_id=$1 FOR SHARE',[user.id]);
 const commercial=settings.commercial_enabled&&at>=Date.parse(COMMERCIAL_LAUNCH_AT);
 if(e?.admin_paused||commercial&&![e?.paid_until,e?.complimentary_until,e?.founding_coach_until].some(d=>d&&new Date(d).getTime()>at))throw fail('SOCIAL_TRAINER_UNAVAILABLE',409);
 return {trainer:t,groups:consent.groups};
}
async function event(db,r,actor,at){
 const recipient=actor===r.trainer_user_id?r.client_user_id:r.trainer_user_id;
 const inserted=await db.query('INSERT INTO sb78.trainer_booking_events(id,booking_id,booking_version,recipient_user_id,actor_user_id,status,created_at) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(booking_id,booking_version,status) DO NOTHING RETURNING id',[randomUUID(),r.id,r.version,recipient,actor,r.status,new Date(at)]);
 if(inserted.rowCount)await db.query("INSERT INTO sb78.push_outbox(id,recipient_user_id,booking_event_id,kind) VALUES($1,$2,$3,'trainer_booking') ON CONFLICT DO NOTHING",['push_'+hash(['trainer_booking',inserted.rows[0].id]),recipient,inserted.rows[0].id]);
}
export function createRussianTrainerBookings({pool,now=Date.now}={}){
 if(!pool)throw fail('SOCIAL_NOT_CONFIGURED',503);
 return Object.freeze({
  async mutate(uid,operation,input={}){
   if(!valid(uid)||!['create','accept','reject','cancel'].includes(operation)||!input||typeof input!=='object'||Array.isArray(input))throw fail('SOCIAL_INVALID_INPUT');
   const create=operation==='create';
   if(create?(!valid(input.trainerId)||uid===input.trainerId):(!idValid(input.requestId)||!versionValid(input.version)))throw fail('SOCIAL_INVALID_INPUT');
   const id=create?hash([input.trainerId,uid]):input.requestId,db=await pool.connect();
   try{
    await db.query('BEGIN');
    const before=(await db.query('SELECT trainer_user_id,client_user_id FROM sb78.trainer_bookings WHERE id=$1',[id])).rows[0];
    if(!create&&!before)throw fail('SOCIAL_BOOKING_NOT_FOUND',404);
    const trainerId=create?input.trainerId:before.trainer_user_id,clientId=create?uid:before.client_user_id;
    if(uid!==trainerId&&uid!==clientId)throw fail('SOCIAL_ACCESS_DENIED',403);
    const pair=[trainerId,clientId].sort();
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[JSON.stringify(['friends',...pair])]);
    const users=(await db.query('SELECT id,status,display_name,raw_profile FROM sb78.users WHERE id=ANY($1::varchar[]) ORDER BY id FOR UPDATE',[pair])).rows;
    const t=users.find(u=>u.id===trainerId),c=users.find(u=>u.id===clientId);
    if(!active(uid===trainerId?t:c)||!t||!c)throw fail('SOCIAL_ACCESS_DENIED',403);
    const old=(await db.query('SELECT * FROM sb78.trainer_bookings WHERE id=$1 FOR UPDATE',[id])).rows[0];
    const at=now(),date=new Date(at);
    const checkPair=()=>{
     if(!active(t)||!active(c)||t.raw_profile?.blockedUserIds?.includes?.(clientId)||c.raw_profile?.blockedUserIds?.includes?.(trainerId))throw fail('SOCIAL_ACCESS_DENIED',403);
    };
    let row;
    if(create){
     checkPair();
     const {trainer,groups}=await eligible(db,t,at);
     if(old&&['pending','accepted'].includes(old.status)){await db.query('COMMIT');return {request:view(old)};}
     if(old&&at-new Date(old.updated_at).getTime()<86400000)throw fail('SOCIAL_BOOKING_COOLDOWN',429);
     if(!trainer.hourlyRate||input.hourlyRate!==trainer.hourlyRate)throw fail('SOCIAL_BOOKING_PRICE_CHANGED',409);
     const preferred=text(input.preferredTime,200);
     if(!trainer.sports.includes(input.sport)||!preferred)throw fail('SOCIAL_INVALID_INPUT');
     const values=[id,randomUUID(),trainerId,clientId,input.sport,trainer.hourlyRate,groups.includes('identity')?text(t.display_name,120)||'Тренер':'Тренер',text(c.display_name,120)||'Спортсмен',trainer.serviceDescription,preferred,text(input.note,600),date];
     row=(await db.query("INSERT INTO sb78.trainer_bookings(id,version,trainer_user_id,client_user_id,sport,hourly_rate,trainer_name,client_name,service_description,preferred_time,note,status,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending',$12,$12) ON CONFLICT(id) DO UPDATE SET version=excluded.version,sport=excluded.sport,hourly_rate=excluded.hourly_rate,trainer_name=excluded.trainer_name,client_name=excluded.client_name,service_description=excluded.service_description,preferred_time=excluded.preferred_time,note=excluded.note,status='pending',chat_id=NULL,created_at=excluded.created_at,updated_at=excluded.updated_at RETURNING *",values)).rows[0];
    }else{
     if(operation==='cancel'?uid!==clientId:uid!==trainerId)throw fail('SOCIAL_ACCESS_DENIED',403);
     const status={accept:'accepted',reject:'rejected',cancel:'cancelled'}[operation];
     if(!old||old.version!==input.version)throw fail('SOCIAL_BOOKING_STALE',409);
     if(old.status===status){await db.query('COMMIT');return {request:view(old)};}
     if(old.status!=='pending')throw fail('SOCIAL_BOOKING_STALE',409);
     let chatId=null;
     if(operation==='accept'){
      checkPair();const {trainer}=await eligible(db,t,at);
      if(!trainer.sports.includes(old.sport)||trainer.hourlyRate!==old.hourly_rate)throw fail('SOCIAL_BOOKING_PRICE_CHANGED',409);
      chatId='direct_'+hash(pair);
      await db.query("INSERT INTO sb78.chats(id,kind) VALUES($1,'direct') ON CONFLICT DO NOTHING",[chatId]);
      const chat=(await db.query('SELECT kind FROM sb78.chats WHERE id=$1 FOR UPDATE',[chatId])).rows[0];
      if(chat?.kind!=='direct'||(await db.query('SELECT 1 FROM sb78.chat_members WHERE chat_id=$1 AND NOT(user_id=ANY($2::varchar[]))',[chatId,pair])).rowCount)throw fail('SOCIAL_ACCESS_DENIED',403);
      await db.query('INSERT INTO sb78.chat_members(chat_id,user_id) VALUES($1,$2),($1,$3) ON CONFLICT(chat_id,user_id) DO UPDATE SET left_at=NULL',[chatId,...pair]);
     }
     row=(await db.query('UPDATE sb78.trainer_bookings SET status=$2,chat_id=$3,updated_at=$4 WHERE id=$1 RETURNING *',[id,status,chatId,date])).rows[0];
    }
    await event(db,row,uid,at);
    await db.query('COMMIT');return {request:view(row)};
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  },
  async list(uid,input={}){
   const {role,cursor=null,limit=20}=input||{};
   if(!valid(uid)||!['trainer','client'].includes(role)||cursor!==null&&!idValid(cursor)||!Number.isInteger(limit)||limit<1||limit>50)throw fail('SOCIAL_INVALID_INPUT');
   if(!(await pool.query("SELECT 1 FROM sb78.users WHERE id=$1 AND status='active' AND raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb",[uid])).rowCount)throw fail('SOCIAL_ACCESS_DENIED',403);
   const column=role==='trainer'?'trainer_user_id':'client_user_id';
   const {rows}=await pool.query('SELECT * FROM sb78.trainer_bookings WHERE '+column+'=$1 AND ($2::varchar IS NULL OR id>$2) ORDER BY id LIMIT $3',[uid,cursor,limit+1]);
   const page=rows.slice(0,limit);return {requests:page.map(view),nextCursor:rows.length>limit?page.at(-1).id:null};
  },
  async notifications(uid){
   if(!valid(uid))throw fail('SOCIAL_INVALID_INPUT');
   const {rows}=await pool.query("SELECT e.id,e.booking_id,e.booking_version,e.actor_user_id,e.status,e.created_at,e.read_at FROM sb78.trainer_booking_events e JOIN sb78.users u ON u.id=e.recipient_user_id WHERE e.recipient_user_id=$1 AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb ORDER BY e.created_at DESC,e.id DESC LIMIT 100",[uid]);
   return {notifications:rows.map(r=>({id:r.id,requestId:r.booking_id,version:r.booking_version,actorId:r.actor_user_id,status:r.status,createdAt:r.created_at,readAt:r.read_at}))};
  },
  async readNotification(uid,{notificationId}={}){
   if(!valid(uid)||!versionValid(notificationId))throw fail('SOCIAL_INVALID_INPUT');
   const {rows:[r]}=await pool.query("UPDATE sb78.trainer_booking_events SET read_at=COALESCE(read_at,now()) WHERE id=$1 AND recipient_user_id=$2 AND EXISTS(SELECT 1 FROM sb78.users WHERE id=$2 AND status='active' AND raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb) RETURNING read_at",[notificationId,uid]);
   if(!r)throw fail('SOCIAL_NOTIFICATION_NOT_FOUND',404);
   return {id:notificationId,readAt:r.read_at};
  }
 });
}
