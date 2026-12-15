import {createHash} from 'node:crypto';
// Discovery only: the catalogue is authoritative; never send imported history.
const eligible=`SELECT u.id AS user_id,u.raw_profile,c.starts_at
 FROM sb78.city_public_catalog c JOIN sb78.users u ON u.raw_profile->>'cityId'=c.city
 WHERE c.kind='event' AND c.id=$1 AND c.city='spb' AND c.published AND NOT c.archived
 AND c.starts_at>$2::timestamptz AND c.starts_at<=$2::timestamptz+interval '30 days'
 AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
 AND jsonb_typeof(u.raw_profile->'sports')='array'
 AND u.raw_profile->'sports' ? (CASE c.card->>'sport' WHEN 'Медиафутбол' THEN 'Футбол' WHEN 'Медиабаскетбол' THEN 'Баскетбол' ELSE c.card->>'sport' END)
 AND u.raw_profile->'notificationSettings'->'events' IS DISTINCT FROM 'false'::jsonb
 AND EXISTS(SELECT 1 FROM sb78.push_devices d WHERE d.user_id=u.id AND d.revoked_at IS NULL AND d.platform IN ('android','web'))
 AND NOT EXISTS(SELECT 1 FROM sb78.city_meetings m JOIN sb78.city_meeting_members x ON x.meeting_id=m.id AND x.joined AND x.user_id=u.id WHERE m.kind='event' AND m.catalog_id=c.id)
 AND ($3::varchar IS NULL OR u.id=$3)`;
export async function cityEventPushRecipient(db,eventId,recipient,now){
 return (await db.query(eligible,[eventId,new Date(now),recipient])).rows[0];
}
export async function enqueueCityEventPush(db,eventId,now){
 await db.query("SELECT pg_advisory_xact_lock(hashtext('city-event-discovery-push'))");
 const {rows}=await db.query(eligible+` AND (SELECT count(*) FROM sb78.push_outbox q WHERE q.recipient_user_id=u.id AND q.kind='event_new' AND q.created_at>clock_timestamp()-interval '1 day' AND q.status IN ('pending','processing','sent'))<2
 ORDER BY (SELECT max(q.created_at) FROM sb78.push_outbox q WHERE q.recipient_user_id=u.id AND q.kind='event_new') NULLS FIRST,u.id LIMIT 100`,[eventId,new Date(now),null]);
 for(const row of rows){
  const id='push_'+createHash('sha256').update(JSON.stringify(['event_new',eventId,row.user_id])).digest('hex');
  await db.query("INSERT INTO sb78.push_outbox(id,recipient_user_id,event_catalog_kind,event_catalog_id,kind) VALUES($1,$2,'event',$3,'event_new') ON CONFLICT DO NOTHING",[id,row.user_id,eventId]);
 }
}

export async function enqueueCityEventChange(db,eventId,revision,kind){
 if(!['event_changed','event_cancelled'].includes(kind))throw Error('Invalid event change');
 await db.query(`INSERT INTO sb78.push_outbox(id,recipient_user_id,event_catalog_kind,event_catalog_id,event_revision,kind)
 SELECT 'push_'||gen_random_uuid()::text,x.user_id,'event',m.catalog_id,$2,$3
 FROM sb78.city_meetings m JOIN sb78.city_meeting_members x ON x.meeting_id=m.id AND x.joined
 JOIN sb78.users u ON u.id=x.user_id
 WHERE m.kind='event' AND m.catalog_id=$1 AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
 ON CONFLICT DO NOTHING`,[eventId,revision,kind]);
}
export async function cityEventChangeRecipient(db,job,now){
 return (await db.query(`SELECT u.raw_profile,c.starts_at
 FROM sb78.city_public_catalog c JOIN sb78.city_meetings m ON m.kind=c.kind AND m.catalog_id=c.id
 JOIN sb78.city_meeting_members x ON x.meeting_id=m.id AND x.user_id=$2 AND x.joined
 JOIN sb78.users u ON u.id=x.user_id
 WHERE c.kind='event' AND c.id=$1 AND COALESCE(c.event_schedule_revision,c.revision)=$3 AND m.starts_at=c.starts_at
 AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
 AND (($4='event_changed' AND c.published AND NOT c.archived AND m.status='open' AND c.starts_at>$5)
 OR ($4='event_cancelled' AND c.archived AND NOT c.published AND c.card->>'eventStatus'='cancelled' AND m.status='cancelled'))`,[job.event_catalog_id,job.recipient_user_id,job.event_revision,job.kind,new Date(now)])).rows[0];
}
