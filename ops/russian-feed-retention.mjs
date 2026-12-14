#!/usr/bin/env node
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {createRussianStorageClient} from '../server/russian-media.js';
import {createRussianMediaCleanup} from '../server/russian-media-cleanup.js';
import {createRussianFeedRetention} from '../server/russian-feed-retention.js';
const args=process.argv.slice(2);
if(args.length>1||args.length===1&&args[0]!=='--apply')throw Error('FEED_RETENTION_ARGUMENT_INVALID');
const apply=args[0]==='--apply';
if(apply&&process.env.SB_RUSSIAN_FEED_RETENTION_ENABLED!=='yes')throw Error('FEED_RETENTION_EXPLICIT_ENABLE_REQUIRED');
const pool=createRussianPostgresPool();
try{
 const retention=createRussianFeedRetention({pool});
 const storage=apply?createRussianStorageClient():{remove:async()=>{throw Error('DRY_RUN');}};
 const cleanup=createRussianMediaCleanup({pool,storage,feedOnly:true});
 if(!apply){console.log(JSON.stringify({feed:await retention.preview(),media:await cleanup.preview()}));}
 else{
  await storage.verifyPrivateBucket();
  let posts=0,deleted=0,queued=0,retry=0,leaseLost=0;
  for(let i=0;i<20;i++){const r=await retention.purgeBatch(50);posts+=r.deleted;if(r.deleted<50)break;}
  for(let i=0;i<5;i++){const r=await cleanup.runBatch(20);deleted+=r.deleted;queued+=r.queued;retry+=r.retry;leaseLost+=r.leaseLost;if(!r.queued&&!r.deleted&&!r.retry&&!r.leaseLost)break;}
  const feed=await retention.preview(),media=await cleanup.preview();
  console.log(JSON.stringify({postsDeleted:posts,mediaDeleted:deleted,queued,retry,leaseLost,remainingFeedInBatch:feed.expiredInBatch,remainingMediaInBatch:media.candidatesInBatch,remainingQueuedMedia:media.queued}));
 }
}catch{console.error('FEED_RETENTION_FAILED');process.exitCode=1;}
finally{await pool.end();}
