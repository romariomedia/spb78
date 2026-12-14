#!/usr/bin/env node
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const placeholder=value=>!value||/(^fake[_-]|^your[_-]|^change[_-]?me$|^example$|@example\.(com|org|test)$)/i.test(value);
export function summarizeSmtp(env){
 const host=env.GOTRUE_SMTP_HOST||'';
 const port=env.GOTRUE_SMTP_PORT||'';
 return {host:/^[a-zA-Z0-9.-]{1,253}$/.test(host)?host:'missing-or-invalid',port:/^\d{1,5}$/.test(port)?Number(port):null,
  usernameConfigured:!!env.GOTRUE_SMTP_USER,passwordConfigured:!!env.GOTRUE_SMTP_PASS,
  likelyPlaceholder:placeholder(env.GOTRUE_SMTP_USER)||placeholder(env.GOTRUE_SMTP_PASS)||placeholder(env.GOTRUE_SMTP_ADMIN_EMAIL),
  customConfirmationTemplate:!!env.GOTRUE_MAILER_TEMPLATES_CONFIRMATION};
}
export function summarizeAuthLogs(logText){
 const result={signupStatuses:{},categories:{},signupEvents:0};
 const increment=(map,key)=>{map[key]=(map[key]||0)+1;};
 const categories=[
  ['dns_resolution_failure',/no such host|name resolution|server misbehaving|dns lookup/i],
  ['connection_refused',/connection refused/i],
  ['network_timeout',/timeout|deadline exceeded|i\/o timeout/i],
  ['smtp_authentication_failed',/\b535\b|smtp.{0,50}auth.{0,40}(fail|invalid|denied)|authentication failed|invalid credentials/i],
  ['smtp_relay_rejected',/relay access denied|relay denied|\b550\b|\b553\b|sender address rejected/i],
  ['smtp_tls_error',/x509|tls handshake|certificate verify|certificate signed/i],
  ['email_rate_limit',/over_email_send_rate_limit|email rate limit|too many emails/i],
  ['password_validation_rejected',/password cannot be longer|password should be at least|password strength|weak_password/i],
  ['signup_denied',/signup_disabled|email_provider_disabled|email_address_not_authorized|validation_failed/i],
  ['smtp_send_error',/failed to send.{0,40}(email|mail)|error sending.{0,40}(email|mail)|smtp.{0,30}(error|failed)|gomail/i]
 ];
 for(const line of logText.split(/\r?\n/)){
  if(!line)continue;
  let entry;try{entry=JSON.parse(line);}catch{/* some versions print plaintext */}
  const signup=entry?.path==='/signup'||entry?.path==='/auth/v1/signup'||/\/(?:auth\/v1\/)?signup\b/.test(line);
  const mail=signup||/smtp|mailer|confirmation|send email|gomail/i.test(line);
  if(!mail)continue;
  if(signup){
   result.signupEvents++;
   const status=entry?.status??entry?.status_code;
   if(Number.isInteger(Number(status))&&Number(status)>=100&&Number(status)<=599)increment(result.signupStatuses,String(Number(status)));
  }
  for(const [kind,pattern] of categories)if(pattern.test(line))increment(result.categories,kind);
 }
 return result;
}

function docker(args){
 const result=spawnSync('docker',args,{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:20000,maxBuffer:8*1024*1024});
 if(result.status!==0)throw Error('MAIL_DIAGNOSTIC_DOCKER_FAILED');
 return result;
}
function main(){
 if(process.platform!=='linux'||process.getuid?.()!==0)throw Error('MAIL_DIAGNOSTIC_EXPECTED_VPS_ROOT');
 const [container]=JSON.parse(docker(['inspect','supabase-auth']).stdout);
 if(container.Config.Labels['com.docker.compose.project']!=='supabase')throw Error('MAIL_DIAGNOSTIC_WRONG_PROJECT');
 const env=Object.fromEntries(container.Config.Env.map(x=>{const i=x.indexOf('=');return [x.slice(0,i),x.slice(i+1)];}));
 console.log('=== SMTP CONFIG (no credentials) ===');
 console.log(JSON.stringify(summarizeSmtp(env),null,2));
 console.log('=== AUTH LOG CATEGORIES (no raw logs) ===');
 const logs=docker(['logs','--since','30m','--tail','600','supabase-auth']);
 console.log(JSON.stringify(summarizeAuthLogs(logs.stdout+'\n'+logs.stderr),null,2));
 console.log('=== DATABASE STATE (counts only) ===');
 const state=docker(['exec','-u','postgres','supabase-db','psql','-X','-w','-U','postgres','-d','postgres','-At','-F','|','-v','ON_ERROR_STOP=1','-c',`SELECT
  (SELECT count(*) FROM auth.users),
  (SELECT count(*) FROM auth.users WHERE confirmation_sent_at IS NOT NULL),
  (SELECT count(*) FROM auth.users WHERE email_confirmed_at IS NOT NULL),
  (SELECT count(*) FROM sb78.registration_intents),
  (SELECT count(*) FROM sb78.users),
  (SELECT rolcanlogin FROM pg_roles WHERE rolname='sb78_api');`]).stdout.trim().split('|');
 if(state.length!==6||state.slice(0,5).some(v=>!/^\d+$/.test(v))||!['t','f'].includes(state[5]))throw Error('MAIL_DIAGNOSTIC_UNEXPECTED_DB_RESULT');
 console.log(JSON.stringify({authUsers:Number(state[0]),confirmationRecorded:Number(state[1]),emailConfirmed:Number(state[2]),registrationIntents:Number(state[3]),appUsers:Number(state[4]),runtimeLoginEnabled:state[5]==='t'},null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{main();}catch(error){console.error(/^MAIL_DIAGNOSTIC_[A-Z_]+$/.test(error.message)?error.message:'MAIL_DIAGNOSTIC_FAILED');process.exitCode=1;}
}
