import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianRewards,createRussianRewardsAdmin} from '../../server/russian-rewards.js';
import {BETA_END} from '../../shared/access-policy.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),a=randomUUID(),b=randomUUID(),c=randomUUID();
let clock=BETA_END-1;
const sportId={rewards:async()=>({rewards:[]}),redeem:async()=>{throw Error('Unexpected medal code');}};
const rewards=createRussianRewards({pool,sportId,now:()=>clock});
const admin=createRussianRewardsAdmin({pool,now:()=>clock,requireAdmin:async token=>token==='fixture'?{authorized:true,email:'admin@example.test'}:null});
const stock={id:randomUUID(),tier:7,category:'premium',title:'Synthetic 5 days',description:'Synthetic inventory only',location:'Online',premiumDays:5,confirmedAvailable:true};
const promo={requestId:randomUUID(),userId:a,days:7,title:'Synthetic partner promo'};
try{
 for(const [id,n] of [[a,28],[b,7],[c,0]])await pool.query("INSERT INTO sb78.users(id,display_name,status,premium_until,raw_profile) VALUES($1,'Synthetic rewards user','active',$2,$3::jsonb)",[id,new Date(BETA_END+30*86400000),JSON.stringify({totalWorkouts:n})]);
 await assert.rejects(admin.state('user'),{code:'ADMIN_ACCESS_DENIED'});
 assert.equal((await admin.state('fixture')).stock.length,3);
 await assert.rejects(admin.addStock('user',stock),{code:'ADMIN_ACCESS_DENIED'});
 await assert.rejects(admin.addStock('fixture',{...stock,confirmedAvailable:false}),{code:'ADMIN_INVALID_INPUT'});
 assert.equal((await admin.addStock('fixture',stock)).created,true);
 assert.equal((await admin.addStock('fixture',stock)).created,false);
 const p=await admin.issuePromo('fixture',promo);
 assert.equal((await admin.issuePromo('fixture',promo)).code,p.code);
 await assert.rejects(admin.issuePromo('fixture',{...promo,days:8}),{code:'ADMIN_REWARD_CONFLICT'});
 assert.equal((await rewards.promos(a)).promos.length,1);
 assert.equal((await rewards.promos(b)).promos.length,0);
 await admin.setEnabled('fixture',{enabled:true});
 await assert.rejects(rewards.open(a,{tierIndex:0}),{code:'SOCIAL_BOX_NOT_AVAILABLE'});
 await assert.rejects(rewards.redeem(a,{code:p.code}),{code:'SOCIAL_REWARD_NOT_AVAILABLE'});
 clock=BETA_END;
 await assert.rejects(rewards.redeem(b,{code:p.code}),{code:'SOCIAL_REWARD_NOT_FOUND'});
 const redeem=await Promise.allSettled([rewards.redeem(a,{code:p.code}),rewards.redeem(a,{code:p.code})]);
 assert.equal(redeem.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(redeem.find(x=>x.status==='fulfilled').value.premiumUntil,new Date(BETA_END+37*86400000).toISOString());
 await assert.rejects(rewards.open(c,{tierIndex:0}),{code:'SOCIAL_BOX_PROGRESS_REQUIRED'});
 await assert.rejects(rewards.open(a,{tierIndex:1}),{code:'SOCIAL_BOX_OUT_OF_STOCK'});
 const pair=await Promise.allSettled([rewards.open(a,{tierIndex:0}),rewards.open(b,{tierIndex:0})]);
 assert.equal(pair.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(pair.find(x=>x.status==='rejected').reason.code,'SOCIAL_BOX_OUT_OF_STOCK');
 const winner=pair[0].status==='fulfilled'?a:b,loser=winner===a?b:a;
 const won=pair.find(x=>x.status==='fulfilled').value;
 assert.equal(won.reward.category,'premium');assert.equal(won.promo.days,5);
 assert.equal((await rewards.state(loser)).rewardItems.length,0);
 assert.equal((await rewards.state(winner)).claimedBoxTiers[0],7);
 await assert.rejects(rewards.open(winner,{tierIndex:0}),{code:'SOCIAL_BOX_ALREADY_CLAIMED'});
 await assert.rejects(rewards.redeem(loser,{code:won.promo.code}),{code:'SOCIAL_REWARD_NOT_FOUND'});
 assert.equal((await rewards.redeem(winner,{code:won.promo.code})).days,5);
 // Simulate account deletion without erasing the consumed stock marker.
 // The runtime cannot delete users/claims directly; remove the owning profile
 // through the existing privacy lifecycle only when supported. Assert the marker
 // independently and that already-consumed stock cannot be issued again.
 const used=await pool.query('SELECT consumed_at FROM sb78.box_stock WHERE id=$1',[stock.id]);
 assert.ok(used.rows[0].consumed_at);
 assert.deepEqual((await admin.state('fixture')).stock.find(x=>x.tier===7),{tier:7,total:1,available:0});
 await assert.rejects(rewards.open(loser,{tierIndex:0}),{code:'SOCIAL_BOX_OUT_OF_STOCK'});
 await admin.setEnabled('fixture',{enabled:false});
 await assert.rejects(rewards.open(a,{tierIndex:2}),{code:'SOCIAL_BOX_NOT_AVAILABLE'});
 console.log('Rewards launch, inventory, ownership and concurrent redemption integration passed');
}finally{await pool.end();}
