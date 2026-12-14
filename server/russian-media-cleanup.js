// Deliberately limited to registered normalized images. No bucket enumeration,
// no general media, verification evidence, deleted-account objects or arbitrary paths.
const day=86400000;
const baseCandidate="a.provider='supabase_storage' AND a.public_url='' AND a.metadata->>'visibility'='private' AND a.owner_user_id IS NOT NULL AND ((a.media_type='image' AND a.mime_type='image/jpeg' AND a.metadata->>'purpose' IN ('avatar','portfolio','feed-image') AND a.provider_key='private/'||a.owner_user_id||'/'||a.id::text||'.jpg') OR (a.media_type='video' AND a.mime_type='video/mp4' AND a.metadata->>'purpose'='feed-video' AND a.provider_key='private/'||a.owner_user_id||'/'||a.id::text||'.mp4'))";
const unused="u.raw_profile->>'avatarAssetId' IS DISTINCT FROM a.id::text AND NOT (COALESCE(u.raw_profile->'portfolioAssetIds','[]'::jsonb) ? a.id::text) AND NOT EXISTS(SELECT 1 FROM sb78.feed_posts p WHERE p.media_asset_id=a.id AND p.status IS DISTINCT FROM 'removed') AND NOT EXISTS(SELECT 1 FROM sb78.chat_messages m WHERE m.media_asset_id=a.id)";
const fail=()=>Error('MEDIA_CLEANUP_CONFIG_INVALID');
async function tx(pool,fn){const db=await pool.connect();try{await db.query('BEGIN');const r=await fn(db);await db.query('COMMIT');return r;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}}
export function createRussianMediaCleanup({pool,storage,now=Date.now,feedOnly=false}={}){
 if(!pool||typeof storage?.remove!=='function'||typeof feedOnly!=='boolean')throw fail();
 const candidate=baseCandidate+(feedOnly?" AND a.metadata->>'purpose' IN ('feed-image','feed-video')":"");
 const eligible=candidate+" AND a.cleanup_state='live' AND a.created_at<$1 AND "+unused;
 const clock=()=>{const t=now();if(!Number.isFinite(t))throw fail();return t;};
 const batchSize=v=>{if(!Number.isInteger(v)||v<1||v>50)throw fail();return v;};
 async function candidates(limit,at){
  const {rows}=await pool.query("SELECT a.id,a.owner_user_id FROM sb78.media_assets a JOIN sb78.users u ON u.id=a.owner_user_id WHERE "+eligible+" ORDER BY a.created_at,a.id LIMIT $2",[new Date(at-7*day),limit]);
  return rows;
 }
 async function enqueue(item,at){
  return tx(pool,async db=>{
   // Same order as profile edits and feed creation: account then asset.
   // Candidate query is only a hint; all references are checked again.
   const locked=await db.query('SELECT id FROM sb78.users WHERE id=$1 FOR UPDATE SKIP LOCKED',[item.owner_user_id]);
   if(!locked.rowCount)return false;
   const r=await db.query("UPDATE sb78.media_assets a SET cleanup_state='queued',cleanup_next_at=$2 FROM sb78.users u WHERE u.id=a.owner_user_id AND a.id=$3 AND a.owner_user_id=$4 AND "+eligible+" RETURNING a.id",[new Date(at-7*day),new Date(at),item.id,item.owner_user_id]);
   return r.rowCount===1;
  });
 }
 async function claim(at){
  const {rows:[r]}=await pool.query("WITH selected AS (SELECT a.id FROM sb78.media_assets a JOIN sb78.users u ON u.id=a.owner_user_id WHERE "+candidate+" AND "+unused+" AND a.cleanup_state='queued' AND a.cleanup_next_at<=$1 ORDER BY a.cleanup_next_at,a.id LIMIT 1 FOR UPDATE OF a SKIP LOCKED) UPDATE sb78.media_assets a SET cleanup_attempts=a.cleanup_attempts+1,cleanup_next_at=$2 FROM selected WHERE a.id=selected.id RETURNING a.id,a.provider_key,a.cleanup_attempts",[new Date(at),new Date(at+5*60000)]);
  return r;
 }
 async function processOne(){
  const r=await claim(clock());if(!r)return null;
  try{await storage.remove(r.provider_key);}
  catch{
   const delay=Math.min(day,60000*2**Math.min(r.cleanup_attempts,10));
   await pool.query("UPDATE sb78.media_assets SET cleanup_next_at=$3 WHERE id=$1 AND cleanup_state='queued' AND cleanup_attempts=$2",[r.id,r.cleanup_attempts,new Date(clock()+delay)]);
   return 'retry';
  }
  const done=await pool.query("UPDATE sb78.media_assets SET cleanup_state='deleted',cleanup_deleted_at=$3,cleanup_next_at=NULL WHERE id=$1 AND cleanup_state='queued' AND cleanup_attempts=$2",[r.id,r.cleanup_attempts,new Date(clock())]);
  return done.rowCount?'deleted':'lease-lost';
 }
 return Object.freeze({
  async preview(limit=20){
   const at=clock(),items=await candidates(batchSize(limit),at);
   const {rows:[q]}=await pool.query("SELECT count(*)::int AS count FROM sb78.media_assets a JOIN sb78.users u ON u.id=a.owner_user_id WHERE "+candidate+" AND "+unused+" AND a.cleanup_state='queued'");
   return {candidatesInBatch:items.length,queued:q.count,uploadGraceDays:7,dryRun:true};
  },
  async runBatch(limit=20){
   batchSize(limit);const at=clock();let queued=0,deleted=0,retry=0,leaseLost=0;
   for(const item of await candidates(limit,at))if(await enqueue(item,at))queued++;
   for(let i=0;i<limit;i++){const result=await processOne();if(result===null)break;if(result==='deleted')deleted++;else if(result==='retry')retry++;else leaseLost++;}
   return {queued,deleted,retry,leaseLost};
  }
 });
}
