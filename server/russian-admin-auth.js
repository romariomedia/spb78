import {createHash,createHmac,randomInt,randomUUID,randomBytes,timingSafeEqual} from 'node:crypto';
const MINUTE=60000,OTP_TTL=10*MINUTE,WINDOW=15*MINUTE,SESSION_TTL=480*MINUTE,MAX=5;
const fail=(code,status)=>Object.assign(Error(code),{code,status});
const reply=(status,error)=>({status,payload:{error}});
const hash=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)));
const ms=value=>value?new Date(value).getTime():0;
const validToken=token=>typeof token==='string'&&/^[a-f0-9]{64}$/.test(token);
const normalize=value=>typeof value==='string'?value.trim().toLowerCase():'';
const tx=async(pool,work)=>{
 const db=await pool.connect();
 try{await db.query('BEGIN');const result=await work(db);await db.query('COMMIT');return result;}
 catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
};
/** Independent admin auth, no Firebase and no user-identity linking.
 * Stage only: inject a dedicated SMTP sender. Never return OTP to HTTP caller. */
export function createRussianAdminAuth({pool,email,password,pepper,sendOtp,now=Date.now}={}){
 email=normalize(email);
 if(!pool||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>320||
  typeof password!=='string'||password.length<12||typeof pepper!=='string'||pepper.length<32||
  password===pepper||typeof sendOtp!=='function')throw fail('ADMIN_CONFIG_REQUIRED',503);
 const digest=(id,code)=>createHmac('sha256',pepper).update(JSON.stringify([email,id,code])).digest('hex');
 const lock=async db=>{
  await db.query('INSERT INTO sb78.admin_otp_state(email) VALUES($1) ON CONFLICT DO NOTHING',[email]);
  return (await db.query('SELECT * FROM sb78.admin_otp_state WHERE email=$1 FOR UPDATE',[email])).rows[0];
 };
 const clear=async(db,id)=>db.query('UPDATE sb78.admin_otp_state SET challenge_id=NULL,code_hash=NULL,expires_at=NULL,otp_attempts=0 WHERE email=$1 AND challenge_id=$2',[email,id]);
 return Object.freeze({
  async requestOtp(input={}){
   const supplied=input?.password;
   const valid=normalize(input?.email)===email&&typeof supplied==='string'&&supplied.length<=1024&&same(supplied,password);
   const result=await tx(pool,async db=>{
    const row=await lock(db),at=now();
    if(!valid){
     if(ms(row.locked_until)>at)return reply(429,'ADMIN_RATE_LIMITED');
     const attempts=(at-ms(row.window_started_at)<WINDOW?row.failed_attempts:0)+1;
     await db.query('UPDATE sb78.admin_otp_state SET failed_attempts=$2,window_started_at=$3,locked_until=$4 WHERE email=$1',[email,attempts,new Date(attempts===1?at:ms(row.window_started_at)),attempts>=MAX?new Date(at+WINDOW):null]);
     return reply(attempts>=MAX?429:403,'ADMIN_CREDENTIALS_INVALID');
    }
    if(row.sent_at&&at-ms(row.sent_at)<MINUTE)return reply(429,'ADMIN_OTP_COOLDOWN');
    const code=String(randomInt(0,10000)).padStart(4,'0'),id=randomUUID(),expiresAt=new Date(at+OTP_TTL);
    await db.query('UPDATE sb78.admin_otp_state SET failed_attempts=0,window_started_at=NULL,locked_until=NULL,challenge_id=$2,code_hash=$3,otp_attempts=0,sent_at=$4,expires_at=$5 WHERE email=$1',[email,id,digest(id,code),new Date(at),expiresAt]);
    return {status:200,id,code,payload:{expiresAt:expiresAt.toISOString(),retryAfterSeconds:60}};
   });
   if(result.status!==200)return result;
   try{await sendOtp({email,code:result.code,expiresAt:result.payload.expiresAt});}
   catch{await tx(pool,db=>clear(db,result.id));return reply(503,'ADMIN_MAIL_UNAVAILABLE');}
   return {status:200,payload:result.payload};
  },
  async verifyOtp(input={}){
   if(normalize(input?.email)!==email)return reply(403,'ADMIN_CREDENTIALS_INVALID');
   const code=input?.code;
   if(typeof code!=='string'||!/^\d{4}$/.test(code))return reply(400,'ADMIN_OTP_INVALID');
   return tx(pool,async db=>{
    const row=await lock(db),at=now();
    if(!row.challenge_id)return reply(404,'ADMIN_OTP_NOT_FOUND');
    if(ms(row.expires_at)<=at){await clear(db,row.challenge_id);return reply(410,'ADMIN_OTP_EXPIRED');}
    if(row.otp_attempts>=MAX)return reply(429,'ADMIN_RATE_LIMITED');
    if(!same(row.code_hash,digest(row.challenge_id,code))){
     await db.query('UPDATE sb78.admin_otp_state SET otp_attempts=otp_attempts+1 WHERE email=$1',[email]);
     return reply(row.otp_attempts+1>=MAX?429:403,'ADMIN_OTP_INVALID');
    }
    const sessionId=randomBytes(32).toString('hex'),expiresAt=new Date(at+SESSION_TTL);
    await clear(db,row.challenge_id);
    await db.query('DELETE FROM sb78.admin_sessions WHERE expires_at<=$1',[new Date(at)]);
    await db.query('INSERT INTO sb78.admin_sessions(token_hash,email,issued_at,expires_at) VALUES($1,$2,$3,$4)',[hash(sessionId),email,new Date(at),expiresAt]);
    return {status:200,payload:{sessionId,expiresAt:expiresAt.toISOString()}};
   });
  },
  async requireAdmin(token){
   if(!validToken(token))throw fail('ADMIN_ACCESS_DENIED',401);
   const {rows:[row]}=await pool.query('SELECT email,expires_at FROM sb78.admin_sessions WHERE token_hash=$1 AND email=$2 AND expires_at>$3',[hash(token),email,new Date(now())]);
   if(!row)throw fail('ADMIN_ACCESS_DENIED',401);
   return {authorized:true,email:row.email,expiresAt:new Date(row.expires_at).toISOString()};
  },
  async revoke(token){
   if(!validToken(token))throw fail('ADMIN_ACCESS_DENIED',401);
   return tx(pool,async db=>{
    const tokenHash=hash(token);
    const {rowCount}=await db.query('DELETE FROM sb78.admin_sessions WHERE token_hash=$1 AND email=$2 AND expires_at>$3',[tokenHash,email,new Date(now())]);
    if(rowCount!==1)throw fail('ADMIN_ACCESS_DENIED',401);
    await db.query('INSERT INTO sb78.admin_audit(id,admin_email,action,entity_type,created_at) VALUES($1,$2,$3,$4,$5)',[randomUUID(),email,'session.revoke','adminSession',new Date(now())]);
    return {ok:true};
   });
  }
 });
}
