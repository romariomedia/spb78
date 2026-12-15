#!/usr/bin/env node
import {beginMaintenance} from '../server/russian-maintenance-status.js';
import {createRussianPostgresPool} from '../server/russian-postgres.js';
const args=process.argv.slice(2);
if(args.length!==1||args[0]!=='--apply'||process.env.SB_RUSSIAN_CAMPAIGN_VIDEO_RETIREMENT_ENABLED!=='yes')throw Error('CAMPAIGN_VIDEO_RETIREMENT_EXPLICIT_ENABLE_REQUIRED');
const pool=createRussianPostgresPool();
let finish=null;
try{
 finish=await beginMaintenance(pool,'campaign_video');
 const {rows}=await pool.query('SELECT * FROM sb78.retire_archived_campaign_videos($1)',[2]);
 await finish();
 console.log(JSON.stringify({campaigns:rows.length,videos:rows.reduce((n,r)=>n+r.video_count,0),contentBytes:rows.reduce((n,r)=>n+Number(r.content_bytes),0)}));
}catch{if(finish)await finish('failed').catch(()=>{});console.error('CAMPAIGN_VIDEO_RETIREMENT_FAILED');process.exitCode=1;}
finally{await pool.end();}
