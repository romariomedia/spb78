import {randomUUID} from 'node:crypto';
import {claimFingerprint,claimFromPassport,verificationRequestId} from './sport-id-verification.js';

const fail=(code,status)=>Object.assign(Error(code),{code,status});
const clean=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
const transitions={approve:['pending','approved'],reject:['pending','rejected'],revoke:['approved','revoked']};

/** Stage-only service. Never mount on the user API. The caller must supply
 * a real, independent administrator-session verifier; no email or role from
 * request input is trusted. The production admin auth adapter is not wired. */
export function createRussianSportVerificationAdmin({pool,requireAdmin,now=Date.now}={}){
 if(!pool||typeof requireAdmin!=='function')throw fail('ADMIN_CONFIG_REQUIRED',503);
 return Object.freeze({
  async review(sessionToken,input={}){
   const session=await requireAdmin(sessionToken);
   const email=clean(session?.email,320);
   if(session?.authorized!==true||!email)throw fail('ADMIN_ACCESS_DENIED',403);
   const {operation,userId,requestId,expectedVersion}=input||{};
   const note=clean(input?.note,800);
   if(!Object.hasOwn(transitions,operation)||typeof userId!=='string'||!userId||userId.length>128||
      typeof requestId!=='string'||!/^[a-f0-9]{64}$/.test(requestId)||
      typeof expectedVersion!=='string'||!expectedVersion||expectedVersion.length>128||
      (operation!=='approve'&&note.length<3))throw fail('ADMIN_INVALID_INPUT',400);
   const db=await pool.connect();
   try{
    await db.query('BEGIN');
    const {rows:[u]}=await db.query('SELECT raw_profile,status FROM sb78.users WHERE id=$1 FOR UPDATE',[userId]);
    if(!u)throw fail('ADMIN_VERIFICATION_NOT_FOUND',404);
    const raw=u.raw_profile||{},requests=raw.sportVerificationRequests||{},request=requests[requestId];
    if(!request||request.id!==requestId||!['rank','achievement'].includes(request.claimType)||
       verificationRequestId(userId,request)!==requestId)throw fail('ADMIN_VERIFICATION_NOT_FOUND',404);
    const [from,to]=transitions[operation];
    if(request.requestVersion!==expectedVersion||request.status!==from)throw fail('ADMIN_VERIFICATION_STALE',409);
    if(operation==='approve'){
     if(u.status!=='active'||raw.isSuspended===true)throw fail('ADMIN_ACCOUNT_UNAVAILABLE',409);
     let current;
     try{current=claimFromPassport(raw.sportPassport||{},request);}catch{throw fail('ADMIN_VERIFICATION_STALE',409);}
     if(claimFingerprint(current)!==request.fingerprint)throw fail('ADMIN_VERIFICATION_STALE',409);
    }
    const reviewedAt=new Date(now()).toISOString();
    const next={...request,status:to,requestVersion:randomUUID(),reviewNote:note,reviewedAt};
    await db.query("UPDATE sb78.users SET raw_profile=jsonb_set(raw_profile,'{sportVerificationRequests}',$2::jsonb),updated_at=now() WHERE id=$1",[userId,JSON.stringify({...requests,[requestId]:next})]);
    // Do not duplicate private evidence links or uploaded documents in audit.
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,entity_id,request_id,before_snapshot,after_snapshot,created_at) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9)',[
     randomUUID(),email,'sportId.verification.'+operation,'sportVerificationRequest',requestId,request.requestVersion,
     JSON.stringify({status:from,version:request.requestVersion}),JSON.stringify({status:to,version:next.requestVersion,note}),reviewedAt
    ]);
    await db.query('COMMIT');
    return {ok:true,request:next};
   }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
  }
 });
}
