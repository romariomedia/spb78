import assert from 'node:assert/strict';
import sharp from 'sharp';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianCampaignImages} from '../../server/russian-campaign-images.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),now=()=>Date.parse('2026-12-20T12:00:00Z');
const service=createRussianCampaignImages({pool,now,requireAdmin:async token=>token==='fixture'?{authorized:true,email:'admin@example.test'}:null});
try{
 const png=await sharp({create:{width:1800,height:1000,channels:3,background:'#344455'}}).png().toBuffer();
 await assert.rejects(service.upload('bad','ci-partner-valid',png,'image/png'),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(service.upload('fixture','ci-partner-expired',png,'image/png'),{code:'ADMIN_PARTNER_CAMPAIGN_ENDED'});
 const first=await service.upload('fixture','ci-partner-valid',png,'image/png');
 assert.equal(first.width,1600);assert.ok(first.bytes<=524288);
 assert.deepEqual(await service.upload('fixture','ci-partner-valid',png,'image/png'),first);
 const other=await service.upload('fixture','ci-partner-future',png,'image/png');assert.notEqual(first.id,other.id);
 assert.deepEqual((await service.list('fixture','ci-partner-valid')).items,[first]);
 await assert.rejects(service.preview('fixture','ci-partner-future',first.id),{code:'ADMIN_CAMPAIGN_MEDIA_NOT_FOUND'});
 assert.equal((await service.preview('fixture','ci-partner-valid',first.id)).length,first.bytes);
 const sum=await service.summary('fixture');assert.equal(sum.count,2);assert.equal(sum.bytes,first.bytes+other.bytes);
 console.log('Campaign images: admin scope, expiry, compression, per-campaign deduplication and exact byte accounting passed');
}finally{await pool.end();}
