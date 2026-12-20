/**
 * Server-only connector for the self-hosted SportBuddy Supabase Auth gateway.
 * Not registered as a public route. Never accepts a client-specified origin,
 * trusts an unverified JWT payload or uses the service-role key for user auth.
 */
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const boundedToken=value=>typeof value==='string'&&value.length>0&&value.length<=8192&&!/\s/.test(value);
const failure=(code,status=503)=>Object.assign(new Error(code),{code,status});

function localOrigin(value){
 let url;
 try{url=new URL(value);}catch{throw failure('LOCAL_AUTH_ORIGIN_REQUIRED');}
 if(!['http:','https:'].includes(url.protocol)||!['127.0.0.1','[::1]'].includes(url.hostname)||
    url.username||url.password||url.pathname!=='/'||url.search||url.hash){
   throw failure('LOCAL_AUTH_ORIGIN_REQUIRED');
 }
 return url.origin;
}
function publicAuthKey(value){
 if(!boundedToken(value))throw failure('LOCAL_AUTH_PUBLIC_KEY_REQUIRED');
 if(value.startsWith('sb_publishable_'))return value;
 // Legacy self-hosted keys are JWTs. Decode only to reject privileged
 // configuration; this is NOT verification of a user's access token.
 try{
  const parts=value.split('.');
  if(parts.length!==3)throw Error();
  const payload=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));
  if(payload.role==='anon')return value;
 }catch{/* refuse malformed or privileged keys */}
 throw failure('LOCAL_AUTH_PUBLIC_KEY_REQUIRED');
}
function localUser(value){
 if(!uuid.test(value?.id||'')||value.role!=='authenticated'||value.is_anonymous===true||
    value.deleted_at||!value.email_confirmed_at||!value.email||
    (value.banned_until&&(!Number.isFinite(Date.parse(value.banned_until))||Date.parse(value.banned_until)>Date.now()))) {
   throw failure('LOCAL_AUTH_USER_NOT_ELIGIBLE',401);
 }
 return {provider:'supabase',providerUserId:value.id,email:String(value.email),emailConfirmedAt:value.email_confirmed_at};
}
function session(body){
 if(!boundedToken(body?.access_token)||!boundedToken(body?.refresh_token)||
    String(body?.token_type||'').toLowerCase()!=='bearer'||
    !Number.isFinite(body?.expires_in)||body.expires_in<=0){
   throw failure('LOCAL_AUTH_INVALID_RESPONSE');
 }
 return {accessToken:body.access_token,refreshToken:body.refresh_token,expiresIn:body.expires_in};
}

export function createRussianAuthClient({env=process.env,fetchImpl=fetch}={}){
 const origin=localOrigin(env.SB_SUPABASE_LOCAL_URL);
 const key=publicAuthKey(env.SB_SUPABASE_ANON_KEY);
 async function call(path,{method='GET',token,body}={}){
  const headers={apikey:key,Accept:'application/json'};
  if(token){
   if(!boundedToken(token))throw failure('LOCAL_AUTH_INVALID_TOKEN',401);
   headers.Authorization='Bearer '+token;
  }
  if(body!==undefined)headers['Content-Type']='application/json';
  let response;
  try{
   response=await fetchImpl(origin+'/auth/v1/'+path,{method,headers,
    ...(body===undefined?{}:{body:JSON.stringify(body)}),
    redirect:'error',signal:AbortSignal.timeout(5000)});
  }catch{throw failure('LOCAL_AUTH_UNAVAILABLE');}
  if(!response.ok){
   if(response.status===429)throw failure('LOCAL_AUTH_RATE_LIMITED',429);
   if(path==='signup'&&[400,401,403,409,422].includes(response.status)){
    // Never mistake a general 4xx (invalid SMTP/provider/configuration/etc.)
    // for an enumeration-safe duplicate. Only the documented duplicate codes
    // are hidden; never emit the original upstream message or response body.
    let authError;try{authError=await response.json();}catch{/* opaque denial */}
    const code=authError?.error_code||authError?.code;
    if(['user_already_exists','email_exists'].includes(code))throw failure('LOCAL_AUTH_SIGNUP_DUPLICATE',409);
    if(['over_email_send_rate_limit','over_request_rate_limit'].includes(code))throw failure('LOCAL_AUTH_RATE_LIMITED',429);
    if(['email_address_not_authorized','signup_disabled','email_provider_disabled'].includes(code))throw failure('LOCAL_AUTH_SIGNUP_CONFIG_REJECTED',503);
    throw failure('LOCAL_AUTH_SIGNUP_REJECTED',400);
   }
   if([400,401,403,422].includes(response.status))throw failure('LOCAL_AUTH_DENIED',401);
   throw failure('LOCAL_AUTH_UNAVAILABLE');
  }
  if((path==='logout?scope=local'||path==='logout?scope=global'||path==='recover')&&response.status===204)return;
  try{return await response.json();}catch{throw failure('LOCAL_AUTH_INVALID_RESPONSE');}
 }
 return Object.freeze({
  async verifyUserToken(token){
   if(!boundedToken(token))throw failure('LOCAL_AUTH_INVALID_TOKEN',401);
   return localUser(await call('user',{token}));
  },
  async signUpEmail(email,password){
   const normalized=typeof email==='string'?email.trim().toLowerCase():'';
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)||normalized.length>320||
      typeof password!=='string'||password.length<6||Buffer.byteLength(password,'utf8')>72||
      !/[a-zA-Zа-яА-ЯёЁ]/.test(password)||!/[0-9]/.test(password)){
    throw failure('LOCAL_AUTH_INVALID_CREDENTIALS',400);
   }
   try{
    const result=await call('signup',{method:'POST',body:{email:normalized,password}});
    // A fresh application account must never be created using an automatically
    // confirmed session. Actual email verification and SMTP are launch gates.
    if(result?.access_token||result?.session?.access_token)throw failure('LOCAL_AUTH_EMAIL_CONFIRMATION_NOT_ENFORCED');
    if(!uuid.test(result?.id||result?.user?.id||''))throw failure('LOCAL_AUTH_INVALID_RESPONSE');
   }catch(error){
    // Do not disclose whether a valid address is already registered.
    if(error?.code!=='LOCAL_AUTH_SIGNUP_DUPLICATE')throw error;
   }
   return {confirmationRequired:true};
  },
  async signIn(email,password){
   const normalized=typeof email==='string'?email.trim().toLowerCase():'';
   if(!normalized||normalized.length>320||!normalized.includes('@')||
      typeof password!=='string'||password.length===0||Buffer.byteLength(password,'utf8')>72){
    throw failure('LOCAL_AUTH_INVALID_CREDENTIALS',400);
   }
   return session(await call('token?grant_type=password',{method:'POST',body:{email:normalized,password}}));
  },
  async verifyEmailOtp(email,token){
   const normalized=typeof email==='string'?email.trim().toLowerCase():'';
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)||normalized.length>320||
      typeof token!=='string'||!/^\d{6,10}$/.test(token))throw failure('LOCAL_AUTH_INVALID_OTP',400);
   return session(await call('verify',{method:'POST',body:{email:normalized,token,type:'email'}}));
  },
  async verifyEmailTokenHash(tokenHash){
   if(typeof tokenHash!=='string'||!(/^[a-zA-Z0-9_-]{32,256}$/).test(tokenHash))throw failure('LOCAL_AUTH_INVALID_OTP',400);
   return session(await call('verify',{method:'POST',body:{token_hash:tokenHash,type:'email'}}));
  },
  async requestRecovery(email){
   await call('recover',{method:'POST',body:{email}});
  },
  async resetPassword(email,otp,password,authorize){
   if(typeof otp!=='string'||!/^\d{6,10}$/.test(otp))throw failure('LOCAL_AUTH_INVALID_OTP',400);
   if(typeof password!=='string'||password.length<6||Buffer.byteLength(password,'utf8')>72||
      !/[a-zA-Zа-яА-ЯёЁ]/.test(password)||!/[0-9]/.test(password))throw failure('LOCAL_AUTH_INVALID_CREDENTIALS',400);
   const {accessToken}=session(await call('verify',{method:'POST',body:{type:'recovery',email,token:otp}}));
   let changed=false;
   try{
    // Never return the temporary recovery session, even on an account mismatch.
    const identity=localUser(await call('user',{token:accessToken}));
    if(identity.email.trim().toLowerCase()!==email)throw failure('LOCAL_AUTH_INVALID_IDENTITY',401);
    await authorize(identity);
    const updated=await call('user',{token:accessToken,method:'PUT',body:{password}});
    if(updated?.id!==identity.providerUserId)throw failure('LOCAL_AUTH_INVALID_RESPONSE');
    changed=true;
   }finally{
    // Password update can already have invalidated the session. Do not retry a consumed OTP.
    await call(changed?'logout?scope=global':'logout?scope=local',{method:'POST',token:accessToken}).catch(()=>{});
   }
  },
  async signOutCurrent(token){
   if(!boundedToken(token))throw failure('LOCAL_AUTH_INVALID_TOKEN',401);
   await call('logout?scope=local',{method:'POST',token});
  },
  async refresh(refreshToken){
   if(!boundedToken(refreshToken))throw failure('LOCAL_AUTH_INVALID_TOKEN',401);
   return session(await call('token?grant_type=refresh_token',{method:'POST',body:{refresh_token:refreshToken}}));
  }
 });
}

/** Only an explicit server-created mapping can establish a SportBuddy ID.
 * In particular, an email match must never link an existing Firebase identity.
 */
export async function resolveRussianIdentity(db,identity,{requireUnsuspended=false}={}){
 if(identity?.provider!=='supabase'||!uuid.test(identity?.providerUserId||''))throw failure('LOCAL_AUTH_INVALID_IDENTITY',401);
 const result=await db.query(
  `SELECT u.id, u.status FROM sb78.user_identities i
   JOIN sb78.users u ON u.id=i.user_id
   WHERE i.provider=$1 AND i.provider_user_id=$2${requireUnsuspended?" AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb":""} LIMIT 2`,
  ['supabase',identity.providerUserId]);
 if(result.rows.length!==1||result.rows[0].status!=='active')throw failure('LOCAL_AUTH_ACCOUNT_NOT_LINKED',403);
 return {uid:result.rows[0].id};
}
