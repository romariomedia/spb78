import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createFreshRegistrationService} from '../../server/russian-fresh-account.js';
import {createRussianReferralService,createRussianReferralAdmin} from '../../server/russian-referrals.js';
import {USER_LEGAL_VERSION} from '../../shared/legal-version.js';
import {REFERRAL_DAY as DAY} from '../../shared/referral-policy.js';

if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Referral integration must run only on disposable CI PostgreSQL');
const pool=createRussianPostgresPool(),start=Date.parse('2026-12-20T12:00:00Z');
let now=start;
const identities=new Map(),referrals=createRussianReferralService({pool,now:()=>now});
const auth={signUpEmail:async()=>({confirmationRequired:true}),verifyUserToken:async token=>{const x=identities.get(token);if(!x)throw Error('INVALID_TEST_IDENTITY');return x;}};
const registration=createFreshRegistrationService({pool,auth,referrals,secret:'synthetic-ci-referral-intent-secret-12345',now:()=>now});
const make=async referralCode=>{
 const id=randomUUID(),email='referral-'+id+'@example.test';identities.set(id,{provider:'supabase',providerUserId:id,email});
 const input={email,password:'DemoPassword2026',name:'Тестовый Спортсмен',gender:'male',city:'khb',adultConfirmed:true,termsAccepted:true,personalDataAccepted:true,legalVersion:USER_LEGAL_VERSION,...(referralCode?{referralCode}:{})};
 const begin=await registration.begin(input);const result=await registration.complete({intentId:begin.intentId,accessToken:id});assert.equal(result.uid,id);assert.equal(result.created,true);
 return {id,input,intentId:begin.intentId};
};
const digest=x=>createHash('sha256').update(x).digest('hex');
async function profile(uid,hashes){
 const assets=[];
 for(const h of hashes){const id=randomUUID();await pool.query("INSERT INTO sb78.media_assets(id,owner_user_id,provider,provider_key,public_url,media_type,mime_type,bytes,sha256,metadata) VALUES($1,$2,'supabase_storage',$3,'','image','image/jpeg',128,$4,'{\"purpose\":\"portfolio\",\"visibility\":\"private\"}'::jsonb)",[id,uid,'private/referral-fixture/'+id,h]);assets.push(id);}
 await pool.query("UPDATE sb78.users SET bio='Занимаюсь бегом и футболом',raw_profile=raw_profile||$2::jsonb WHERE id=$1",[uid,JSON.stringify({sports:['Бег'],portfolioAssetIds:assets})]);
}
async function activity(uid,n){
 for(let d=0;d<n;d++){const date=new Date(start+d*DAY);await pool.query("INSERT INTO sb78.daily_medal_claims(user_id,claim_day,tier,created_at) VALUES($1,$2,'bronze',$3)",[uid,date.toISOString().slice(0,10),date]);}
}
try{
 const owner=await make();
 const disabled=await referrals.state(owner.id);assert.equal(disabled.enabled,false);assert.deepEqual(Object.keys(disabled).sort(),['enabled','terms']);
 await assert.rejects(referrals.issueCode(owner.id),{code:'REFERRAL_DISABLED'});
 const {rows:[acl]}=await pool.query("SELECT has_table_privilege('authenticated','sb78.referral_attributions','SELECT') AS public_read,has_table_privilege(current_user,'sb78.referral_attributions','DELETE') AS runtime_delete,has_column_privilege(current_user,'sb78.referral_attributions','inviter_user_id','UPDATE') AS runtime_reassign");
 assert.deepEqual(acl,{public_read:false,runtime_delete:false,runtime_reassign:false});
 const admin=createRussianReferralAdmin({pool,now:()=>now,requireAdmin:async token=>token==='admin'?{authorized:true,email:'referral-admin@example.test'}:{authorized:false}});
 await assert.rejects(admin.dashboard('anonymous'),{code:'ADMIN_ACCESS_DENIED'});
 const settings=(await admin.dashboard('admin')).settings;
 await assert.rejects(admin.update('admin',{...settings,minPortfolio:1}),{code:'ADMIN_INVALID_INPUT'});
 const enabled=await admin.update('admin',{...settings,enabled:true});assert.equal(enabled.settings.revision,settings.revision+1);
 await assert.rejects(admin.update('admin',{...settings,enabled:false}),{code:'ADMIN_REFERRAL_STALE'});
 const initial=await referrals.issueCode(owner.id),code=initial.code;assert.match(code,/^SB78R-[A-F0-9]{20}$/);
 assert.equal((await referrals.issueCode(owner.id)).code,code);
 assert.equal(initial.terms.milestoneCount,10);assert.equal(initial.terms.minPortfolio,2);assert.equal(initial.terms.b2cBps,2500);assert.equal(initial.terms.b2bBps,3000);
 await assert.rejects(referrals.apply(owner.id),{code:'REFERRAL_THRESHOLD_REQUIRED'});
 await assert.rejects(referrals.checkCode('SB78R-00000000000000000000'),{code:'FRESH_REFERRAL_INVALID'});
 const members=[];for(let i=0;i<10;i++)members.push(await make(code));
 const empty=await make(code),fake=await make(code),duplicate=await make(code),short=await make(code),late=await make(code);
 assert.equal((await registration.complete({intentId:members[0].intentId,accessToken:members[0].id})).created,false);
 const {rows:[before]}=await pool.query('SELECT premium_until FROM sb78.users WHERE id=$1',[owner.id]);
 now=start+3*DAY;
 for(let i=0;i<10;i++){await profile(members[i].id,[digest(members[i].id+'a'),digest(members[i].id+'b')]);await activity(members[i].id,3);}
 await activity(empty.id,3);assert.equal(await referrals.qualify(empty.id),false);
 await profile(fake.id,[]);await pool.query("UPDATE sb78.users SET raw_profile=raw_profile||$2::jsonb WHERE id=$1",[fake.id,JSON.stringify({portfolioAssetIds:[randomUUID(),randomUUID()]})]);await activity(fake.id,3);assert.equal(await referrals.qualify(fake.id),false);
 await profile(short.id,[digest(short.id+'a'),digest(short.id+'b')]);await activity(short.id,2);assert.equal(await referrals.qualify(short.id),false);
 for(let i=0;i<9;i++)assert.equal(await referrals.qualify(members[i].id),true);
 await profile(duplicate.id,[digest(members[0].id+'a'),digest(members[0].id+'b')]);await activity(duplicate.id,3);assert.equal(await referrals.qualify(duplicate.id),false);
 const nine=await referrals.state(owner.id);assert.equal(nine.qualified,9);assert.equal(nine.earnedDays,28);assert.equal(nine.yearGranted,false);
 const results=await Promise.all([referrals.qualify(members[9].id),referrals.qualify(members[9].id)]);assert.equal(results.filter(Boolean).length,1);
 const ten=await referrals.state(owner.id);assert.equal(ten.qualified,10);assert.equal(ten.earnedDays,365);assert.equal(ten.yearGranted,true);assert.equal(ten.canApply,true);assert.equal(ten.payoutsAvailable,false);assert.deepEqual(ten.yearGrant,{days:337,milestoneCount:10});assert.equal(ten.total,ten.qualified+ten.pending+ten.expired);
 assert.equal((await referrals.state(members[0].id)).incomingStatus,'qualified');
 assert.equal((await pool.query('SELECT premium_until FROM sb78.users WHERE id=$1',[owner.id])).rows[0].premium_until.getTime(),before.premium_until.getTime()+365*DAY);
 const {rows:[ledger]}=await pool.query("SELECT count(*) FILTER(WHERE event_type='referral_year_grant')::int AS years, sum((payload->>'days')::int)::int AS days FROM sb78.billing_ledger WHERE owner_user_id=$1 AND event_type IN ('referral_year_grant','referral_inviter_bonus')",[owner.id]);assert.deepEqual(ledger,{years:1,days:365});
 assert.equal((await referrals.apply(owner.id)).applicationStatus,'pending');assert.equal((await referrals.apply(owner.id)).applicationStatus,'pending');
 // New business ownership is captured once; an old unowned listing cannot be claimed retroactively.
 const businessId='referral-'+randomUUID(),oldId='referral-old-'+randomUUID();
 await pool.query("INSERT INTO sb78.business_listing_accounts(subject_type,subject_id,label,owner_user_id) VALUES('venue',$1,'Synthetic business',$2)",[businessId,members[0].id]);
 await pool.query("INSERT INTO sb78.business_listing_accounts(subject_type,subject_id,label) VALUES('massage',$1,'Existing synthetic business')",[oldId]);
 await pool.query("UPDATE sb78.business_listing_accounts SET owner_user_id=$2 WHERE subject_type='massage' AND subject_id=$1",[oldId,members[1].id]);
 await pool.query("INSERT INTO sb78.trainer_listing_entitlements(trainer_user_id) VALUES($1) ON CONFLICT DO NOTHING",[members[2].id]);
 const {rows:links}=await pool.query("SELECT subject_type,subject_id,owner_user_id,inviter_user_id,terms FROM sb78.referral_business_attributions WHERE inviter_user_id=$1 ORDER BY subject_type",[owner.id]);
 assert.equal(links.length,2);assert.equal(links[0].subject_type,'trainer');assert.equal(links[1].subject_id,businessId);assert.equal(links[1].terms.b2bBps,3000);
 assert.equal((await pool.query("SELECT 1 FROM sb78.referral_business_attributions WHERE subject_id=$1",[oldId])).rowCount,0);
 const {rows:[privileges]}=await pool.query("SELECT has_table_privilege('authenticated','sb78.referral_business_attributions','SELECT') AS public_read,has_table_privilege(current_user,'sb78.referral_business_attributions','UPDATE') AS runtime_change,has_table_privilege(current_user,'sb78.ambassador_commission_simulations','DELETE') AS simulation_delete,has_table_privilege('anon','sb78.ambassador_simulation_refunds','SELECT') AS public_refunds");
 assert.deepEqual(privileges,{public_read:false,runtime_change:false,simulation_delete:false,public_refunds:false});
 await assert.rejects(admin.applications('anonymous',{status:'pending'}),{code:'ADMIN_ACCESS_DENIED'});
 const queue=await admin.applications('admin',{status:'pending',after:null}),application=queue.items.find(x=>x.userId===owner.id);assert.equal(application.qualified,10);assert.equal(application.businesses,2);assert.equal(application.revision,1);
 const decision={userId:owner.id,revision:1,decision:'prechecked',reason:'Synthetic preliminary check only'};
 await assert.rejects(admin.review('anonymous',decision),{code:'ADMIN_ACCESS_DENIED'});
 assert.equal((await admin.review('admin',decision)).payoutsAvailable,false);
 await assert.rejects(admin.review('admin',decision),{code:'ADMIN_REFERRAL_STALE'});
 assert.equal((await referrals.state(owner.id)).applicationStatus,'prechecked');
 assert.equal((await referrals.state(owner.id)).payoutsAvailable,false);
 assert.equal((await admin.applications('admin',{status:'prechecked'})).items.some(x=>x.userId===owner.id),true);
 // Separately named synthetic scenarios and append-only refund rows. No accounts,
 // provider payment IDs, payment webhooks, or actual billing_ledger credits.
 const synthetic1={id:randomUUID(),segment:'b2c',grossKopecks:79000,confirmedSimulation:true},synthetic2={id:randomUUID(),segment:'b2b',grossKopecks:100000,confirmedSimulation:true};
 await assert.rejects(admin.simulate('anonymous',synthetic1),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(admin.simulate('admin',{...synthetic1,providerPaymentId:'real-not-allowed'}),{code:'ADMIN_INVALID_INPUT'});
 const a=await admin.simulate('admin',synthetic1),b=await admin.simulate('admin',synthetic2);
 assert.equal(a.commissionKopecks,19750);assert.equal(b.commissionKopecks,30000);assert.equal(a.payable,false);assert.equal(a.holdComplete,false);assert.equal(Date.parse(a.holdUntil)-now,30*DAY);
 assert.deepEqual(await admin.simulate('admin',synthetic1),a);
 await assert.rejects(admin.simulate('admin',{...synthetic1,grossKopecks:80000}),{code:'ADMIN_COMMISSION_SIMULATION_CONFLICT'});
 const part={id:randomUUID(),simulationId:a.id,amountKopecks:12345,confirmedSimulation:true};
 const partResult=await admin.simulateRefund('admin',part);assert.equal(partResult.refundedKopecks,12345);assert.deepEqual(await admin.simulateRefund('admin',part),partResult);
 await assert.rejects(admin.simulateRefund('admin',{...part,id:randomUUID(),amountKopecks:79000}),{code:'ADMIN_COMMISSION_SIMULATION_OVER_REFUND'});
 assert.equal((await admin.simulateRefund('admin',{...part,id:randomUUID(),amountKopecks:79000-12345})).commissionKopecks,0);
 const concurrent=await Promise.allSettled([1,2].map(()=>admin.simulateRefund('admin',{id:randomUUID(),simulationId:b.id,amountKopecks:60000,confirmedSimulation:true})));
 assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1);assert.equal(concurrent.filter(x=>x.status==='rejected'&&x.reason.code==='ADMIN_COMMISSION_SIMULATION_OVER_REFUND').length,1);
 const simulations=await admin.simulations('admin');assert.equal(simulations.payoutsAvailable,false);assert.equal(simulations.items.find(x=>x.id===b.id).commissionKopecks,12000);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM sb78.billing_ledger WHERE event_type LIKE 'ambassador_%'")).rows[0].n,0);

 await profile(late.id,[digest(late.id+'a'),digest(late.id+'b')]);await activity(late.id,3);now=start+15*DAY;assert.equal(await referrals.qualify(late.id),false);assert.equal((await referrals.state(late.id)).incomingStatus,'expired');const expiredFunnel=await referrals.state(owner.id);assert.ok(expiredFunnel.expired>=1);assert.equal(expiredFunnel.total,expiredFunnel.qualified+expiredFunnel.pending+expiredFunnel.expired);
 const stats=await admin.dashboard('admin');assert.equal(stats.qualified,10);assert.equal(stats.years,1);assert.equal(stats.applications,1);
 await assert.rejects(admin.update('admin',{...stats.settings,b2cBps:10001}),{code:'ADMIN_INVALID_INPUT'});
 await assert.rejects(admin.update('admin',{...stats.settings,windowDays:3,qualificationDays:4}),{code:'ADMIN_INVALID_INPUT'});
 const changed=await admin.update('admin',{...stats.settings,b2cBps:2625,minPortfolio:3,qualificationDays:4});assert.equal(changed.settings.b2cBps,2625);
 await assert.rejects(admin.update('admin',{...stats.settings,b2cBps:2500}),{code:'ADMIN_REFERRAL_STALE'});
 const beforeChange=await referrals.state(late.id);assert.equal(beforeChange.terms.minPortfolio,3);assert.equal(beforeChange.incoming.minPortfolio,2);assert.equal(beforeChange.incoming.qualificationDays,3);assert.equal(beforeChange.incoming.revision,stats.settings.revision);assert.equal(beforeChange.incomingStatus,'expired');
 const nextInvited=await make(code),nextState=await referrals.state(nextInvited.id);assert.equal(nextState.incoming.minPortfolio,3);assert.equal(nextState.incoming.qualificationDays,4);assert.equal(nextState.incoming.revision,changed.settings.revision);assert.equal(nextState.incomingStatus,'pending');
 assert.equal((await admin.simulations('admin')).items.find(x=>x.id===a.id).rateBps,2500);
 const oldTerms=(await pool.query('SELECT terms FROM sb78.referral_attributions WHERE invitee_user_id=$1',[members[0].id])).rows[0].terms;assert.equal(oldTerms.b2cBps,2500);
 assert.equal((await admin.update('admin',{...changed.settings,b2cBps:2500,minPortfolio:2,qualificationDays:3,enabled:false})).settings.enabled,false);
 console.log('Referral qualification: confirmed registration, profile/photo/activity proof, duplicate rejection, 9/10 threshold, concurrent one-year grant, cap, application review, immutable B2B attribution, synthetic isolated commission/refunds and private ACL verified.');
}finally{
 await pool.query("UPDATE sb78.referral_settings SET enabled=false WHERE id='main'");await pool.end();
}
