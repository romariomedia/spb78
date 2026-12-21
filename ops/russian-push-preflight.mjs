import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {createRussianPushDevices} from '../server/russian-push-devices.js';
import {pushProject} from '../server/russian-fcm-validation.js';

// This process never imports the queue runner or queries device identifiers.
let pool;
try{
 if(process.argv.length!==3||process.argv[2]!=='--read-only'||process.env.SB_RUSSIAN_PUSH_WORKER_ENABLED||
    process.env.SB_PUSH_FCM_PROJECT_ID!==pushProject)throw Error();
 pool=createRussianPostgresPool();
 createRussianPushDevices({pool,key:process.env.SB_PUSH_ENCRYPTION_KEY});
 const db=await pool.connect();
 try{
  await db.query('BEGIN READ ONLY');
  const {rows:[result]}=await db.query(`SELECT
   (SELECT count(*)::int FROM sb78.push_devices WHERE revoked_at IS NULL) AS devices,
   count(*) FILTER(WHERE status IN ('pending','processing') AND expires_at>now())::int AS queued,
   count(*) FILTER(WHERE status='failed')::int AS failed,
   has_table_privilege(current_user,'sb78.push_outbox','UPDATE') AS writable
   FROM sb78.push_outbox`);
  if(!result.writable)throw Error();
  console.log('PUSH_DB_OK',JSON.stringify(result));
 }finally{
  try{await db.query('ROLLBACK');}finally{db.release();}
 }
}catch{
 console.error('PUSH_DB_PREFLIGHT_FAILED');
 process.exitCode=1;
}finally{await pool?.end();}
