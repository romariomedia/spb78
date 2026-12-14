import {feedCutoff,FEED_RETENTION_DAYS} from '../shared/feed-retention.js';
const filter="p.id ~ '^post_[a-f0-9-]{36}$' AND p.status IN ('active','hidden','removed') AND p.created_at<=$1";
export function createRussianFeedRetention({pool,now=Date.now}={}){
 if(!pool)throw Error('FEED_RETENTION_CONFIG_INVALID');
 const size=n=>{if(!Number.isInteger(n)||n<1||n>50)throw Error('FEED_RETENTION_LIMIT_INVALID');return n;};
 return Object.freeze({
  async preview(limit=50){
   const {rows:[r]}=await pool.query("SELECT count(*)::int AS count FROM (SELECT p.id FROM sb78.feed_posts p WHERE "+filter+" ORDER BY p.created_at,p.id LIMIT $2) s",[feedCutoff(now()),size(limit)]);
   return {expiredInBatch:r.count,retentionDays:FEED_RETENTION_DAYS,dryRun:true};
  },
  async purgeBatch(limit=50){
   // A single atomic statement: lock posts before counting reactions;
   // mutating likes/comments already locks the same post. FK cascades
   // remove reactions. Aggregates and deletion commit together or not at all.
   const {rows:[r]}=await pool.query("WITH selected AS MATERIALIZED (SELECT p.id FROM sb78.feed_posts p WHERE "+filter+" ORDER BY p.created_at,p.id LIMIT $2 FOR UPDATE OF p SKIP LOCKED), gone AS (DELETE FROM sb78.feed_posts p USING selected s WHERE p.id=s.id RETURNING p.id,p.created_at,p.media_type), daily AS (SELECT (g.created_at AT TIME ZONE 'Europe/Moscow')::date AS day,count(*)::bigint AS posts,count(*) FILTER(WHERE g.media_type='image')::bigint AS image_posts,count(*) FILTER(WHERE g.media_type='video')::bigint AS video_posts,COALESCE(sum((SELECT count(*) FROM sb78.feed_likes l WHERE l.post_id=g.id)),0)::bigint AS likes,COALESCE(sum((SELECT count(*) FROM sb78.feed_comments c WHERE c.post_id=g.id)),0)::bigint AS comments FROM gone g GROUP BY 1), saved AS (INSERT INTO sb78.feed_expired_daily(day,posts,image_posts,video_posts,likes,comments) SELECT day,posts,image_posts,video_posts,likes,comments FROM daily ON CONFLICT(day) DO UPDATE SET posts=sb78.feed_expired_daily.posts+EXCLUDED.posts,image_posts=sb78.feed_expired_daily.image_posts+EXCLUDED.image_posts,video_posts=sb78.feed_expired_daily.video_posts+EXCLUDED.video_posts,likes=sb78.feed_expired_daily.likes+EXCLUDED.likes,comments=sb78.feed_expired_daily.comments+EXCLUDED.comments RETURNING day) SELECT (SELECT count(*)::int FROM gone) AS deleted,(SELECT count(*)::int FROM saved) AS days",[feedCutoff(now()),size(limit)]);
   return {deleted:r.deleted,days:r.days};
  }
 });
}
