#!/usr/bin/env node
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {createRussianDbMaintenance} from '../server/russian-db-maintenance.js';
const args=process.argv.slice(2),apply=args[0]==='--apply';
if(args.length>1||args.length===1&&!apply)throw Error('DB_MAINTENANCE_INVALID_ARGUMENT');
if(apply&&process.env.SB_RUSSIAN_DB_MAINTENANCE_ENABLED!=='yes')throw Error('DB_MAINTENANCE_EXPLICIT_ENABLE_REQUIRED');
const pool=createRussianPostgresPool();
try{
 const svc=createRussianDbMaintenance({pool});
 let deleted=0;
 if(apply)for(let i=0;i<10;i++){const r=await svc.purgeBatch(500);deleted+=r.deleted;if(r.deleted<500)break;}
 let integrityDeleted=0;
 if(apply)for(let i=0;i<10;i++){const r=await svc.purgeIntegrityBatch(500);integrityDeleted+=r.deleted;if(r.deleted<500)break;}
 let checkinChallengesDeleted=0;
 if(apply)for(let i=0;i<10;i++){const r=await svc.purgeCheckinChallengeBatch(500);checkinChallengesDeleted+=r.deleted;if(r.deleted<500)break;}
 console.log(JSON.stringify({mode:apply?'apply':'preview',deleted,integrityDeleted,checkinChallengesDeleted,push:await svc.preview(),storage:await svc.storage()}));
}catch{console.error('DB_MAINTENANCE_FAILED');process.exitCode=1;}
finally{await pool.end();}
