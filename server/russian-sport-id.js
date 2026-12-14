import {randomUUID} from 'node:crypto';
import {trainingDay} from '../shared/cities.js';
const config={bronze:{workouts:0,days:5},silver:{workouts:3,days:7},gold:{workouts:5,days:30}};
const initial=()=>({tier:'bronze',cycleDays:0,cycleWorkouts:0,totals:{bronze:0,silver:0,gold:0},cyclesCompleted:{bronze:0,silver:0,gold:0},lastClaimDayKey:null,hasWorkoutEver:false});
const fail=(code,status)=>Object.assign(Error(code),{code,status});
export function createRussianSportIdService({pool,now=Date.now}){
 return {async claim(uid){
  const db=await pool.connect();
  try{
   await db.query('BEGIN');
   const {rows:[u]}=await db.query("SELECT raw_profile FROM sb78.users WHERE id=$1 AND status='active' FOR UPDATE",[uid]);
   if(!u||u.raw_profile?.isSuspended===true)throw fail('SOCIAL_ACCESS_DENIED',403);
   const at=now(),today=trainingDay({locationName:'Санкт-Петербург'},at);
   const yesterday=new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10);
   const raw=u.raw_profile||{},p=raw.medalProgress||initial();
   const total=x=>Object.values(x.totals).reduce((a,b)=>a+Number(b||0),0);
   const tier=p.tier,cfg=config[tier];
   const inserted=await db.query('INSERT INTO sb78.daily_medal_claims(user_id,claim_day,tier) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING claim_day',[uid,today,tier]);
   if(!inserted.rowCount){await db.query('COMMIT');return {progress:p,medals:total(p),streak:p.cycleDays,rewardGiven:false,promoted:false,newTier:tier,promo:null};}
   const reset=p.lastClaimDayKey&&p.lastClaimDayKey!==yesterday;
   const next={...p,cycleDays:(reset?0:Number(p.cycleDays||0))+1,cycleWorkouts:reset?(p.lastWorkoutDayKey===today?1:0):Number(p.cycleWorkouts||0),lastClaimDayKey:today,lastClaimTimestamp:at,hasWorkoutEver:p.hasWorkoutEver||Number(raw.totalWorkouts||0)>0,totals:{...p.totals,[tier]:Number(p.totals[tier]||0)+1}};
   let promo=null;
   if(next.cycleDays>=7&&next.cycleWorkouts>=cfg.workouts){
    const code='SB-'+randomUUID().replace(/-/g,'').slice(0,16).toUpperCase();
    await db.query('INSERT INTO sb78.medal_rewards(code,user_id,claim_day,tier,premium_days) VALUES($1,$2,$3,$4,$5)',[code,uid,today,tier,cfg.days]);
    promo={code,days:cfg.days,source:'streak',ownerId:uid,createdAt:new Date(at).toISOString()};
    next.cyclesCompleted={...p.cyclesCompleted,[tier]:Number(p.cyclesCompleted[tier]||0)+1};
    next.tier=tier==='bronze'&&next.hasWorkoutEver?'silver':tier==='silver'?'gold':tier;
    next.cycleDays=0;next.cycleWorkouts=0;
   }
   const medals=total(next);
   await db.query('UPDATE sb78.users SET raw_profile=raw_profile || $2::jsonb,updated_at=now() WHERE id=$1',[uid,JSON.stringify({medalProgress:next,totalDailyMedals:medals,dailyMedalStreak:next.cycleDays,medalTier:next.tier,lastClaimedDate:today,lastLoginTimestamp:at})]);
   await db.query('COMMIT');
   return {progress:next,medals,streak:next.cycleDays,rewardGiven:true,tierEarned:tier,promoted:next.tier!==tier,newTier:next.tier,promo};
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 }};
}
