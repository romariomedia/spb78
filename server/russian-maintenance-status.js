import {randomUUID} from 'node:crypto';
export const MAINTENANCE_JOBS=Object.freeze(['feed','event','campaign_image','campaign_video','media']);
export async function beginMaintenance(pool,job){
 if(!MAINTENANCE_JOBS.includes(job))throw Error('MAINTENANCE_JOB_INVALID');
 const run=randomUUID();
 await pool.query(`INSERT INTO sb78.maintenance_status(job,run_id,started_at,status) VALUES($1,$2,clock_timestamp(),'running')
 ON CONFLICT(job) DO UPDATE SET run_id=EXCLUDED.run_id,started_at=EXCLUDED.started_at,finished_at=NULL,status='running'`,[job,run]);
 return async(status='completed')=>{
  if(!['completed','warning','failed'].includes(status))throw Error('MAINTENANCE_STATUS_INVALID');
  // A delayed completion cannot overwrite a more recent run.
  await pool.query("UPDATE sb78.maintenance_status SET status=$3,finished_at=GREATEST(clock_timestamp(),started_at) WHERE job=$1 AND run_id=$2 AND status='running'",[job,run,status]);
 };
}
