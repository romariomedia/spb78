import {randomUUID} from 'node:crypto';
const DAY=86400000;
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const outcomes=['cleared','follow_up'];
const view=r=>({id:r.id,userId:r.user_id,trainingId:r.training_id,kind:r.kind,evidenceCount:r.evidence_count,occurredAt:r.occurred_at.toISOString(),reviewedAt:r.reviewed_at?.toISOString()??null,outcome:r.outcome});
// Called only while the server holds the relevant account row lock.
export async function recordTrainingSignal(db,{uid,trainingId,kind,at,count}){
 const date=new Date(at),cooldown=['location_conflict','mock_location'].includes(kind)?0:7*DAY;
 await db.query(`INSERT INTO sb78.training_integrity_signals(id,user_id,training_id,kind,signal_day,occurred_at,evidence_count)
 SELECT $1::uuid,$2::varchar,$3::varchar,$4::text,$5::date,$6::timestamptz,$7::integer
 WHERE NOT EXISTS(SELECT 1 FROM sb78.training_integrity_signals WHERE user_id=$2::varchar AND kind=$4::text AND occurred_at BETWEEN $8::timestamptz AND $6::timestamptz)
 ON CONFLICT(user_id,kind,signal_day) DO NOTHING`,[randomUUID(),uid,trainingId,kind,date.toISOString().slice(0,10),date,count,new Date(at-cooldown)]);
}
// Patterns are review prompts only. Regular training partners and solo
// activity can be entirely legitimate. Only real ledger grants are counted.
export async function inspectTrainingCredit(db,{uid,trainingId,at}){
 const {rows:[current]}=await db.query("SELECT array_agg(user_id ORDER BY user_id) AS attendees FROM sb78.training_members WHERE training_id=$1 AND status='joined' AND checked_in_at IS NOT NULL",[trainingId]);
 const attendees=current.attendees??[];
 if(!attendees.includes(uid)||attendees.length<1||attendees.length>2)return;
 const {rows:[r]}=await db.query(`SELECT count(DISTINCT c.training_id)::int AS n
 FROM sb78.training_credits c
 JOIN LATERAL (SELECT array_agg(m.user_id ORDER BY m.user_id) AS attendees FROM sb78.training_members m
 WHERE m.training_id=c.training_id AND m.status='joined' AND m.checked_in_at IS NOT NULL) a ON a.attendees=$4::varchar[]
 WHERE c.user_id=$1 AND c.credited_at BETWEEN $2 AND $3`,[uid,new Date(at-14*DAY),new Date(at),attendees]);
 if(r.n>=5)await recordTrainingSignal(db,{uid,trainingId,at,kind:attendees.length===1?'repeated_solo':'repeated_pair',count:Math.min(r.n,100)});
}
export function createTrainingIntegrityAdmin({pool,requireAdmin,now=Date.now}){
 async function authorize(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 return Object.freeze({
  async list(token,{filter='pending',cursor=null}={}){
   await authorize(token);
   if(!['pending','reviewed','all'].includes(filter)||cursor!==null&&!uuid(cursor))throw fail('ADMIN_INVALID_INPUT');
   const at=now();
   const {rows}=await pool.query(`SELECT * FROM sb78.training_integrity_signals s
    WHERE occurred_at>$1 AND occurred_at<=$2
     AND ($3='all' OR ($3='pending' AND reviewed_at IS NULL) OR ($3='reviewed' AND reviewed_at IS NOT NULL))
     AND ($4::uuid IS NULL OR (s.occurred_at,s.id)<(SELECT occurred_at,id FROM sb78.training_integrity_signals WHERE id=$4))
    ORDER BY occurred_at DESC,id DESC LIMIT 26`,[new Date(at-30*DAY),new Date(at),filter,cursor]);
   const items=rows.slice(0,25).map(view);
   return {items,nextCursor:rows.length>25?items.at(-1).id:null};
  },
  async review(token,{id,outcome,confirmed}={}){
   const email=await authorize(token);
   if(!uuid(id)||!outcomes.includes(outcome)||confirmed!==true)throw fail('ADMIN_INVALID_INPUT');
   const db=await pool.connect();
   try{
    await db.query('BEGIN');
    const at=now();
    const {rows:[row]}=await db.query('SELECT * FROM sb78.training_integrity_signals WHERE id=$1 AND occurred_at>$2 AND occurred_at<=$3 FOR UPDATE',[id,new Date(at-30*DAY),new Date(at)]);
    if(!row)throw fail('ADMIN_INTEGRITY_NOT_FOUND',404);
    if(row.outcome&&row.outcome!==outcome)throw fail('ADMIN_INTEGRITY_CONFLICT',409);
    if(row.outcome){await db.query('COMMIT');return {...view(row),changed:false};}
    const {rows:[updated]}=await db.query('UPDATE sb78.training_integrity_signals SET reviewed_at=$2,outcome=$3 WHERE id=$1 RETURNING *',[id,new Date(at),outcome]);
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,after_snapshot) VALUES($1,$2,$3,$4,$5,$6::jsonb)',[randomUUID(),email,'training_integrity_review','training_integrity',id,JSON.stringify({outcome})]);
    await db.query('COMMIT');return {...view(updated),changed:true};
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  }
 });
}
