export async function boxPolicy(db,at){
 const {rows:[r]}=await db.query('SELECT * FROM sb78.box_policy WHERE effective_at<=$1 ORDER BY effective_at DESC,revision DESC LIMIT 1',[new Date(at)]);
 if(!r)throw Error('BOX_POLICY_MISSING');
 return {revision:r.revision,trialDays:r.trial_days,goals:[r.first_goal,r.second_goal,r.third_goal],monthlyKopecks:Number(r.monthly_kopecks)};
}
export function validBoxPolicy(v){
 const g=v?.goals;
 return Number.isSafeInteger(v?.revision)&&v.revision>=1&&Number.isSafeInteger(v.trialDays)&&v.trialDays>=3&&v.trialDays<=365&&
  Array.isArray(g)&&g.length===3&&g.every(Number.isSafeInteger)&&g[0]>0&&g[0]<g[1]&&g[1]<g[2]&&g[2]<=v.trialDays&&
  Number.isSafeInteger(v.monthlyKopecks)&&v.monthlyKopecks>=0&&v.monthlyKopecks<=10000000000;
}
// Only confirmed external costs qualify. Premium is an internal grant.
export const unitCost="CASE WHEN s.category='premium' THEN 0 ELSE (SELECT k.cost_kopecks FROM sb78.box_cost_events k WHERE k.stock_id=s.id ORDER BY k.revision DESC LIMIT 1) END";
export async function boxBudget(db,at){
 const policy=await boxPolicy(db,at);
 const {rows:[r]}=await db.query(`
  WITH m AS (SELECT date_trunc('month',$1::timestamptz AT TIME ZONE 'Europe/Moscow') AS starts),
  costs AS (SELECT b.kopecks AS reserved, ${unitCost} AS current_cost
   FROM sb78.box_stock s LEFT JOIN sb78.box_reservations b ON b.stock_id=s.id CROSS JOIN m
   WHERE s.consumed_at >= (m.starts AT TIME ZONE 'Europe/Moscow')
    AND s.consumed_at < ((m.starts+interval '1 month') AT TIME ZONE 'Europe/Moscow'))
  SELECT coalesce(sum(greatest(reserved,current_cost)),0) AS spent,
   count(*) FILTER(WHERE current_cost IS NULL)::int AS unknown FROM costs`,[new Date(at)]);
 const spentKopecks=Number(r.spent);
 if(!Number.isSafeInteger(spentKopecks))throw Error('BOX_BUDGET_INVALID');
 return {...policy,spentKopecks,unknown:r.unknown,remainingKopecks:r.unknown?0:Math.max(0,policy.monthlyKopecks-spentKopecks)};
}
