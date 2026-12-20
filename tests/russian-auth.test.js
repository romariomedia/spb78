import test from 'node:test';
import assert from 'node:assert/strict';
import {createRussianAuthClient,resolveRussianIdentity} from '../server/russian-auth.js';
const env={SB_SUPABASE_LOCAL_URL:'http://127.0.0.1:8000',SB_SUPABASE_ANON_KEY:'sb_publishable_test-fixture'};
const id='12345678-1234-1234-1234-123456789abc';
const user={id,email:'test@example.test',email_confirmed_at:'2026-12-14T00:00:00Z',role:'authenticated'};
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
test('only explicit loopback self-hosting and non-privileged API keys are allowed',()=>{
 for(const url of ['https://example.org','http://localhost:8000','http://127.0.0.1:8000/x','http://127.0.0.1:8000?key=1','ftp://127.0.0.1:8000']){
  assert.throws(()=>createRussianAuthClient({env:{...env,SB_SUPABASE_LOCAL_URL:url}}),/LOCAL_AUTH_ORIGIN_REQUIRED/);
 }
 for(const key of ['sb_secret_abc','x.y.z','', 'x.'+Buffer.from(JSON.stringify({role:'service_role'})).toString('base64url')+'.y']){
  assert.throws(()=>createRussianAuthClient({env:{...env,SB_SUPABASE_ANON_KEY:key}}),/LOCAL_AUTH_PUBLIC_KEY_REQUIRED/);
 }
});
test('verification uses the hosted Auth user endpoint and returns only necessary trusted identity',async()=>{
 const calls=[];
 const client=createRussianAuthClient({env,fetchImpl:async(url,opts)=>{calls.push([url,opts]);return json({...user,user_metadata:{role:'admin'}});}});
 assert.deepEqual(await client.verifyUserToken('token-fixture'),{provider:'supabase',providerUserId:id,email:user.email,emailConfirmedAt:user.email_confirmed_at});
 assert.equal(calls[0][0],'http://127.0.0.1:8000/auth/v1/user');
 assert.equal(calls[0][1].headers.Authorization,'Bearer token-fixture');
 assert.equal(calls[0][1].redirect,'error');
});
test('unconfirmed, deleted, anonymous, banned and malformed user responses fail closed',async()=>{
 for(const returned of [{...user,email_confirmed_at:null},{...user,is_anonymous:true},{...user,deleted_at:'now'},{...user,banned_until:'2099-01-01'},{...user,id:'other'},{...user,role:'service_role'}]){
  const c=createRussianAuthClient({env,fetchImpl:async()=>json(returned)});
  await assert.rejects(c.verifyUserToken('token-fixture'),{code:'LOCAL_AUTH_USER_NOT_ELIGIBLE',status:401});
 }
});
test('password and refresh endpoints use correct grants without exposing upstream errors',async()=>{
 const calls=[];const payload={access_token:'access-fixture',refresh_token:'refresh-fixture',token_type:'bearer',expires_in:3600};
 const c=createRussianAuthClient({env,fetchImpl:async(url,opts)=>{calls.push([url,JSON.parse(opts.body)]);return json(payload);}});
 assert.equal((await c.signIn(' TEST@example.test ','example-password')).accessToken,'access-fixture');
 assert.equal((await c.refresh('refresh-fixture')).refreshToken,'refresh-fixture');
 assert.deepEqual(calls,[['http://127.0.0.1:8000/auth/v1/token?grant_type=password',{email:'test@example.test',password:'example-password'}],
 ['http://127.0.0.1:8000/auth/v1/token?grant_type=refresh_token',{refresh_token:'refresh-fixture'}]]);
 for(const [status,code] of [[401,'LOCAL_AUTH_DENIED'],[429,'LOCAL_AUTH_RATE_LIMITED'],[500,'LOCAL_AUTH_UNAVAILABLE']]){
  const d=createRussianAuthClient({env,fetchImpl:async()=>json({message:'sensitive upstream data'},status)});
  await assert.rejects(d.verifyUserToken('token-fixture'),{code});
 }
});
test('identity resolution requires an explicit link and never falls back to matching email',async()=>{
 const calls=[];const db={query:async(sql,params)=>{calls.push([sql,params]);return {rows:[{id:'legacy-user-id',status:'active'}]};}};
 assert.deepEqual(await resolveRussianIdentity(db,{provider:'supabase',providerUserId:id,email:'person@example.test'}),{uid:'legacy-user-id'});
 assert.deepEqual(calls[0][1],['supabase',id]);
 assert.doesNotMatch(calls[0][0],/email/);
 await assert.rejects(resolveRussianIdentity({query:async()=>({rows:[]})},{provider:'supabase',providerUserId:id}),{code:'LOCAL_AUTH_ACCOUNT_NOT_LINKED'});
});
test('sign up requests email confirmation without transferring an auto-confirmed session',async()=>{
 const calls=[];const c=createRussianAuthClient({env,fetchImpl:async(url,opts)=>{calls.push([url,JSON.parse(opts.body)]);return json({id});}});
 assert.deepEqual(await c.signUpEmail(' Test@example.test ','Password123'),{confirmationRequired:true});
 assert.deepEqual(calls,[['http://127.0.0.1:8000/auth/v1/signup',{email:'test@example.test',password:'Password123'}]]);
 const duplicate=createRussianAuthClient({env,fetchImpl:async()=>json({error_code:'user_already_exists',message:'private'},400)});
 assert.deepEqual(await duplicate.signUpEmail('test@example.test','Password123'),{confirmationRequired:true});
 const insecure=createRussianAuthClient({env,fetchImpl:async()=>json({access_token:'token'})});
 await assert.rejects(insecure.signUpEmail('test@example.test','Password123'),{code:'LOCAL_AUTH_EMAIL_CONFIRMATION_NOT_ENFORCED'});
});
test('signup no longer disguises errors as confirmation-required; only known duplicates are enumeration-safe',async()=>{
 for(const [body,status,code] of [
  [{message:'private upstream error'},400,'LOCAL_AUTH_SIGNUP_REJECTED'],
  [{error_code:'email_address_not_authorized',msg:'private'},403,'LOCAL_AUTH_SIGNUP_CONFIG_REJECTED'],
  [{error_code:'signup_disabled'},422,'LOCAL_AUTH_SIGNUP_CONFIG_REJECTED'],
  [{error_code:'over_email_send_rate_limit'},422,'LOCAL_AUTH_RATE_LIMITED'],
  [{error_code:'unexpected_failure'},500,'LOCAL_AUTH_UNAVAILABLE'],
  [{unexpected:'not a user'},200,'LOCAL_AUTH_INVALID_RESPONSE']
 ]){
  const c=createRussianAuthClient({env,fetchImpl:async()=>json(body,status)});
  await assert.rejects(c.signUpEmail('test@example.test','Password123'),{code});
 }
});
test('Auth refuses passwords beyond bcrypt byte limit before contacting upstream',async()=>{
 const c=createRussianAuthClient({env,fetchImpl:async()=>{throw Error('must not call');}});
 for(const password of ['Password1'+'x'.repeat(65),'Пароль1'+'я'.repeat(35)]){
  await assert.rejects(c.signUpEmail('test@example.test',password),{code:'LOCAL_AUTH_INVALID_CREDENTIALS'});
  await assert.rejects(c.signIn('test@example.test',password),{code:'LOCAL_AUTH_INVALID_CREDENTIALS'});
 }
});
test('email OTP uses only local verification and rejects malformed tokens',async()=>{
 const calls=[];const c=createRussianAuthClient({env,fetchImpl:async(url,opts)=>{calls.push([url,JSON.parse(opts.body)]);return json({access_token:'access-fixture',refresh_token:'refresh-fixture',token_type:'bearer',expires_in:3600});}});
 assert.equal((await c.verifyEmailOtp(' TEST@example.test ','123456')).accessToken,'access-fixture');
 assert.deepEqual(calls,[['http://127.0.0.1:8000/auth/v1/verify',{email:'test@example.test',token:'123456',type:'email'}]]);
 await assert.rejects(c.verifyEmailOtp('test@example.test','12x456'),{code:'LOCAL_AUTH_INVALID_OTP'});
 assert.equal(calls.length,1);
});
test('confirmation hash can be verified locally without visiting the email link',async()=>{
 const hash='abcdef1234567890'.repeat(4),calls=[];
 const c=createRussianAuthClient({env,fetchImpl:async(url,opts)=>{calls.push([url,JSON.parse(opts.body)]);return json({access_token:'access-fixture',refresh_token:'refresh-fixture',token_type:'bearer',expires_in:3600});}});
 assert.equal((await c.verifyEmailTokenHash(hash)).accessToken,'access-fixture');
 assert.deepEqual(calls,[['http://127.0.0.1:8000/auth/v1/verify',{token_hash:hash,type:'email'}]]);
 await assert.rejects(c.verifyEmailTokenHash('https://example.test/verify'),{code:'LOCAL_AUTH_INVALID_OTP'});
 assert.equal(calls.length,1);
});

test('logout is restricted to the current session, accepts empty 204 and requires a bearer',async()=>{
 const calls=[];
 const auth=createRussianAuthClient({env,fetchImpl:async(url,init)=>{calls.push({url,init});return new Response(null,{status:204});}});
 await assert.rejects(auth.signOutCurrent(''));
 await auth.signOutCurrent('fixture');
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,env.SB_SUPABASE_LOCAL_URL+'/auth/v1/logout?scope=local');
 assert.equal(calls[0].init.headers.Authorization,'Bearer fixture');
 assert.equal(calls[0].init.method,'POST');
});

test('recovery uses specific OTP grant, verifies owner before update and ends recovery session',async()=>{
 const calls=[];let consumed=false;
 const auth=createRussianAuthClient({env,fetchImpl:async(url,init)=>{
  const path=url.split('/auth/v1/')[1],body=init.body&&JSON.parse(init.body);
  calls.push([path,init.method,body]);
  if(path==='recover')return json({});
  if(path==='verify'){
   assert.deepEqual(body,{email:user.email,token:'123456',type:'recovery'});
   if(consumed)return json({},403);consumed=true;
   return json({access_token:'access',refresh_token:'refresh',token_type:'bearer',expires_in:3600});
  }
  assert.equal(init.headers.Authorization,'Bearer access');
  if(path==='user')return json(user);
  return new Response(null,{status:204});
 }});
 await auth.requestRecovery(user.email);
 assert.deepEqual(calls[0],['recover','POST',{email:user.email}]);
 for(const bad of ['short','abcdef','1'+'я'.repeat(36)])await assert.rejects(auth.resetPassword(user.email,'123456',bad,async()=>{}));
 assert.equal(calls.length,1);
 let authorized=false;
 assert.equal(await auth.resetPassword(user.email,'123456','TestPassword9',async identity=>{assert.equal(identity.providerUserId,id);authorized=true;}),undefined);
 assert.ok(authorized);
 assert.deepEqual(calls.slice(2),[['user','GET',undefined],['user','PUT',{password:'TestPassword9'}],['logout?scope=global','POST',undefined]]);
 await assert.rejects(auth.resetPassword(user.email,'123456','NewPass9',async()=>{}));
 assert.equal(calls.filter(c=>c[1]==='PUT').length,1);
});
test('recovery rejects wrong owner and disabled accounts without changing a password',async()=>{
 for(const address of [user.email,'someone@example.test']){
  const paths=[];
  const auth=createRussianAuthClient({env,fetchImpl:async(url,init)=>{
   paths.push([url.split('/auth/v1/')[1],init.method]);
   if(url.endsWith('/verify'))return json({access_token:'access',refresh_token:'refresh',token_type:'bearer',expires_in:3600});
   return json(user);
  }});
  await assert.rejects(auth.resetPassword(address,'123456','Password1',async()=>{throw Error('disabled');}));
  assert.deepEqual(paths,[['verify','POST'],['user','GET'],['logout?scope=local','POST']]);
 }
});
