import {ambassadorCommission,ambassadorRefund,ambassadorCommissionWindow,SIMULATION_HOLD_MS,MAX_COMMISSION_GROSS} from '../shared/ambassador-commission-policy.js';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const money=v=>Number.isSafeInteger(v)&&v>0&&v<=MAX_COMMISSION_GROSS;
async function tx(pool,fn){const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}}
const exact=(input,keys)=>input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).every(k=>keys.includes(k));
const totalsSql="SELECT s.*,COALESCE((SELECT sum(r.amount_kopecks)::int FROM sb78.ambassador_simulation_refunds r WHERE r.simulation_id=s.id),0) AS refunded,COALESCE((SELECT sum(r.reversed_commission_kopecks)::int FROM sb78.ambassador_simulation_refunds r WHERE r.simulation_id=s.id),0) AS reversed FROM sb78.ambassador_commission_simulations s";
const view=(r,at)=>{const total=ambassadorCommission(r.gross_kopecks,r.rate_bps),created=new Date(r.created_at).getTime();return {id:r.id,segment:r.segment,grossKopecks:r.gross_kopecks,rateBps:r.rate_bps,termsRevision:r.terms_revision,commissionMonths:r.commission_months,refundedKopecks:r.refunded,commissionKopecks:total-r.reversed,createdAt:new Date(created).toISOString(),holdUntil:new Date(r.hold_until).toISOString(),windowUntil:new Date(ambassadorCommissionWindow(created,r.commission_months)).toISOString(),holdComplete:at>=new Date(r.hold_until).getTime(),simulation:true,payable:false};};
async function read(db,id,at){const {rows:[r]}=await db.query(totalsSql+' WHERE s.id=$1',[id]);if(!r)throw fail('ADMIN_COMMISSION_SIMULATION_NOT_FOUND',404);return view(r,at);}
/** No real payment source, account or bank information is accepted. */
export function createRussianAmbassadorSimulations({pool,now=Date.now}={}){
 async function list(){const {rows}=await pool.query(totalsSql+' ORDER BY s.created_at DESC,s.id LIMIT 30');return {simulation:true,payoutsAvailable:false,items:rows.map(r=>view(r,now()))};}
 async function create(input){
  if(!exact(input,['id','segment','grossKopecks','confirmedSimulation'])||!uuid(input.id)||!['b2c','b2b'].includes(input.segment)||!money(input.grossKopecks)||input.confirmedSimulation!==true)throw fail('ADMIN_INVALID_INPUT');
  return tx(pool,async db=>{
   await db.query("SELECT pg_advisory_xact_lock(hashtext($1))",['ambassador-simulation:'+input.id]);
   const prior=await db.query('SELECT segment,gross_kopecks FROM sb78.ambassador_commission_simulations WHERE id=$1',[input.id]);
   if(prior.rowCount){if(prior.rows[0].segment!==input.segment||prior.rows[0].gross_kopecks!==input.grossKopecks)throw fail('ADMIN_COMMISSION_SIMULATION_CONFLICT',409);return read(db,input.id,now());}
   const {rows:[s]}=await db.query("SELECT revision,b2c_bps,b2b_bps,commission_months FROM sb78.referral_settings WHERE id='main'");
   const at=now(),rate=input.segment==='b2c'?s.b2c_bps:s.b2b_bps;
   await db.query('INSERT INTO sb78.ambassador_commission_simulations(id,segment,gross_kopecks,rate_bps,terms_revision,commission_months,created_at,hold_until) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[input.id,input.segment,input.grossKopecks,rate,s.revision,s.commission_months,new Date(at),new Date(at+SIMULATION_HOLD_MS)]);
   return read(db,input.id,at);
  });
 }
 async function refund(input){
  if(!exact(input,['id','simulationId','amountKopecks','confirmedSimulation'])||!uuid(input.id)||!uuid(input.simulationId)||!money(input.amountKopecks)||input.confirmedSimulation!==true)throw fail('ADMIN_INVALID_INPUT');
  return tx(pool,async db=>{
   // Event identity first, then scenario lock, so repeated requests and concurrent
   // partial refunds cannot reverse more than the original synthetic principal.
   await db.query("SELECT pg_advisory_xact_lock(hashtext($1))",['ambassador-simulation-refund:'+input.id]);
   await db.query("SELECT pg_advisory_xact_lock(hashtext($1))",['ambassador-simulation:'+input.simulationId]);
   const prior=await db.query('SELECT simulation_id,amount_kopecks FROM sb78.ambassador_simulation_refunds WHERE id=$1',[input.id]);
   if(prior.rowCount){if(prior.rows[0].simulation_id!==input.simulationId||prior.rows[0].amount_kopecks!==input.amountKopecks)throw fail('ADMIN_COMMISSION_SIMULATION_CONFLICT',409);return read(db,input.simulationId,now());}
   const {rows:[r]}=await db.query(totalsSql+' WHERE s.id=$1',[input.simulationId]);if(!r)throw fail('ADMIN_COMMISSION_SIMULATION_NOT_FOUND',404);
   if(input.amountKopecks>r.gross_kopecks-r.refunded)throw fail('ADMIN_COMMISSION_SIMULATION_OVER_REFUND',409);
   const reversed=ambassadorRefund(r.gross_kopecks,r.refunded,input.amountKopecks,r.rate_bps);
   await db.query('INSERT INTO sb78.ambassador_simulation_refunds(id,simulation_id,amount_kopecks,reversed_commission_kopecks,created_at) VALUES($1,$2,$3,$4,$5)',[input.id,input.simulationId,input.amountKopecks,reversed,new Date(now())]);
   return read(db,input.simulationId,now());
  });
 }
 return Object.freeze({list,create,refund});
}
