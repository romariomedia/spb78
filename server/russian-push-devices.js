import {createHash,createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const validToken=t=>typeof t==='string'&&t.length>=20&&t.length<=4096&&/^[!-~]+$/.test(t);
const hash=t=>createHash('sha256').update(t).digest('hex');
export function createRussianPushDevices({pool,key}){
 if(typeof key!=='string'||!/^[a-f0-9]{64}$/i.test(key))throw Error('Push encryption key must be 32 bytes in hex');
 const secret=Buffer.from(key,'hex');
 function encrypt(token,id){
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',secret,iv);
  cipher.setAAD(Buffer.from(id));
  return Buffer.concat([iv,cipher.update(token,'utf8'),cipher.final(),cipher.getAuthTag()]).toString('base64');
 }
 function decrypt(value,id){
  const data=Buffer.from(value,'base64'),decipher=createDecipheriv('aes-256-gcm',secret,data.subarray(0,12));
  decipher.setAAD(Buffer.from(id));decipher.setAuthTag(data.subarray(-16));
  return Buffer.concat([decipher.update(data.subarray(12,-16)),decipher.final()]).toString('utf8');
 }
 return {
  async register(uid,{token,platform}={}){
   if(!validToken(token)||!['android','web','ios'].includes(platform))throw fail('SOCIAL_INVALID_INPUT');
   const id=hash(token);
   const result=await pool.query(`INSERT INTO sb78.push_devices(token_hash,user_id,token_ciphertext,platform)
    SELECT $1,id,$3,$4 FROM sb78.users WHERE id=$2 AND status='active' AND raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb
    ON CONFLICT(token_hash) DO UPDATE SET user_id=EXCLUDED.user_id,token_ciphertext=EXCLUDED.token_ciphertext,platform=EXCLUDED.platform,updated_at=now(),revoked_at=NULL RETURNING token_hash`,[id,uid,encrypt(token,id),platform]);
   if(!result.rowCount)throw fail('SOCIAL_ACCESS_DENIED',403);
   return {registered:true};
  },
  async revoke(uid,{token}={}){
   if(!validToken(token))throw fail('SOCIAL_INVALID_INPUT');
   await pool.query('UPDATE sb78.push_devices SET revoked_at=COALESCE(revoked_at,now()) WHERE token_hash=$1 AND user_id=$2',[hash(token),uid]);
   return {revoked:true};
  },
  async revokeIfCurrent(uid,{token,generation}={}){
   if(!validToken(token)||typeof generation!=='string'||!generation)throw fail('SOCIAL_INVALID_INPUT');
   await pool.query('UPDATE sb78.push_devices SET revoked_at=now() WHERE token_hash=$1 AND user_id=$2 AND token_ciphertext=$3 AND revoked_at IS NULL',[hash(token),uid,generation]);
  },
  async tokens(uid,{includeGeneration=false}={}){
   const {rows}=await pool.query("SELECT d.token_hash,d.token_ciphertext,d.platform FROM sb78.push_devices d JOIN sb78.users u ON u.id=d.user_id WHERE d.user_id=$1 AND d.revoked_at IS NULL AND u.status='active' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb ORDER BY d.updated_at DESC,d.token_hash LIMIT 50",[uid]);
   return rows.map(r=>({token:decrypt(r.token_ciphertext,r.token_hash),platform:r.platform,...(includeGeneration?{generation:r.token_ciphertext}:{})}));
  }
 };
}
