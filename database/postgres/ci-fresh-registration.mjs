import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createFreshRegistrationService} from '../../server/russian-fresh-account.js';
import {USER_LEGAL_VERSION} from '../../shared/legal-version.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Integration test must run only in disposable CI');
const pool=createRussianPostgresPool();
const id=randomUUID(),other=randomUUID(),email='fresh-'+id+'@example.test';
let now=Date.parse('2026-12-14T00:00:00Z');
const auth={signUpEmail:async()=>({confirmationRequired:true}),verifyUserToken:async(token)=>{
 if(token==='confirmed')return {provider:'supabase',providerUserId:id,email};
 if(token==='different')return {provider:'supabase',providerUserId:other,email:'wrong@example.test'};
 throw Object.assign(new Error('LOCAL_AUTH_DENIED'),{code:'LOCAL_AUTH_DENIED'});
}};
const service=createFreshRegistrationService({pool,auth,secret:'synthetic-ci-intent-key-32-characters',now:()=>now});
const form={email,password:'DemoPassword2026',name:'Тестовый Спортсмен',gender:'male',city:'khb',adultConfirmed:true,termsAccepted:true,personalDataAccepted:true,legalVersion:USER_LEGAL_VERSION};
try{
 const first=await service.begin(form);
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM sb78.users')).rows[0].n,0);
 await assert.rejects(service.complete({intentId:first.intentId,accessToken:'unverified'}),{code:'LOCAL_AUTH_DENIED'});
 await assert.rejects(service.complete({intentId:first.intentId,accessToken:'different'}),{code:'FRESH_INTENT_NOT_AVAILABLE'});
 const second=await service.begin({...form,name:'Атлет Повтор'});
 const outcomes=await Promise.all([first,second].map(intent=>service.complete({intentId:intent.intentId,accessToken:'confirmed'})));
 assert.equal(outcomes.filter(x=>x.created).length,1);
 assert.equal(outcomes.every(x=>x.uid===id),true);
 const profile=(await pool.query('SELECT raw_profile FROM sb78.users WHERE id=$1',[id])).rows[0].raw_profile;
 assert.equal(profile.locationName,'Хабаровск');
 for(const field of ['rating','totalWorkouts','totalDailyMedals','dailyMedalStreak'])assert.equal(profile[field],0);
 for(const field of ['friendIds','likedUserIds','photoPortfolio','matchIds'])assert.deepEqual(profile[field],[]);
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM sb78.user_identities')).rows[0].n,1);
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM sb78.legal_acceptances')).rows[0].n,2);
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM sb78.public_dissemination_consents')).rows[0].n,0);
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM sb78.feed_posts')).rows[0].n,0);
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM sb78.chats')).rows[0].n,0);
 const consumed=await service.complete({intentId:first.intentId,accessToken:'confirmed'});
 assert.equal(consumed.created,false);
 // Actual email uniqueness cannot silently attach a different authenticated identity.
 const conflict=await service.begin(form);
 const wrongIdentity=createFreshRegistrationService({pool,auth:{...auth,verifyUserToken:async()=>({provider:'supabase',providerUserId:other,email})},secret:'synthetic-ci-intent-key-32-characters',now:()=>now});
 await assert.rejects(wrongIdentity.complete({intentId:conflict.intentId,accessToken:'confirmed'}),{code:'FRESH_ACCOUNT_CONFLICT'});
 now+=25*3600000;
 await assert.rejects(service.complete({intentId:conflict.intentId,accessToken:'confirmed'}),{code:'FRESH_INTENT_EXPIRED'});
 console.log('Fresh signup: confirmed identity, atomic account+consents, concurrent idempotency, empty feed and no legacy linking verified.');
}finally{await pool.end();}
