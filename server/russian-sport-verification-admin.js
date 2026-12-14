import {randomUUID} from 'node:crypto';
import {claimFingerprint,claimFromPassport,verificationRequestId} from './sport-id-verification.js';

const fail=(code,status)=>Object.assign(Error(code),{code,status});
const clean=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
const transitions={approve:['pending','approved'],reject:['pending','rejected'],revoke:['approved','revoked']};
const statuses=new Set(['all','pending','approved','rejected','revoked']);
const claimTypes=new Set(['all','rank','achievement']);
const validId=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
function decodeCursor(cursor,status,claimType){
 if(cursor==null)return null;
 try{
  if(typeof cursor!=='string'||cursor.length>512||!/^[A-Za-z0-9_-]+$/.test(cursor))throw Error();
  const raw=Buffer.from(cursor,'base64url');
  if(raw.toString('base64url')!==cursor)throw Error();
  const v=JSON.parse(raw.toString('utf8'));
  if(!Array.isArray(v)||v.length!==5||v[0]!==status||v[1]!==claimType||!validDate(v[2])||!validId(v[3])||typeof v[4]!=='string'||!v[4]||v[4].length>128)throw Error();
  return v.slice(2);
 }catch{throw fail('ADMIN_INVALID_CURSOR',400);}
}
function queueItem(row){
 const r=row.request;
 return {
  id:r.id,userId:row.user_id,userName:row.display_name||'Спортсмен',userAvatar:'',
  claimType:r.claimType,claimId:r.claimId,title:r.title||'',sport:r.sport||'',
  date:r.date||'',placement:r.placement||'',rankTitle:r.rankTitle||'',level:r.level||'',
  evidenceUrl:'',officialUrl:r.officialUrl||'',note:r.note||'',status:r.status,
  requestVersion:r.requestVersion||'',reviewNote:r.reviewNote||'',createdAt:r.createdAt,
  updatedAt:r.reviewedAt||r.createdAt,reviewedAt:r.reviewedAt||'',reviewedBy:''
 };
}

/** Stage-only service. Never mount on the user API. The caller must supply
 * a real, independent administrator-session verifier; no email or role from
 * request input is trusted. The production admin auth adapter is not wired. */
export function createRussianSportVerificationAdmin({pool,requireAdmin,now=Date.now}={}){
 if(!pool||typeof requireAdmin!=='function')throw fail('ADMIN_CONFIG_REQUIRED',503);
 const authorize=async token=>{
  const session=await requireAdmin(token);
  const email=clean(session?.email,320);
  if(session?.authorized!==true||!email)throw fail('ADMIN_ACCESS_DENIED',403);
  return email;
 };
 return Object.freeze({
  async list(sessionToken,input={}){
   await authorize(sessionToken);
   if(!input||typeof input!=='object'||Array.isArray(input))throw fail('ADMIN_INVALID_INPUT',400);
   const {status='all',claimType='all',limit=30,cursor=null}=input;
   if(!statuses.has(status)||!claimTypes.has(claimType)||!Number.isInteger(limit)||limit<1||limit>50)throw fail('ADMIN_INVALID_INPUT',400);
   const after=decodeCursor(cursor,status,claimType);
   // No client-provided SQL, unbounded payload, email, or raw user profile.
   // Stable keyset pagination: createdAt, request ID, and owner as tie breaker.
   const {rows}=await pool.query(`
    SELECT u.id AS user_id,u.display_name,r.value AS request
    FROM sb78.users u CROSS JOIN LATERAL jsonb_each(
     CASE WHEN jsonb_typeof(u.raw_profile->'sportVerificationRequests')='object'
      THEN u.raw_profile->'sportVerificationRequests' ELSE '{}'::jsonb END
    ) AS r(key,value)
    WHERE r.key=r.value->>'id' AND r.key ~ '^[a-f0-9]{64}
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

     AND r.value->>'claimType' IN ('rank','achievement')
     AND r.value->>'status' IN ('pending','approved','rejected','revoked')
     AND r.value->>'createdAt' IS NOT NULL
     AND ($1='all' OR r.value->>'status'=$1)
     AND ($2='all' OR r.value->>'claimType'=$2)
     AND ($3::text IS NULL OR (r.value->>'createdAt',r.key,u.id::text)<($3::text,$4::text,$5::text))
    ORDER BY r.value->>'createdAt' DESC,r.key DESC,u.id DESC
    LIMIT $6`,[status,claimType,after?.[0]??null,after?.[1]??null,after?.[2]??null,limit+1]);
   const page=rows.slice(0,limit),last=page.at(-1);
   return {requests:page.map(queueItem),nextCursor:rows.length>limit&&last?Buffer.from(JSON.stringify([status,claimType,last.request.createdAt,last.request.id,last.user_id])).toString('base64url'):null};
  },
  async review(sessionToken,input={}){
   const email=await authorize(sessionToken);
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
