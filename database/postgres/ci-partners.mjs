import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianFeedPartners} from '../../server/russian-feed-partners.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),db=await pool.connect(),uid=randomUUID();
const partners=createRussianFeedPartners({pool:db,now:()=>Date.parse('2026-12-20T12:00:00Z')});
try{
 await db.query('BEGIN');
 assert.deepEqual(await partners.list(uid),{visible:false,partners:[]});
 await db.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic partner viewer','active')",[uid]);
 const result=await partners.list(uid);
 assert.equal(result.visible,true);
 assert.deepEqual(result.partners.map(x=>x.id),['ci-partner-valid','ci-partner-unsafe','ci-partner-approved']);
 assert.equal(result.partners[0].coverUrl,'/catalog-photos/partners/test.webp');
 assert.equal(result.partners[1].coverUrl,'');
 assert.equal(result.partners[1].ctaUrl,'');
 assert.equal(new URL(result.partners[2].ctaUrl).searchParams.get('erid'),'test-erid');
 assert.ok(result.partners.every(x=>x.isAdvertising&&x.erid==='test-erid'&&!('advertiserInn' in x)&&!('ordName' in x)));
 await db.query("UPDATE sb78.users SET raw_profile='{\"isSuspended\":true}'::jsonb WHERE id=$1",[uid]);
 assert.deepEqual(await partners.list(uid),{visible:false,partners:[]});
 console.log('Partner catalogue: schedule, moderation, advertisement metadata, safe URLs and account scope passed');
}finally{await db.query('ROLLBACK').catch(()=>{});db.release();await pool.end();}
