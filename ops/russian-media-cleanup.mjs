#!/usr/bin/env node
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {createRussianStorageClient} from '../server/russian-media.js';
import {createRussianMediaCleanup} from '../server/russian-media-cleanup.js';
// Single bounded batch. No automatic scheduling or startup integration.
const args=process.argv.slice(2);
if(args.length>1||args.length===1&&args[0]!=='--apply')throw Error('MEDIA_CLEANUP_INVALID_ARGUMENT');
const apply=args[0]==='--apply';
if(apply&&process.env.SB_RUSSIAN_MEDIA_CLEANUP_ENABLED!=='yes')throw Error('MEDIA_CLEANUP_EXPLICIT_ENABLE_REQUIRED');
const pool=createRussianPostgresPool();
try{
 const storage=apply?createRussianStorageClient():{remove:async()=>{throw Error('DRY_RUN');}};
 if(apply)await storage.verifyPrivateBucket();
 const cleanup=createRussianMediaCleanup({pool,storage});
 console.log(JSON.stringify(apply?await cleanup.runBatch(20):await cleanup.preview(20)));
}catch{console.error('MEDIA_CLEANUP_FAILED');process.exitCode=1;}
finally{await pool.end();}
