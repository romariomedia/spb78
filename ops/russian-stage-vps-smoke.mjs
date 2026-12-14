#!/usr/bin/env node
// One operator-controlled, temporary loopback-only smoke test on the specific
// Russian VPS. No SMTP/Compose changes, no forwarding and no secret output.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash,createHmac,pbkdf2Sync,randomBytes} from 'node:crypto';
import {parseEnv} from 'node:util';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {createRussianAuthClient} from '../server/russian-auth.js';
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {createFreshRegistrationService} from '../server/russian-fresh-account.js';
import {createRussianStageApp} from '../server/russian-stage-app.js';
import {USER_LEGAL_VERSION} from '../shared/legal-version.js';

const ROOT='/opt/supabase/supabase/docker';
const fail=code=>{throw Error(code);};
const random=()=>randomBytes(32).toString('hex');
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function parseEmailConfirmation(value){
 const input=value.trim();
 if(/^\d{6,10}$/.test(input))return {otp:input};
 let url;try{url=new URL(input);}catch{fail('STAGE_INVALID_CONFIRMATION_INPUT');}
 // Parse locally only. Never fetch, open or follow this URL.
 if(!['http:','https:'].includes(url.protocol)||!['signup','email'].includes(url.searchParams.get('type')))fail('STAGE_INVALID_CONFIRMATION_INPUT');
 const token=url.searchParams.get('token_hash')||url.searchParams.get('token');
 if(!token||!/^[a-zA-Z0-9_-]{32,256}$/.test(token))fail('STAGE_INVALID_CONFIRMATION_INPUT');
 return {tokenHash:token};
}

export function stageInputFromEnv(env=process.env){
 const email=String(env.SB_STAGE_TEST_EMAIL||'').trim().toLowerCase();
 if(email&&(!emailPattern.test(email)||email.length>320))fail('STAGE_INVALID_TEST_EMAIL');
 const confirmation=env.SB_STAGE_TEST_CONFIRM;
 if(confirmation!==undefined&&confirmation!=='TEST')fail('STAGE_CANCELLED');
 return {email,confirmed:confirmation==='TEST'};
}
export const newTestPassword=()=>`Sb78Test9-${randomBytes(24).toString('hex')}`;

/** The same fresh credential is kept across bounded pooler-cache retries.
 * Never retry other errors, use a different password, or weaken role checks. */
export async function connectStagePool(env,{createPool=createRussianPostgresPool,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),onRetry=()=>{}}={}){
 for(let attempt=0;attempt<3;attempt++){
  const pool=createPool(env);
  try{await pool.query('SELECT 1 FROM sb78.registration_intents LIMIT 1');return pool;}
  catch(error){
   await pool.end().catch(()=>{});
   if(error?.code!=='28P01'||attempt===2)throw error;
   onRetry(attempt+1);await wait(20000*(attempt+1));
  }
 }
 fail('STAGE_POOLER_CONNECTION_FAILED');
}

export function scramVerifier(password,salt=randomBytes(16)){
 const it=4096,salted=pbkdf2Sync(password,salt,it,32,'sha256');
 const client=createHmac('sha256',salted).update('Client Key').digest();
 const stored=createHash('sha256').update(client).digest();
 const server=createHmac('sha256',salted).update('Server Key').digest();
 return `SCRAM-SHA-256$${it}:${salt.toString('base64')}$${stored.toString('base64')}:${server.toString('base64')}`;
}

function docker(args,input){
 try{return execFileSync('docker',args,{encoding:'utf8',input,stdio:[input===undefined?'ignore':'pipe','pipe','pipe'],timeout:20000,maxBuffer:4*1024*1024}).trim();}
 catch{fail('STAGE_DOCKER_COMMAND_FAILED');}
}
function verifyDirectRuntimeLogin(password){
 // Docker inherits the secret through the client environment (not command
 // arguments). The DB container's loopback remains unpublished; this does not
 // modify pg_hba, the DB port, or Supavisor configuration.
 try{
  const identity=execFileSync('docker',['exec','-e','PGPASSWORD','-u','postgres','supabase-db','psql','-h','127.0.0.1','-p','5432','-X','-w','-U','sb78_api','-d','postgres','-At','-v','ON_ERROR_STOP=1','-c','SELECT current_user;'],{
   env:{...process.env,PGPASSWORD:password},encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:10000,maxBuffer:1024*1024}).trim();
  if(identity!=='sb78_api')fail('STAGE_DIRECT_LOGIN_FAILED');
 }catch{fail('STAGE_DIRECT_LOGIN_FAILED');}
}
const inspect=name=>JSON.parse(docker(['inspect',name]))[0];
const envOf=container=>Object.fromEntries(container.Config.Env.map(value=>{const i=value.indexOf('=');return [value.slice(0,i),value.slice(i+1)];}));
const sql=(statement)=>docker(['exec','-i','-u','postgres','supabase-db','psql','-X','-w','-U','postgres','-d','postgres','-At','-v','ON_ERROR_STOP=1'],statement+'\n');
function ensureLoopback(container,port){
 const binding=container.HostConfig.PortBindings?.[port+'/tcp'];
 if(binding?.length!==1||binding[0].HostIp!=='127.0.0.1'||binding[0].HostPort!==String(port))fail('STAGE_UNSAFE_PORT');
}

async function main(){
 if(process.platform!=='linux'||process.getuid?.()!==0||!process.stdin.isTTY||fs.realpathSync(ROOT)!==ROOT)fail('STAGE_EXPECTED_ROOT_VPS_TTY');
 const input=stageInputFromEnv();
 const db=inspect('supabase-db'),pooler=inspect('supabase-pooler'),gateway=inspect('supabase-envoy'),authContainer=inspect('supabase-auth');
 for(const c of [db,pooler,gateway,authContainer]){
  if(c.Config.Labels['com.docker.compose.project']!=='supabase'||!c.State.Running)fail('STAGE_WRONG_SUPABASE_PROJECT');
 }
 ensureLoopback(pooler,5432);ensureLoopback(gateway,8000);
 const authEnv=envOf(authContainer);
 if(authEnv.GOTRUE_MAILER_AUTOCONFIRM!=='false'||authEnv.GOTRUE_EXTERNAL_EMAIL_ENABLED!=='true'||authEnv.GOTRUE_DISABLE_SIGNUP!=='false')fail('STAGE_EMAIL_CONFIRMATION_NOT_ENFORCED');
 for(const k of ['GOTRUE_SMTP_HOST','GOTRUE_SMTP_PORT','GOTRUE_SMTP_USER','GOTRUE_SMTP_PASS','GOTRUE_SMTP_ADMIN_EMAIL'])if(!authEnv[k])fail('STAGE_SMTP_NOT_CONFIGURED');
 const config=parseEnv(fs.readFileSync(ROOT+'/.env','utf8'));
 const tenant=envOf(pooler).POOLER_TENANT_ID||config.POOLER_TENANT_ID;
 if(!/^[A-Za-z0-9_-]{1,80}$/.test(tenant||''))fail('STAGE_POOLER_TENANT_REQUIRED');
 const auth=createRussianAuthClient({env:{SB_SUPABASE_LOCAL_URL:'http://127.0.0.1:8000',SB_SUPABASE_ANON_KEY:config.ANON_KEY}});
 const state=sql(`SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM auth.users) AND NOT EXISTS(SELECT 1 FROM sb78.users)
   AND NOT EXISTS(SELECT 1 FROM sb78.registration_intents WHERE consumed_at IS NOT NULL)
   AND EXISTS(SELECT 1 FROM pg_roles WHERE rolname='sb78_api' AND NOT rolcanlogin AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolreplication AND NOT rolbypassrls)
   AND pg_has_role('sb78_api','sb78_runtime','USAGE') AND has_schema_privilege('sb78_api','sb78','USAGE')
   AND NOT has_schema_privilege('sb78_api','sb78','CREATE') AND NOT has_schema_privilege('sb78_api','public','CREATE')
   AND NOT has_table_privilege('sb78_api','auth.users','SELECT') AND NOT has_table_privilege('sb78_api','storage.objects','SELECT')
 THEN 'ready' ELSE 'stop' END;`);
 if(state!=='ready')fail('STAGE_DATABASE_NOT_CLEAN_OR_ROLE_UNSAFE');
 let muted=false,enabled=false,pool,server;
 const out=new Writable({write(chunk,encoding,callback){if(!muted)process.stdout.write(chunk);callback();}});
 const rl=createInterface({input:process.stdin,output:out,terminal:true});
 const hidden=async prompt=>{process.stdout.write(prompt);muted=true;try{return (await rl.question('')).trim();}finally{muted=false;process.stdout.write('\n');}};
 const disable=()=>{if(enabled){sql('ALTER ROLE sb78_api NOLOGIN PASSWORD NULL;');enabled=false;console.log('Temporary runtime login disabled.');}};
 const stop=()=>{try{disable();}catch{console.error('STAGE_REVOKE_FAILED: manually disable sb78_api login');}process.exit(130);};
 process.once('SIGINT',stop);process.once('SIGTERM',stop);rl.once('SIGINT',stop);
 try{
  let email=input.email;
  while(!email){
   const value=(await rl.question('Твой тестовый email (адрес не скрыт): ')).trim().toLowerCase();
   if(emailPattern.test(value)&&value.length<=320)email=value;
   else console.log('Адрес не распознан. Введи email и нажми Enter (Ctrl+C отменяет тест).');
  }
  if(!input.confirmed){
   let confirmation='';
   while(!confirmation)confirmation=(await rl.question('Введи TEST для создания одного тестового аккаунта: ')).trim();
   if(confirmation!=='TEST')fail('STAGE_CANCELLED');
  }
  const password=random(),stageKey=random();
  // Only the salted SCRAM verifier is sent to PostgreSQL, not the password.
  sql(`ALTER ROLE sb78_api LOGIN PASSWORD '${scramVerifier(password)}';`);enabled=true;
  verifyDirectRuntimeLogin(password);
  console.log('Direct restricted PostgreSQL login verified.');
  pool=await connectStagePool({SB_POSTGRES_URL:`postgres://sb78_api.${tenant}:${password}@127.0.0.1:5432/postgres`},{onRetry:()=>console.log('Supavisor возвращает прежние данные авторизации. Повторяем с тем же паролем после паузы...')});
  console.log('Restricted runtime connection via local Supavisor verified.');
  const registration=createFreshRegistrationService({pool,auth,secret:random()});
  const app=createRussianStageApp({pool,auth,registration,stageKey,allowedEmail:email});
  server=createServer(app);server.listen(3011,'127.0.0.1');await once(server,'listening');
  const root='http://127.0.0.1:3011';
  const request=async(path,body,accessToken)=>{
   const response=await fetch(root+path,{method:body?'POST':'GET',headers:{'X-SB78-Stage-Key':stageKey,...(body?{'Content-Type':'application/json'}:{}),...(accessToken?{Authorization:'Bearer '+accessToken}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
   const result=await response.json();
   if(!response.ok)fail(/^(FRESH_|LOCAL_AUTH_|STAGE_)[A-Z_]+$/.test(result.error||'')?result.error:'STAGE_HTTP_FAILED');
   return result;
  };
  await request('/health');
  const userPassword=newTestPassword();
  const {intentId}=await request('/auth/register',{email,password:userPassword,name:'Тестовый Атлет',gender:'male',city:'khb',adultConfirmed:true,termsAccepted:true,personalDataAccepted:true,legalVersion:USER_LEGAL_VERSION});
  console.log('Регистрация принята. Проверь входящие и спам. НЕ переходи по ссылке из письма.');
  console.log('Скопируй код или полную ссылку из письма в скрытый локальный ввод; не присылай их в чат.');
  let proof;
  while(!proof){
   const raw=await hidden('Код или ссылка (символы не отображаются): ');
   try{proof=parseEmailConfirmation(raw);}catch{console.log('Код или ссылка не распознаны. Повтори ввод; письмо заново не отправляется. Ctrl+C — выход.');}
  }
  const result=await request('/auth/confirm',{email,intentId,...proof});
  const me=await request('/auth/me',undefined,result.accessToken);
  if(me.uid!==result.uid||me.city!=='Хабаровск')fail('STAGE_PROFILE_MISMATCH');
  const login=await request('/auth/login',{email,password:userPassword});
  if(login.uid!==result.uid)fail('STAGE_LOGIN_MISMATCH');
  const refreshed=await request('/auth/refresh',{refreshToken:login.refreshToken});
  if(refreshed.uid!==result.uid)fail('STAGE_REFRESH_MISMATCH');
  const totals=await pool.query(`SELECT (SELECT count(*)::int FROM sb78.users) AS users,
   (SELECT count(*)::int FROM sb78.legal_acceptances) AS consents,
   (SELECT count(*)::int FROM sb78.feed_posts) AS posts,(SELECT count(*)::int FROM sb78.chats) AS chats`);
  const counts=totals.rows[0];if(counts.users!==1||counts.consents!==2||counts.posts!==0||counts.chats!==0)fail('STAGE_COUNTS_MISMATCH');
  console.log('SB78 REAL AUTH SMOKE PASSED');console.log(JSON.stringify(counts));
  console.log('Synthetic test account remains isolated. No live production service was changed.');
 }finally{
  rl.close();process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop);
  try{if(server?.listening)await new Promise(resolve=>server.close(resolve));if(pool)await pool.end();}finally{
   try{disable();}catch{console.error('STAGE_REVOKE_FAILED: manually disable sb78_api login');fail('STAGE_REVOKE_FAILED');}
  }
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{await main();}catch(error){
  const safe=/^(STAGE_|LOCAL_|FRESH_)[A-Z_]+$/.test(error.message)?error.message:
   ['28P01','42501','3D000','ECONNREFUSED','ETIMEDOUT'].includes(error.code)?`STAGE_CONNECTION_${error.code}`:'SB78_STAGE_FAILED (details suppressed)';
  console.error(safe);process.exitCode=1;
 }
}
