const terminal="status IN ('sent','skipped','failed') AND lease_token IS NULL AND lease_until IS NULL AND expires_at <= statement_timestamp()-interval '30 days' AND next_attempt_at <= statement_timestamp()-interval '30 days'";
function validLimit(n){if(!Number.isInteger(n)||n<1||n>500)throw Error('PUSH_RETENTION_INVALID_LIMIT');return n;}
export function createRussianDbMaintenance({pool}={}){
 if(!pool)throw Error('DB_MAINTENANCE_CONFIG_INVALID');
 return Object.freeze({
  async preview(limit=500){
   const {rows:[q]}=await pool.query("SELECT count(*)::int AS count FROM (SELECT id FROM sb78.push_outbox WHERE "+terminal+" ORDER BY expires_at,id LIMIT $1) eligible",[validLimit(limit)]);
   const {rows:queue}=await pool.query('SELECT status,count(*)::text AS count FROM sb78.push_outbox GROUP BY status ORDER BY status');
   return {dryRun:true,retentionDaysAfterExpiry:30,candidatesInBatch:q.count,queue};
  },
  async purgeBatch(limit=500){
   const {rows:[r]}=await pool.query('SELECT sb78.purge_expired_push_jobs($1::integer) AS deleted',[validLimit(limit)]);
   return {deleted:r.deleted};
  },
  async purgeIntegrityBatch(limit=500){
   const {rows:[r]}=await pool.query('SELECT sb78.purge_expired_training_integrity($1::integer) AS deleted',[validLimit(limit)]);
   return {deleted:r.deleted};
  },
  async purgeCheckinChallengeBatch(limit=500){
   const {rows:[r]}=await pool.query('SELECT sb78.purge_expired_training_checkin_challenges($1::integer) AS deleted',[validLimit(limit)]);
   return {deleted:r.deleted};
  },
  async storage(){
   const {rows}=await pool.query("SELECT c.relname AS table,pg_total_relation_size(c.oid)::text AS total_bytes,pg_relation_size(c.oid)::text AS heap_bytes,pg_indexes_size(c.oid)::text AS index_bytes,COALESCE(s.n_live_tup,0)::text AS estimated_live_rows,COALESCE(s.n_dead_tup,0)::text AS estimated_dead_rows FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_catalog.pg_stat_user_tables s ON s.relid=c.oid WHERE n.nspname='sb78' AND c.relkind='r' ORDER BY pg_total_relation_size(c.oid) DESC,c.relname");
   return {schema:'sb78',totalBytes:rows.reduce((n,r)=>n+BigInt(r.total_bytes),0n).toString(),tables:rows};
  }
 });
}
