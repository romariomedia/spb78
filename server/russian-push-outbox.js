import {MATCH_NOTIFICATION_COPY} from '../shared/meeting-safety.js';
import {boxPushRecipient} from './russian-box-notifications.js';
import {randomUUID} from 'node:crypto';
import {cityEventPushRecipient,cityEventChangeRecipient} from './russian-city-event-push.js';
import {trainingPushRecipient,trainingChangeRecipient} from './russian-training-push.js';
import {cleanSettings,isQuiet} from './notification-policy.js';
export function createRussianPushOutbox({pool,deliver,now=Date.now}){
 if(typeof deliver!=='function')throw Error('Push delivery adapter required');
 async function finish(job,status,delay=0){
  await pool.query("UPDATE sb78.push_outbox SET status=$3,next_attempt_at=clock_timestamp()+($4::int * interval '1 second'),lease_until=NULL,lease_token=NULL WHERE id=$1 AND lease_token=$2 AND status='processing'",[job.id,job.lease_token,status,delay]);
 }
 async function expire(){
  await pool.query(`WITH due AS (SELECT id FROM sb78.push_outbox WHERE status IN ('pending','processing') AND expires_at<=clock_timestamp() AND (lease_until IS NULL OR lease_until<=clock_timestamp()) ORDER BY expires_at,id LIMIT 200 FOR UPDATE SKIP LOCKED)
    UPDATE sb78.push_outbox q SET status='skipped',lease_until=NULL,lease_token=NULL FROM due WHERE q.id=due.id`);
 }
 async function runClaim(){
  const {rows}=await pool.query(`WITH candidate AS (
   SELECT id FROM sb78.push_outbox WHERE expires_at>clock_timestamp() AND next_attempt_at<=clock_timestamp()
   AND (status='pending' OR (status='processing' AND lease_until<=clock_timestamp()))
   ORDER BY next_attempt_at,id LIMIT 1 FOR UPDATE SKIP LOCKED
  ) UPDATE sb78.push_outbox q SET status='processing',lease_token=$1,lease_until=clock_timestamp()+interval '2 minutes'
   FROM candidate WHERE q.id=candidate.id RETURNING q.*`,[randomUUID()]);
  const job=rows[0];if(!job)return false;
  const friend=job.kind==='friend_request'||job.kind==='friend_accepted';
  try{
   const eventChange=job.kind==='event_changed'||job.kind==='event_cancelled',cityEvent=job.kind==='event_new',discovery=job.kind==='training_new',change=job.kind==='training_changed'||job.kind==='training_cancelled';
   const box=job.kind==='box_reward';
   const eligible=box?[await boxPushRecipient(pool,job,now())].filter(Boolean):eventChange?[await cityEventChangeRecipient(pool,job,now())].filter(Boolean):cityEvent?[await cityEventPushRecipient(pool,job.event_catalog_id,job.recipient_user_id,now())].filter(Boolean):change?[await trainingChangeRecipient(pool,job,now())].filter(Boolean):discovery?[await trainingPushRecipient(pool,job.training_id,job.recipient_user_id,now())].filter(Boolean):(await pool.query(job.kind==='training_message'?`SELECT u.raw_profile,t.id AS training_id FROM sb78.chat_messages m
    JOIN sb78.chats c ON c.id=m.chat_id AND c.kind='group'
    JOIN sb78.trainings t ON t.id=c.training_id AND t.status='active' AND c.id='training_'||t.id
    JOIN sb78.chat_members x ON x.chat_id=c.id AND x.user_id=$2 AND x.left_at IS NULL
    JOIN sb78.chat_members y ON y.chat_id=c.id AND y.user_id=m.sender_user_id AND y.left_at IS NULL
    JOIN sb78.training_members tx ON tx.training_id=t.id AND tx.user_id=x.user_id AND tx.status='joined'
    JOIN sb78.training_members ty ON ty.training_id=t.id AND ty.user_id=y.user_id AND ty.status='joined'
    JOIN sb78.users u ON u.id=x.user_id JOIN sb78.users s ON s.id=y.user_id
    WHERE m.id=$1 AND m.deleted_at IS NULL AND NOT m.moderation_hidden AND s.id<>u.id AND m.message_seq>x.training_last_read_seq
    AND u.status='active' AND s.status='active'
    AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
    AND NOT COALESCE(u.raw_profile->'blockedUserIds' ? s.id,false) AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? u.id,false)`:job.kind==='city_message'?`SELECT u.raw_profile,m.meeting_id FROM sb78.city_meeting_messages m
    JOIN sb78.city_meetings g ON g.id=m.meeting_id
    JOIN sb78.city_public_catalog c ON c.kind=g.kind AND c.id=g.catalog_id
    JOIN sb78.city_meeting_members x ON x.meeting_id=g.id AND x.user_id=$2 AND x.joined
    JOIN sb78.city_meeting_members y ON y.meeting_id=g.id AND y.user_id=m.sender_user_id AND y.joined
    JOIN sb78.users u ON u.id=x.user_id JOIN sb78.users s ON s.id=y.user_id
    LEFT JOIN sb78.users o ON o.id=g.owner_user_id
    WHERE m.id=$1 AND NOT m.moderation_hidden AND s.id<>u.id AND m.message_seq>x.last_read_seq AND g.status='open'
    AND g.starts_at + CASE WHEN g.kind='event' THEN interval '6 hours' ELSE interval '24 hours' END > $3::timestamptz
    AND (c.city='spb' OR c.kind='event') AND c.published AND NOT c.archived
    AND (g.kind='event' AND c.starts_at=g.starts_at OR g.kind<>'event' AND o.status='active' AND o.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(o.raw_profile->'blockedUserIds' ? u.id,false) AND NOT COALESCE(u.raw_profile->'blockedUserIds' ? o.id,false))
    AND u.status='active' AND s.status='active'
    AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
    AND NOT COALESCE(u.raw_profile->'blockedUserIds' ? s.id,false) AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? u.id,false)`:job.kind==='trainer_booking'? `SELECT u.raw_profile,e.status AS booking_status FROM sb78.trainer_booking_events e
    JOIN sb78.trainer_bookings b ON b.id=e.booking_id AND b.version=e.booking_version AND b.status=e.status
    JOIN sb78.users u ON u.id=e.recipient_user_id JOIN sb78.users s ON s.id=e.actor_user_id
    WHERE e.id=$1 AND e.recipient_user_id=$2 AND e.read_at IS NULL
    AND ((b.trainer_user_id=u.id AND b.client_user_id=s.id) OR (b.trainer_user_id=s.id AND b.client_user_id=u.id))
    AND u.status='active' AND s.status='active'
    AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
    AND NOT COALESCE((u.raw_profile->'blockedUserIds') ? s.id,false)
    AND NOT COALESCE((s.raw_profile->'blockedUserIds') ? u.id,false)`:friend?`SELECT u.raw_profile FROM sb78.notifications n
    JOIN sb78.friend_requests f ON f.id=n.request_id
    JOIN sb78.users u ON u.id=n.recipient_user_id JOIN sb78.users s ON s.id=n.actor_user_id
    WHERE n.id=$1 AND n.recipient_user_id=$2 AND n.read_at IS NULL AND s.id<>u.id
    AND ((n.kind='friend_request' AND f.status='pending' AND f.from_user_id=s.id AND f.to_user_id=u.id)
      OR (n.kind='friend_accepted' AND f.status='accepted' AND f.from_user_id=u.id AND f.to_user_id=s.id
      AND EXISTS(SELECT 1 FROM sb78.friendships WHERE user_id=u.id AND friend_user_id=s.id)
      AND EXISTS(SELECT 1 FROM sb78.friendships WHERE user_id=s.id AND friend_user_id=u.id)))
    AND u.status='active' AND s.status='active'
    AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
    AND NOT COALESCE(u.raw_profile->'blockedUserIds' ? s.id,false) AND NOT COALESCE(s.raw_profile->'blockedUserIds' ? u.id,false)`:job.kind==='match'?`SELECT u.raw_profile FROM sb78.notifications n
    JOIN sb78.users u ON u.id=n.recipient_user_id JOIN sb78.users s ON s.id=n.actor_user_id
    JOIN sb78.match_pairs p ON p.version=n.match_version AND p.active
    WHERE n.id=$1 AND n.recipient_user_id=$2 AND n.kind='match' AND n.read_at IS NULL
    AND ((p.first_user_id=u.id AND p.second_user_id=s.id) OR (p.first_user_id=s.id AND p.second_user_id=u.id))
    AND u.status='active' AND s.status='active'
    AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
    AND NOT COALESCE((u.raw_profile->'blockedUserIds') ? s.id,false)
    AND NOT COALESCE((s.raw_profile->'blockedUserIds') ? u.id,false)`:`SELECT u.raw_profile,m.chat_id FROM sb78.chat_messages m
    JOIN sb78.users u ON u.id=$2 JOIN sb78.users s ON s.id=m.sender_user_id
    LEFT JOIN sb78.friendships f ON f.user_id=u.id AND f.friend_user_id=s.id
    LEFT JOIN sb78.friendships g ON g.user_id=s.id AND g.friend_user_id=u.id
    WHERE ((f.user_id IS NOT NULL AND g.user_id IS NOT NULL) OR EXISTS(SELECT 1 FROM sb78.match_pairs p WHERE p.active AND ((p.first_user_id=u.id AND p.second_user_id=s.id) OR (p.first_user_id=s.id AND p.second_user_id=u.id))) OR EXISTS(SELECT 1 FROM sb78.trainer_bookings b WHERE b.status='accepted' AND b.chat_id=m.chat_id AND ((b.trainer_user_id=u.id AND b.client_user_id=s.id) OR (b.trainer_user_id=s.id AND b.client_user_id=u.id)))) AND m.id=$1 AND m.deleted_at IS NULL AND NOT(m.source_payload ? 'readAt')
    AND u.status='active' AND s.status='active'
    AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND s.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
    AND NOT COALESCE((u.raw_profile->'blockedUserIds') ? s.id,false)
    AND NOT COALESCE((s.raw_profile->'blockedUserIds') ? u.id,false)`,job.kind==='city_message'?[job.city_message_id,job.recipient_user_id,new Date(now())]:[job.kind==='trainer_booking'?job.booking_event_id:(job.kind==='match'||friend)?job.notification_id:job.message_id,job.recipient_user_id])).rows;
   if(!eligible.length){await finish(job,'skipped');return true;}
   const profile=eligible[0].raw_profile||{},settings=cleanSettings(profile.notificationSettings);
   if(!(box?settings.rewards:(cityEvent||eventChange)?settings.events:(job.kind==='trainer_booking'||discovery||change)?settings.trainings:(job.kind==='match'||friend)?settings.friends:settings.messages)){await finish(job,'skipped');return true;}
   if(isQuiet(settings,now(),profile.cityId)){await finish(job,'pending',900);return true;}
   if(job.attempts>=5){await finish(job,'failed');return true;}
   const attempt=await pool.query("UPDATE sb78.push_outbox SET attempts=attempts+1 WHERE id=$1 AND lease_token=$2 AND lease_until>clock_timestamp() AND expires_at>clock_timestamp() RETURNING attempts,GREATEST(0,floor(extract(epoch FROM (expires_at-clock_timestamp()))*1000))::bigint AS remaining_ms",[job.id,job.lease_token]);
   if(!attempt.rowCount)return true;
   const accepted=new Set(job.delivered_token_hashes??[]);
   const recordAccepted=async hashes=>{
    if(!Array.isArray(hashes)||hashes.some(h=>typeof h!=='string'||! /^[a-f0-9]{64}$/.test(h)))throw Error('PUSH_RECEIPT_INVALID');
    const next=[...new Set([...accepted,...hashes])];if(next.length>250)throw Error('PUSH_RECEIPT_LIMIT');
    const saved=await pool.query("UPDATE sb78.push_outbox SET delivered_token_hashes=$3::jsonb WHERE id=$1 AND lease_token=$2 AND status='processing' AND lease_until>clock_timestamp() RETURNING id",[job.id,job.lease_token,JSON.stringify(next)]);
    if(!saved.rowCount)throw Error('PUSH_LEASE_LOST');for(const h of next)accepted.add(h);
   };
   const result=await deliver({remainingTtlMs:Number(attempt.rows[0].remaining_ms),acceptedHashes:[...accepted],recordAccepted,eventId:job.id,recipientUserId:job.recipient_user_id,title:'SportBuddy78',message:box?'Обновление вашей награды BOX':job.kind==='event_changed'?'Изменилось время или место события':job.kind==='event_cancelled'?'Спортивное событие отменено':cityEvent?'Новое спортивное событие':job.kind==='training_changed'?'Изменилось время, место или вид спорта тренировки':job.kind==='training_cancelled'?'Тренировка отменена':discovery?'Новая тренировка рядом':job.kind==='trainer_booking'?'Обновление заявки на тренировку':job.kind==='friend_request'?'Новая заявка в друзья':job.kind==='friend_accepted'?'Заявка в друзья принята':job.kind==='match'?MATCH_NOTIFICATION_COPY:(job.kind==='city_message'||job.kind==='training_message')?'Новое сообщение в группе':'Новое сообщение',kind:job.kind,...(box?{rewardId:eligible[0].stock_id,notificationId:'boxn_'+job.box_notification_id,rewardKind:eligible[0].reward_kind}:eventChange?{catalogId:job.event_catalog_id,ttlMs:job.kind==='event_cancelled'?86400000:Math.max(0,Math.min(3600000,Date.parse(eligible[0].starts_at)-now()))}:cityEvent?{catalogId:job.event_catalog_id,ttlMs:Math.max(0,Math.min(3600000,Date.parse(eligible[0].starts_at)-now()))}:change?{trainingId:job.training_id,ttlMs:job.kind==='training_cancelled'?86400000:Math.max(0,Math.min(3600000,Date.parse(eligible[0].starts_at)-now()))}:discovery?{trainingId:job.training_id,ttlMs:Math.max(0,Math.min(3600000,Date.parse(eligible[0].starts_at)-now()))}:job.kind==='trainer_booking'?{bookingEventId:job.booking_event_id,bookingStatus:eligible[0].booking_status}:(job.kind==='match'||friend)?{notificationId:job.notification_id}:job.kind==='city_message'?{meetingId:eligible[0].meeting_id,messageId:job.city_message_id}:job.kind==='training_message'?{trainingId:eligible[0].training_id,messageId:job.message_id}:{messageId:job.message_id,chatId:eligible[0].chat_id})});
   await finish(job,result?.delivered===0?'skipped':'sent');
  }catch{
   await finish(job,job.attempts>=4?'failed':'pending',Math.min(3600,30*2**Math.min(job.attempts,7)));
  }
  return true;
 }
 return Object.freeze({async runOnce(){await expire();return runClaim();},async runBatch(parallelism=2){
  if(!Number.isInteger(parallelism)||parallelism<1||parallelism>4)throw Error('PUSH_PARALLELISM_INVALID');
  await expire();
  const settled=await Promise.allSettled(Array.from({length:parallelism},()=>runClaim()));
  if(settled.some(x=>x.status==='rejected'))throw Error('PUSH_BATCH_FAILED');
  return settled.filter(x=>x.value===true).length;
 }});
}
