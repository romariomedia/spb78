import {trainingDay} from '../shared/cities.js';
const DAY=86400000;
export const medalConfig=Object.freeze({bronze:{workouts:0,days:5},silver:{workouts:3,days:7},gold:{workouts:5,days:30}});
const blank=()=>({bronze:0,silver:0,gold:0});
export const medalDay=at=>trainingDay({locationName:'Санкт-Петербург'},at);
const yesterday=day=>new Date(Date.parse(day+'T00:00:00Z')-DAY).toISOString().slice(0,10);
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
 // A cycle cannot reuse days from an already issued reward; only the contiguous
 // tail up to today/yesterday counts. An interrupted streak starts anew.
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
 const {rows:[w]}=await db.query(`WITH unique_credits AS (
  SELECT min(credited_at) AS credited_at FROM sb78.training_credits WHERE user_id=$1 AND credited_at<=$2 GROUP BY training_id
 ) SELECT count(*)::int AS total,count(*) FILTER(WHERE credited_at>=$3)::int AS cycle,
  count(*) FILTER(WHERE credited_at<=$4)::int AS previous,max(credited_at) AS last_workout FROM unique_credits`,[uid,asOf,new Date(start),new Date(rewardAt)]);
 const tier=lastReward?.tier==='gold'||lastReward?.tier==='silver'?'gold':lastReward?.tier==='bronze'&&w.previous>0?'silver':'bronze';
 return {tier,cycleDays,cycleWorkouts:w.cycle,totals,cyclesCompleted,lastClaimDayKey:lastClaim?.day??null,lastClaimTimestamp:lastClaim?new Date(lastClaim.created_at).getTime():null,lastWorkoutDayKey:w.last_workout?medalDay(new Date(w.last_workout).getTime()):null,hasWorkoutEver:w.total>0};
}
export const totalMedals=p=>Object.values(p.totals).reduce((a,b)=>a+b,0);
