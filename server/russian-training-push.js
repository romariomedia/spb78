import {createHash} from 'node:crypto';
// Same eligibility predicate at enqueue and delivery. Coordinates are existing
// profile data only: never request background GPS or fall back to city center.
const eligible=`WITH candidates AS (
 SELECT u.id AS user_id,u.raw_profile,t.id AS training_id,t.starts_at,
  6371*acos(LEAST(1::double precision,GREATEST(-1::double precision,
  sin(radians(u.latitude::double precision))*sin(radians(t.latitude::double precision))+
  cos(radians(u.latitude::double precision))*cos(radians(t.latitude::double precision))*cos(radians((u.longitude-t.longitude)::double precision))))) AS distance_km
 FROM sb78.trainings t JOIN sb78.users o ON o.id=t.owner_user_id
 JOIN sb78.users u ON u.raw_profile->>'cityId'=t.source_payload->>'cityId'
 WHERE t.id=$1 AND t.organizer_type='user' AND t.status='active' AND t.starts_at>$2
 AND t.sport IS NOT NULL AND t.sport<>'' AND jsonb_typeof(u.raw_profile->'sports')='array' AND u.raw_profile->'sports' ? t.sport
 AND u.id<>o.id AND u.status='active' AND o.status='active'
 AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND o.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
 AND NOT COALESCE(u.raw_profile->'blockedUserIds' ? o.id,false) AND NOT COALESCE(o.raw_profile->'blockedUserIds' ? u.id,false)
 AND u.raw_profile->'hasUsedGeolocation'='true'::jsonb AND u.latitude BETWEEN -90 AND 90 AND u.longitude BETWEEN -180 AND 180
 AND t.latitude BETWEEN -90 AND 90 AND t.longitude BETWEEN -180 AND 180
 AND (t.gender_filter='any' OR (u.gender=t.gender_filter AND u.raw_profile->'genderSet' IS DISTINCT FROM 'false'::jsonb))
 AND u.raw_profile->'notificationSettings'->'trainings' IS DISTINCT FROM 'false'::jsonb
 AND NOT EXISTS(SELECT 1 FROM sb78.training_members m WHERE m.training_id=t.id AND m.user_id=u.id AND m.status='joined')
 AND (SELECT count(*) FROM sb78.training_members m WHERE m.training_id=t.id AND m.status='joined') <
 CASE WHEN t.source_payload->>'participantsMax' ~ '^(100|[2-9]|[1-9][0-9])$' THEN (t.source_payload->>'participantsMax')::int ELSE 0 END
 AND EXISTS(SELECT 1 FROM sb78.push_devices d WHERE d.user_id=u.id AND d.revoked_at IS NULL AND d.platform IN ('android','web'))
 AND ($3::varchar IS NULL OR u.id=$3)
 ) SELECT user_id,raw_profile,training_id,starts_at,distance_km FROM candidates c
 WHERE distance_km <= CASE c.raw_profile->'notificationSettings'->'radiusKm'
 WHEN '5'::jsonb THEN 5 WHEN '10'::jsonb THEN 10 WHEN '25'::jsonb THEN 25 WHEN '50'::jsonb THEN 50 WHEN '100'::jsonb THEN 100 ELSE 25 END`;
export async function trainingPushRecipient(db,trainingId,recipient,now){
 return (await db.query(eligible,[trainingId,new Date(now),recipient])).rows[0];
}
export async function enqueueTrainingPush(db,trainingId,now){
 // Bound each publication to 100 nearest eligible users and three
 // discovery jobs per recipient per rolling day (including pending jobs).
 // Serialize this small enqueue phase across concurrent training creates.
 await db.query("SELECT pg_advisory_xact_lock(hashtext('training-discovery-push'))");
 const {rows}=await db.query(eligible+` AND (SELECT count(*) FROM sb78.push_outbox q WHERE q.recipient_user_id=c.user_id AND q.kind='training_new' AND q.created_at>clock_timestamp()-interval '1 day' AND q.status IN ('pending','processing','sent'))<3
 ORDER BY distance_km,user_id LIMIT 100`,[trainingId,new Date(now),null]);
 for(const row of rows){
  const id='push_'+createHash('sha256').update(JSON.stringify(['training_new',trainingId,row.user_id])).digest('hex');
  await db.query("INSERT INTO sb78.push_outbox(id,recipient_user_id,training_id,kind,expires_at) VALUES($1,$2,$3,'training_new',clock_timestamp()+interval '1 day') ON CONFLICT DO NOTHING",[id,row.user_id,trainingId]);
 }
}

 // Operational notifications target existing members, not discovery recipients.
 export async function enqueueTrainingChange(db,trainingId,revision,kind){
  if(!['training_changed','training_cancelled'].includes(kind))throw Error('Invalid training change');
  await db.query(`INSERT INTO sb78.push_outbox(id,recipient_user_id,training_id,training_revision,kind)
   SELECT 'push_'||gen_random_uuid()::text,m.user_id,t.id,$2,$3
   FROM sb78.trainings t JOIN sb78.training_members m ON m.training_id=t.id AND m.status='joined'
   JOIN sb78.users u ON u.id=m.user_id LEFT JOIN sb78.users o ON o.id=t.owner_user_id
   WHERE t.id=$1 AND m.user_id IS DISTINCT FROM t.owner_user_id AND u.status='active'
   AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
   AND (t.organizer_type='official' OR (t.organizer_type='user' AND o.status='active' AND o.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(u.raw_profile->'blockedUserIds' ? o.id,false) AND NOT COALESCE(o.raw_profile->'blockedUserIds' ? u.id,false)))
   ON CONFLICT DO NOTHING`,[trainingId,revision,kind]);
 }
 export async function trainingChangeRecipient(db,job,now){
  const {rows:[row]}=await db.query(`SELECT u.raw_profile,t.starts_at FROM sb78.trainings t
   JOIN sb78.training_members m ON m.training_id=t.id AND m.user_id=$2 AND m.status='joined' AND m.joined_at<=$5
   JOIN sb78.users u ON u.id=m.user_id LEFT JOIN sb78.users o ON o.id=t.owner_user_id
   WHERE t.id=$1 AND t.push_revision=$3 AND u.id IS DISTINCT FROM t.owner_user_id
   AND (($4='training_changed' AND t.status='active' AND t.starts_at>$6) OR ($4='training_cancelled' AND t.status='cancelled'))
   AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
   AND (t.organizer_type='official' OR (t.organizer_type='user' AND o.status='active' AND o.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb AND NOT COALESCE(u.raw_profile->'blockedUserIds' ? o.id,false) AND NOT COALESCE(o.raw_profile->'blockedUserIds' ? u.id,false)))`,[job.training_id,job.recipient_user_id,job.training_revision,job.kind,job.created_at,new Date(now)]);
  return row;
 }
