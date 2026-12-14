import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianSportIdService} from '../../server/russian-sport-id.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool();
const a=randomUUID(),b=randomUUID();
let clock=Date.parse('2026-12-20T12:00:00Z');
const service=createRussianSportIdService({pool,now:()=>clock});
try{
 for(const id of [a,b])await pool.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic athlete','active')",[id]);
 const first=await Promise.all([service.claim(a),service.claim(a)]);
 assert.equal(first.filter(r=>r.rewardGiven).length,1);
 let result;
 for(let i=1;i<=6;i++){clock+=86400000;result=await service.claim(a);}
 assert.equal(result.medals,7);
 assert.equal(result.promo.days,5);
 const code=result.promo.code;
 assert.equal((await service.rewards(a)).rewards.length,1);
 assert.deepEqual((await service.rewards(b)).rewards,[]);
 await assert.rejects(service.redeem(a,{code}),{code:'SOCIAL_REWARD_NOT_AVAILABLE'});
 clock=Date.parse('2027-01-01T00:00:00+03:00');
 await assert.rejects(service.redeem(b,{code}),{code:'SOCIAL_REWARD_NOT_FOUND'});
 await pool.query('UPDATE sb78.users SET premium_until=$2 WHERE id=$1',[a,new Date(clock+12*86400000)]);
 const redeemed=await Promise.allSettled([service.redeem(a,{code}),service.redeem(a,{code})]);
 assert.equal(redeemed.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(redeemed.find(r=>r.status==='rejected').reason.code,'SOCIAL_REWARD_ALREADY_REDEEMED');
 assert.equal(redeemed.find(r=>r.status==='fulfilled').value.premiumUntil,new Date(clock+17*86400000).toISOString());
 assert.ok((await service.rewards(a)).rewards[0].redeemedAt);
 const reset=await service.claim(a);
 assert.equal(reset.streak,1);
 assert.equal(reset.medals,8);
 console.log('Sport ID integration passed');
}finally{await pool.end();}
