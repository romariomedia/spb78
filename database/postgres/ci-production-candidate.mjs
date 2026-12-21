import {BETA_END} from '../../shared/access-policy.js';
import {createRussianRewards} from '../../server/russian-rewards.js';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {request} from 'node:http';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createFreshRegistrationService} from '../../server/russian-fresh-account.js';
import {createRussianProductionApi} from '../../server/russian-stage-app.js';
import {createRussianProductionGateway} from '../../server/russian-production-gateway.js';
import {createRussianAnalytics} from '../../server/russian-analytics.js';
import {createRussianPushDevices} from '../../server/russian-push-devices.js';
import {createRussianSocialService} from '../../server/russian-social.js';
import {USER_LEGAL_VERSION} from '../../shared/legal-version.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Production candidate test must run only on disposable CI');

const pool=createRussianPostgresPool(),apiKey='a'.repeat(64),ingressKey='b'.repeat(64);
const fixture=[{id:randomUUID(),gender:'male',city:'spb',name:'Тестовый Атлет'},{id:randomUUID(),gender:'female',city:'khb',name:'Тестовая Атлетка'}].map(u=>({...u,email:'production-fixture-'+u.id+'@example.test',accessToken:'access-'+u.id,refreshToken:'refresh-'+u.id,expiresIn:3600}));
const password='DemoPassword2026',byEmail=email=>fixture.find(u=>u.email===email),byToken=token=>fixture.find(u=>u.accessToken===token);
const deny=()=>Object.assign(Error('LOCAL_AUTH_DENIED'),{code:'LOCAL_AUTH_DENIED',status:401});
const session=u=>({accessToken:u.accessToken,refreshToken:u.refreshToken,expiresIn:u.expiresIn});
let otpCalls=0,signups=0;
const clock=Math.max(Date.now(),BETA_END+60000);
const passwords=new Map(fixture.map(u=>[u.id,password]));
const requested=new Set(),signedOut=new Set();
const auth={
 async signUpEmail(email,pw){assert.ok(byEmail(email));assert.equal(pw,password);signups++;return {confirmationRequired:true};},
 async verifyEmailOtp(email,otp){const u=byEmail(email);if(!u||otp!=='123456')throw deny();otpCalls++;return session(u);},
 async verifyEmailTokenHash(){throw Error('PRODUCTION_MUST_NOT_USE_TOKEN_HASH');},
 async signIn(email,pw){const u=byEmail(email);if(!u||pw!==passwords.get(u.id))throw deny();signedOut.delete(u.id);return session(u);},
 async refresh(token){const u=fixture.find(x=>x.refreshToken===token);if(!u)throw deny();return session(u);},
 async requestRecovery(email){if(!byEmail(email))throw deny();requested.add(email);},
 async resetPassword(email,otp,pw,authorize){
  const u=byEmail(email);
  if(!u||!requested.has(email)||otp!=='654321')throw deny();
  await authorize({provider:'supabase',providerUserId:u.id,email});
  requested.delete(email);passwords.set(u.id,pw);signedOut.add(u.id);
 },
 async signOutCurrent(token){const u=byToken(token);if(!u)throw deny();signedOut.add(u.id);},
 async verifyUserToken(token){const u=byToken(token);if(!u||signedOut.has(u.id))throw deny();return {provider:'supabase',providerUserId:u.id,email:u.email};}
};
const registration=createFreshRegistrationService({pool,auth,now:()=>clock,secret:'synthetic-production-candidate-intent-secret'});
const servers=[];
async function listen(app){const server=app.listen(0,'127.0.0.1');servers.push(server);await new Promise(r=>server.once('listening',r));return server.address().port;}
function http(port,path,{method='GET',headers={},body,signal}={}){
 return new Promise((ok,bad)=>{const req=request({hostname:'127.0.0.1',port,path,method,headers,signal},res=>{const parts=[];res.on('data',x=>parts.push(x));res.on('end',()=>ok({status:res.statusCode,headers:res.headers,bytes:Buffer.concat(parts)}));});req.on('error',bad);req.end(body);});
}
try{
 const pushDevices=createRussianPushDevices({pool,key:'e'.repeat(64)});
 const analytics=createRussianAnalytics({pool,adminEmail:fixture[0].email});
 const rewards=createRussianRewards({pool,sportId:{},now:()=>clock+1000});
 const api=await listen(createRussianProductionApi({productionCandidate:true,productionKey:apiKey,pool,auth,registration,analytics,pushDevices,rewards,social:createRussianSocialService({pool})}));
 const gateway=await listen(createRussianProductionGateway({productionCandidate:true,productionKey:apiKey,ingressKey,fetchImpl:async(url,init)=>{
  const u=new URL(url);assert.equal(u.origin,'http://127.0.0.1:3021');assert.equal(init.headers['X-SB78-Ingress-Key'],undefined);
  const r=await http(api,u.pathname,{...init,headers:{Host:'127.0.0.1:3021',...init.headers}});
  return new Response(r.bytes,{status:r.status,headers:r.headers});
 }}));
 const edge={'Host':'127.0.0.1:3023','X-SB78-Ingress-Key':ingressKey,'X-SB78-Client-IP':'192.0.2.2','X-SB78-UI':'1'};
 const send=async(path,{body,token,origin='https://sportbuddy78.pro'}={})=>{
  const r=await http(gateway,'/api'+path,{method:body===undefined?'GET':'POST',headers:{...edge,Origin:origin,...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {...r,data:JSON.parse(r.bytes.toString())};
 };
 const intents=[];
 for(const u of fixture){
  const signup=await send('/auth/register',{body:{email:u.email,password,name:u.name,gender:u.gender,city:u.city,adultConfirmed:true,termsAccepted:true,personalDataAccepted:true,legalVersion:USER_LEGAL_VERSION}});
  assert.equal(signup.status,202,JSON.stringify(signup.data));intents.push(signup.data.intentId);
  assert.equal((await pool.query('SELECT 1 FROM sb78.users WHERE id=$1',[u.id])).rowCount,0);
 }
 assert.equal(signups,2);
 const cross=await send('/auth/confirm',{body:{intentId:intents[0],email:fixture[1].email,otp:'123456'}});assert.equal(cross.status,403);assert.equal(otpCalls,0);
 const unsupported=await send('/auth/confirm',{body:{intentId:intents[0],email:fixture[0].email,tokenHash:'x'.repeat(50)}});assert.equal(unsupported.status,400);assert.equal(otpCalls,0);
 for(let i=0;i<fixture.length;i++){
  const u=fixture[i],origin=i?'https://localhost':'https://sportbuddy78.pro';
  const confirm=await send('/auth/confirm',{origin,body:{email:u.email,intentId:intents[i],otp:'123456'}});
  assert.equal(confirm.status,200,JSON.stringify(confirm.data));assert.equal(confirm.data.uid,u.id);assert.equal(confirm.data.accessToken,u.accessToken);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM sb78.legal_acceptances WHERE user_id=$1',[u.id])).rows[0].n,2);
  const me=await send('/auth/me',{origin,token:u.accessToken});assert.equal(me.status,200);assert.equal(me.data.uid,u.id);assert.equal(me.data.city,i?'Хабаровск':'Санкт-Петербург');
  const fresh=await send('/rewards/state',{origin,token:u.accessToken});
  assert.equal(fresh.status,200,JSON.stringify(fresh.data));
  assert.equal(fresh.data.premium,true);
  assert.equal(fresh.data.totalWorkouts,0);
  assert.equal(fresh.data.boxPaidUntil,null);
  assert.equal(Date.parse(fresh.data.boxWelcomeUntil)-clock,fresh.data.boxTrialDays*86400000);
  assert.equal(fresh.data.boxEligibleUntil,fresh.data.boxWelcomeUntil);
  assert.equal((await pool.query("SELECT 1 FROM sb78.billing_ledger WHERE event_type='welcome_box_30d' AND owner_user_id=$1",[u.id])).rowCount,1);
  const profile=await send('/profile/me',{origin,token:u.accessToken});assert.equal(profile.status,200);assert.equal(profile.data.profile.id,u.id);
  const post=(path,body)=>send(path,{origin,token:u.accessToken,body});
  const pulse=await post('/analytics/pulse',{sessionId:randomUUID(),seq:0,activeSeconds:0});
  assert.equal(pulse.status,200,JSON.stringify(pulse.data));
  assert.equal(Boolean(pulse.data.excluded),i===0);
  assert.equal((await pool.query('SELECT 1 FROM sb78.analytics_daily WHERE user_id=$1',[u.id])).rowCount,i);
  const token='fixture-'+randomUUID();
  assert.equal((await post('/notifications/devices/register',{token,platform:'android'})).status,200);
  assert.deepEqual(await pushDevices.tokens(u.id),[{token,platform:'android'}]);
  assert.equal((await post('/notifications/devices/revoke',{token})).status,200);
  assert.deepEqual(await pushDevices.tokens(u.id),[]);
  const login=await send('/auth/login',{origin,body:{email:u.email,password}});assert.equal(login.status,200);assert.equal(login.data.uid,u.id);
  const refresh=await send('/auth/refresh',{origin,body:{refreshToken:u.refreshToken}});assert.equal(refresh.status,200);assert.equal(refresh.data.uid,u.id);
 }
 assert.equal(otpCalls,2);
 edge['X-SB78-Client-IP']='192.0.2.3';
 const u=fixture[1],origin='https://localhost',email=u.email;
 const recover=await send('/auth/recover',{origin,body:{email}});
 assert.equal(recover.status,202);assert.deepEqual(recover.data,{accepted:true});
 const unknown=await send('/auth/recover',{origin,body:{email:'missing-'+randomUUID()+'@example.test'}});
 assert.equal(unknown.status,202);assert.deepEqual(unknown.data,recover.data);
 const next='ChangedFixture2027!';
 const reset=otp=>send('/auth/reset',{origin,body:{email,otp,password:next}});
 assert.equal((await reset('333333')).status,401);
 const changed=await reset('654321');assert.equal(changed.status,200);assert.deepEqual(changed.data,{changed:true});
 assert.equal((await reset('654321')).status,401);
 assert.equal((await send('/auth/login',{origin,body:{email,password}})).status,401);
 assert.equal((await send('/auth/login',{origin,body:{email,password:next}})).status,200);
 assert.equal((await pool.query("SELECT 1 FROM sb78.billing_ledger WHERE event_type='welcome_box_30d' AND owner_user_id=$1",[u.id])).rowCount,1);
 console.log('FRESH_WELCOME_RECOVERY_LOGOUT_OK');
 const denied=await send('/profile/me',{token:'unverified'});assert.equal(denied.status,401);
 // Legacy drift between status and raw_profile must still block the account
 // in the new candidate; restore the synthetic record for the CI snapshot.
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile||'{\"isSuspended\":true}'::jsonb WHERE id=$1",[fixture[0].id]);
 assert.equal((await send('/auth/me',{token:fixture[0].accessToken})).status,403);
 assert.equal((await send('/auth/login',{body:{email:fixture[0].email,password}})).status,403);
 assert.equal((await send('/auth/me',{token:fixture[1].accessToken})).status,200);
 await pool.query("UPDATE sb78.users SET raw_profile=raw_profile-'isSuspended' WHERE id=$1",[fixture[0].id]);
 assert.equal((await send('/auth/logout',{origin,token:u.accessToken,body:{}})).status,200);
 assert.equal((await send('/auth/me',{origin,token:u.accessToken})).status,401);
 console.log('Production candidate: real PostgreSQL registration, two independent identities and cities, OTP-only, consent records, login/refresh, cross-intent and suspended account rejection through isolated HTTP gateway verified with synthetic Auth.');
}finally{for(const server of servers.reverse())await new Promise(r=>server.close(r));await pool.end();}
