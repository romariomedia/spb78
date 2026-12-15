#!/usr/bin/env node
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {createRussianCityEventRetention} from '../server/russian-city-event-retention.js';
const args=process.argv.slice(2);
if(args.length>1||args.length===1&&args[0]!=='--apply')throw Error('EVENT_RETENTION_ARGUMENT_INVALID');
const apply=args[0]==='--apply';
if(apply&&process.env.SB_RUSSIAN_CITY_EVENT_RETENTION_ENABLED!=='yes')throw Error('EVENT_RETENTION_EXPLICIT_ENABLE_REQUIRED');
const pool=createRussianPostgresPool();
try{
 const retention=createRussianCityEventRetention({pool});
 if(!apply)console.log(JSON.stringify(await retention.preview()));
 else{
  const totals={archivedEvents:0,staticPostersDetached:0,postersDeleted:0,bytesDeleted:0,busy:false};
  for(let i=0;i<20;i++){const r=await retention.runBatch(50);for(const k of ['archivedEvents','staticPostersDetached','postersDeleted','bytesDeleted'])totals[k]+=r[k];if(r.busy){totals.busy=true;break;}if(!r.archivedEvents&&!r.postersDeleted)break;}
  console.log(JSON.stringify({...totals,remaining:await retention.preview()}));
 }
}catch(e){console.error('CITY_EVENT_RETENTION_FAILED',typeof e?.code==='string'&&/^[A-Z0-9_]{1,50}$/.test(e.code)?e.code:'ERROR');process.exitCode=1;}
finally{await pool.end();}
