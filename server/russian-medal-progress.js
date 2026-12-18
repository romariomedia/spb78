import {trainingDay} from '../shared/cities.js';
import {randomUUID} from 'node:crypto';
import {MEDAL_POLICY,goldWindowStart,shiftMedalDay} from '../shared/medal-policy.js';
export const medalConfig=MEDAL_POLICY;
const blank=()=>({bronze:0,silver:0,gold:0});
export const medalDay=at=>trainingDay({locationName:'Санкт-Петербург'},at);
const yesterday=day=>shiftMedalDay(day,-1);
const startOfDay=day=>Date.parse(day+'T00:00:00+03:00');
/** Immutable claims/rewards/credits are the only authority for NEW awards.
 * The caller holds a lock on the user row across calculation and mutation.
 * At most one claim per day; no GPS history or unverified aggregate is needed.
 */
export async function confirmedMedalProgress(db,uid,at){
 const today=medalDay(at),asOf=new Date(at);
 const {rows:claims}=await db.query('SELECT claim_day::text AS day,tier,created_at FROM sb78.daily_medal_claims WHERE user_id=$1 AND claim_day<=$2 AND created_at<=$3 ORDER BY claim_day DESC',[uid,today,asOf]);
 const {rows:rewards}=await db.query('SELECT claim_day::text AS day,tier,created_at FROM sb78.medal_rewards WHERE user_id=$1 AND claim_day<=$2 AND created_at<=$3 ORDER BY claim_day DESC',[uid,today,asOf]);
 const lastClaim=claims[0],lastReward=rewards[0],totals=blank(),cyclesCompleted=blank();
 for(const x of claims)totals[x.tier]++;
 for(const x of rewards)cyclesCompleted[x.tier]++;
 // Bronze/Silver use the contiguous tail up to today/yesterday. Gold replaces
 // this calculation below with a rolling window excluding previously used days.
 let cycleDays=0,firstDay=null,expected=lastClaim?.day;
 if(expected===today||expected===yesterday(today)){
  for(const x of claims){
   if(x.day!==expected||(lastReward&&x.day<=lastReward.day))break;
   firstDay=x.day;cycleDays++;expected=yesterday(expected);
  }
 }
 let start=startOfDay(firstDay??today);
 const rewardAt=lastReward?new Date(lastReward.created_at).getTime():0;
 // Include a workout completed after the prior reward on its final day only
 // while the login streak is uninterrupted. Never reuse workouts from a prior award.
 if(lastReward&&((firstDay&&yesterday(firstDay)===lastReward.day)||(!firstDay&&lastClaim?.day===lastReward.day&&(lastClaim.day===today||lastClaim.day===yesterday(today)))))start=rewardAt+1;
 start=Math.max(start,rewardAt+1);
 // Earliest record wins even if old imported data contains duplicate training IDs.
 const gold=lastReward?.tier==='gold'||lastReward?.tier==='silver';
 if(gold){
  const window=goldWindowStart(today),afterAward=shiftMedalDay(lastReward.day,1);
  firstDay=window>afterAward?window:afterAward;
  cycleDays=claims.filter(x=>x.day>=firstDay&&x.tier==='gold').length;
  start=startOfDay(firstDay);
 }
 const {rows:[w]}=await db.query(`WITH unique_credits AS (
  SELECT min(credited_at) AS credited_at FROM sb78.training_credits WHERE user_id=$1 AND credited_at<=$2 GROUP BY training_id
 ) SELECT count(*)::int AS total,count(*) FILTER(WHERE credited_at>=$3)::int AS cycle,
  count(*) FILTER(WHERE credited_at<=$4)::int AS previous,max(credited_at) AS last_workout FROM unique_credits`,[uid,asOf,new Date(start),new Date(rewardAt)]);
 const tier=gold?'gold':lastReward?.tier==='bronze'&&w.previous>0?'silver':'bronze';
 return {tier,cycleDays,cycleWorkouts:w.cycle,totals,cyclesCompleted,lastClaimDayKey:lastClaim?.day??null,lastClaimTimestamp:lastClaim?new Date(lastClaim.created_at).getTime():null,lastWorkoutDayKey:w.last_workout?medalDay(new Date(w.last_workout).getTime()):null,hasWorkoutEver:w.total>0};
}
export const totalMedals=p=>Object.values(p.totals).reduce((a,b)=>a+b,0);

/** Only under the user-row lock, once today's login exists and both criteria hold. */
export async function grantMedalReward(db,uid,at,progress){
 const tier=progress.tier,cfg=medalConfig[tier],today=medalDay(at);
 if(progress.lastClaimDayKey!==today||progress.cycleDays<cfg.loginDays||progress.cycleWorkouts<cfg.workouts)return null;
 const code='SB-'+randomUUID().replace(/-/g,'').slice(0,16).toUpperCase();
 const result=await db.query('INSERT INTO sb78.medal_rewards(code,user_id,claim_day,tier,premium_days,created_at) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(user_id,claim_day) DO NOTHING RETURNING code',[code,uid,today,tier,cfg.rewardDays,new Date(at)]);
 return result.rowCount?{code,days:cfg.rewardDays,source:'streak',ownerId:uid,createdAt:new Date(at).toISOString()}:null;
}
