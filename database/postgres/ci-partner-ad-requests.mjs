import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianPartnerAdRequests,createRussianPartnerAdAdmin} from '../../server/russian-partner-ad-requests.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),a=randomUUID(),b=randomUUID(),id='ad-fixture-'+randomUUID(),now=()=>Date.parse('2027-01-02T00:00:00Z');
const user=createRussianPartnerAdRequests({pool,now}),admin=createRussianPartnerAdAdmin({pool,now,requireAdmin:async t=>t==='fixture'?{authorized:true,email:'admin@example.test'}:null});
try{
 for(const uid of [a,b])await pool.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic partner','active')",[uid]);
 await pool.query("INSERT INTO sb78.business_listing_accounts(subject_type,subject_id,label,owner_user_id) VALUES('venue',$1,'Synthetic venue',$2)",[id,a]);
 const payload={requestId:randomUUID(),subjectType:'venue',subjectId:id,format:'feed_card',brief:'Synthetic advertising request'};
 await assert.rejects(user.create(b,payload),{code:'SOCIAL_ACCESS_DENIED'});
 const first=await user.create(a,payload);assert.equal(first.status,'new');
 assert.deepEqual(await user.create(a,payload),first);
 assert.equal((await user.list(b)).items.length,0);
 await assert.rejects(user.create(a,{...payload,brief:'Different synthetic request'}),{code:'SOCIAL_PARTNER_AD_CONFLICT'});
 await assert.rejects(admin.list('wrong'),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(admin.review('fixture',{id:first.id,revision:1,status:'agreed',response:'Synthetic approval'}),{code:'ADMIN_PARTNER_AD_STALE'});
 const reviewing=await admin.review('fixture',{id:first.id,revision:1,status:'reviewing',response:'Synthetic review'});
 const approved=await admin.review('fixture',{id:first.id,revision:reviewing.revision,status:'agreed',response:'Synthetic agreement'});
 assert.equal(approved.status,'agreed');assert.equal((await user.list(a)).items[0].status,'agreed');
 assert.ok((await admin.list('fixture',{status:'agreed'})).items.some(x=>x.id===first.id));
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM sb78.feed_partner_offers WHERE id=$1',[first.id])).rows[0].n,0);
 for(let i=0;i<2;i++)await user.create(a,{...payload,requestId:randomUUID()});
 await assert.rejects(user.create(a,{...payload,requestId:randomUUID()}),{code:'SOCIAL_PARTNER_AD_LIMIT'});
 console.log('Partner ad requests: ownership, retries, status flow, quota and isolation passed');
}finally{await pool.end();}
