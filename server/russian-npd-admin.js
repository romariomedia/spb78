import {createHash,randomUUID} from 'node:crypto';

const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const ref=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{6,128}$/.test(v);
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const factKey=id=>'npd:fact:'+id;
const receiptKey=(id,revision)=>'npd:receipt:'+id+':'+revision;
const factFilter="b.event_type IN ('npd_payment_confirmed','npd_refund_confirmed') AND b.id ~ '^npd:fact:[a-f0-9]{64}$' AND b.payload->'test'='false'::jsonb AND b.payload->>'source'='provider_verified' AND b.currency='RUB'";
const latest="LEFT JOIN LATERAL (SELECT r.payload,r.created_at FROM sb78.billing_ledger r WHERE r.event_type='npd_receipt_recorded' AND r.payload->>'factId'=substring(b.id from 10) ORDER BY (r.payload->>'revision')::int DESC LIMIT 1) e ON true";
const select="SELECT b.id,b.event_type,b.subject_type,b.amount_rub,b.created_at,b.payload,e.payload AS receipt,e.created_at AS recorded_at FROM sb78.billing_ledger b "+latest+" WHERE "+factFilter;
async function tx(pool,fn){
 const db=await pool.connect();try{await db.query('BEGIN');const result=await fn(db);await db.query('COMMIT');return result;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
}
function view(r){
 return {id:r.id.slice(9),kind:r.event_type==='npd_payment_confirmed'?'payment':'refund',product:r.subject_type,provider:r.payload.provider,operationId:r.payload.operationId,parentFactId:r.payload.parentFactId??null,buyer:r.payload.buyer,amountKopecks:Math.round(Number(r.amount_rub)*100),occurredAt:r.created_at.toISOString(),receipt:r.receipt?{revision:r.receipt.revision,reference:r.receipt.reference,delivered:r.receipt.delivered,recordedAt:r.recorded_at.toISOString()}:null};
}
/**
 * Internal append-only handoff. ONLY call from a server-side adapter after it
 * independently verified the provider operation, amount, payer and live mode.
 * Not an HTTP handler and never accepts a webhook or browser payload directly.
 * Call the InTransaction variant in the same DB transaction as fulfillment
 * (or consume a durable outbox with retries). A financial fact is NOT a fiscal
 * receipt. Receipt evidence is separate.
 */
export async function appendVerifiedNpdFactInTransaction(db,input){
 const {operationId,provider,kind,product,buyer,amountKopecks,occurredAt,parentFactId=null,test}=input??{};
 const at=new Date(occurredAt);
 if(test!==false||!['payment','refund'].includes(kind)||!['premium','business'].includes(product)||!['individual','business'].includes(buyer)||
    !['yookassa','robokassa','bank_transfer'].includes(provider)||provider!=='bank_transfer'&&buyer!=='individual'||product==='premium'&&buyer!=='individual'||
    !ref(operationId)||!integer(amountKopecks,1,1000000000)||typeof occurredAt!=='string'||!Number.isFinite(at.getTime())||
    (kind==='refund'?!hex(parentFactId):parentFactId!==null))throw fail('NPD_FACT_INVALID');
 const id=hash([provider,kind,operationId]),key=factKey(id);
 const payload={source:'provider_verified',test:false,provider,kind,operationId,buyer,parentFactId};
  // Lock on original payment before any refund, including simultaneous partial refunds.
  await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[factKey(parentFactId??id)]);
  const {rows:[prior]}=await db.query('SELECT * FROM sb78.billing_ledger WHERE id=$1',[key]);
  if(prior){
   if(prior.event_type!=='npd_'+kind+'_confirmed'||prior.subject_type!==product||Math.round(Number(prior.amount_rub)*100)!==amountKopecks||
      prior.created_at.getTime()!==at.getTime()||Object.keys(payload).some(k=>prior.payload[k]!==payload[k]))throw fail('NPD_FACT_CONFLICT',409);
   return {id,created:false};
  }
  if(kind==='refund'){
   const {rows:[original]}=await db.query("SELECT * FROM sb78.billing_ledger b WHERE "+factFilter+" AND id=$1 AND event_type='npd_payment_confirmed'",[factKey(parentFactId)]);
   if(!original||original.payload.provider!==provider||original.payload.buyer!==buyer||original.subject_type!==product||at<original.created_at)throw fail('NPD_REFUND_INVALID',409);
   const {rows:[r]}=await db.query("SELECT COALESCE(sum(amount_rub)*100,0) AS refunded FROM sb78.billing_ledger b WHERE "+factFilter+" AND event_type='npd_refund_confirmed' AND payload->>'parentFactId'=$1",[parentFactId]);
   if(Number(r.refunded)+amountKopecks>Math.round(Number(original.amount_rub)*100))throw fail('NPD_REFUND_INVALID',409);
  }
  await db.query('INSERT INTO sb78.billing_ledger(id,event_type,subject_type,amount_rub,currency,payment_id,created_at,payload) VALUES($1,$2,$3,$4,\'RUB\',$5,$6,$7::jsonb)',[key,'npd_'+kind+'_confirmed',product,(amountKopecks/100).toFixed(2),operationId,at,JSON.stringify(payload)]);
  return {id,created:true};
}
export function appendVerifiedNpdFact({pool},input){return tx(pool,db=>appendVerifiedNpdFactInTransaction(db,input));}
export function createRussianNpdAdmin({pool,requireAdmin,now=Date.now}={}){
 if(!pool||typeof requireAdmin!=='function')throw fail('ADMIN_CONFIG_REQUIRED',503);
 async function authorize(token){const s=await requireAdmin(token);if(s?.authorized!==true||!s.email)throw fail('ADMIN_ACCESS_DENIED',403);return s.email;}
 return Object.freeze({
  async list(token,{cursor=null,filter='attention'}={}){
   await authorize(token);
   if(cursor!==null&&!hex(cursor)||!['all','attention','recorded'].includes(filter))throw fail('ADMIN_INVALID_INPUT');
   const {rows}=await pool.query(select+" AND ($1::text IS NULL OR b.id>$1) AND ($2='all' OR $2='attention' AND (e.payload IS NULL OR e.payload->'delivered'='false'::jsonb) OR $2='recorded' AND e.payload->'delivered'='true'::jsonb) ORDER BY b.id LIMIT 26",[cursor?factKey(cursor):null,filter]);
   return {items:rows.slice(0,25).map(view),nextCursor:rows.length>25?rows[24].id.slice(9):null,mode:'evidence_only'};
  },
  async record(token,{id,revision,reference,delivered,confirmed}={}){
   const email=await authorize(token);
   if(!hex(id)||!integer(revision,0,1000000000)||!ref(reference)||typeof delivered!=='boolean'||confirmed!==true)throw fail('ADMIN_INVALID_INPUT');
   return tx(pool,async db=>{
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[factKey(id)]);
    const {rows:[r]}=await db.query(select+' AND b.id=$1',[factKey(id)]);
    if(!r)throw fail('ADMIN_NPD_NOT_FOUND',404);
    const old=r.receipt;
    if(old?.revision===revision+1&&old.reference===reference&&old.delivered===delivered)return view(r);
    if((old?.revision??0)!==revision)throw fail('ADMIN_NPD_CONFLICT',409);
    // Do not silently downgrade delivery evidence. Corrections belong to a
    // separate provider-confirmed refund fact, not an edit of history.
    if(old?.delivered)throw fail('ADMIN_NPD_CONFLICT',409);
    if(r.event_type==='npd_payment_confirmed'){
     await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['npd:receipt-reference:'+reference]);
     const duplicate=await db.query("SELECT 1 FROM sb78.billing_ledger e JOIN sb78.billing_ledger b ON b.id='npd:fact:'||(e.payload->>'factId') WHERE e.event_type='npd_receipt_recorded' AND b.event_type='npd_payment_confirmed' AND e.payload->>'reference'=$1 AND e.payload->>'factId'<>$2 LIMIT 1",[reference,id]);
     if(duplicate.rowCount)throw fail('ADMIN_NPD_CONFLICT',409);
    }
    const next={factId:id,revision:revision+1,reference,delivered,evidence:'admin_attested'};
    const timestamp=new Date(now());
    await db.query("INSERT INTO sb78.billing_ledger(id,event_type,subject_type,created_at,payload) VALUES($1,'npd_receipt_recorded','npd',$2,$3::jsonb)",[receiptKey(id,next.revision),timestamp,JSON.stringify(next)]);
    await db.query("INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,after_snapshot) VALUES($1,$2,'npd.receipt.record','npd',$3,$4::jsonb)",[randomUUID(),email,id,JSON.stringify(next)]);
    return view({...r,receipt:next,recorded_at:timestamp});
   });
  }
 });
}
