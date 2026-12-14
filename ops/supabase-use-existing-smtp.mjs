#!/usr/bin/env node
// Only the existing project's SMTP credentials are reused, never printed.
// No main release changes, no public port changes, no DB modifications.
import fs from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {parseEnv,isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';
import nodemailer from 'nodemailer';

const ROOT='/opt/supabase/supabase/docker';
const CURRENT='/opt/sportbuddy-current';
const KEYS=['SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASS','SMTP_ADMIN_EMAIL','SMTP_SENDER_NAME'];
const fail=code=>{throw Error(code);};
const validEmail=value=>/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(value||'');

export function smtpFromSportBuddy(config){
 const host=String(config.SMTP_HOST||'').toLowerCase(),port=String(config.SMTP_PORT||''),user=config.SMTP_USER,pass=config.SMTP_PASS;
 if(!['smtp.yandex.ru','smtp.mail.ru'].includes(host)||!['465','587'].includes(port)||!validEmail(user)||
    typeof pass!=='string'||pass.length<8||/^(fake|your|change)/i.test(pass)||/[\r\n'\0]/.test(pass)||/@example\./i.test(user)||/^your[-_]/i.test(user))fail('SMTP_EXISTING_CONFIGURATION_UNSUITABLE');
 return {SMTP_HOST:host,SMTP_PORT:port,SMTP_USER:user,SMTP_PASS:pass,SMTP_ADMIN_EMAIL:user,SMTP_SENDER_NAME:'SportBuddy78'};
}

export function updateSmtpDotenv(original,values){
 let candidate=original;
 for(const key of KEYS){
  const value=values[key];if(typeof value!=='string'||/[\r\n'\0]/.test(value))fail('SMTP_UNSUPPORTED_VALUE');
  const pattern=new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=.*$`,'gm');
  const matches=[...candidate.matchAll(pattern)];if(matches.length>1)fail('SMTP_DUPLICATE_ENV_KEY');
  const line=`${key}='${value}'`;
  if(matches.length)candidate=candidate.replace(pattern,()=>line);else candidate=candidate.replace(/\s*$/,'')+'\n'+line+'\n';
 }
 const expected={...parseEnv(original),...values};
 if(!isDeepStrictEqual(parseEnv(candidate),expected))fail('SMTP_ENV_DIFF_UNEXPECTED');
 return candidate;
}

export function verifyOnlyAuthSmtpDiff(before,after,values){
 if(before.name!=='supabase'||after.name!=='supabase'||before.services?.auth?.container_name!=='supabase-auth')fail('SMTP_WRONG_COMPOSE_PROJECT');
 const config=before.services.auth.environment;
 if(config?.GOTRUE_MAILER_AUTOCONFIRM!=='false'||config?.GOTRUE_EXTERNAL_EMAIL_ENABLED!=='true'||config?.GOTRUE_DISABLE_SIGNUP!=='false')fail('SMTP_AUTH_CONFIRMATION_UNSAFE');
 const expected=structuredClone(before);
 for(const key of KEYS)expected.services.auth.environment['GOTRUE_'+key]=values[key];
 if(!isDeepStrictEqual(after,expected))fail('SMTP_COMPOSE_DIFF_NOT_LIMITED_TO_AUTH');
 return true;
}

function docker(args){
 const clean={...process.env};for(const key of KEYS)delete clean[key];
 try{return execFileSync('docker',args,{cwd:ROOT,env:clean,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:120000,maxBuffer:8*1024*1024}).trim();}
 catch{fail('SMTP_DOCKER_COMMAND_FAILED');}
}
const compose=(file,args)=>docker(['compose','-p','supabase','--project-directory',ROOT,'--env-file',file,'-f',path.join(ROOT,'docker-compose.yml'),'-f',path.join(ROOT,'docker-compose.override.yml'),...args]);
const inspect=name=>JSON.parse(docker(['inspect',name]))[0];
const envOf=container=>Object.fromEntries(container.Config.Env.map(value=>{const i=value.indexOf('=');return [value.slice(0,i),value.slice(i+1)];}));
function checkPorts(){
 for(const [name,ports] of [['supabase-envoy',[8000]],['supabase-studio',[3000]],['supabase-pooler',[5432,6543]]]){
  const c=inspect(name);if(c.Config.Labels['com.docker.compose.project']!=='supabase')fail('SMTP_WRONG_COMPOSE_PROJECT');
  for(const port of ports){const b=c.HostConfig.PortBindings?.[port+'/tcp'];if(b?.length!==1||b[0].HostIp!=='127.0.0.1'||b[0].HostPort!==String(port))fail('SMTP_LOOPBACK_REQUIRED');}
 }
}
async function waitHealthy(values){
 for(let i=0;i<30;i++){
  const c=inspect('supabase-auth');const env=envOf(c);
  if(KEYS.every(k=>env['GOTRUE_'+k]===values[k])&&env.GOTRUE_MAILER_AUTOCONFIRM==='false'&&c.State.Health?.Status==='healthy')return;
  await new Promise(resolve=>setTimeout(resolve,2000));
 }
 fail('SMTP_AUTH_HEALTH_CHECK_FAILED');
}
async function main(){
 const mode=process.argv[2]||'--check';if(!['--check','--apply'].includes(mode)||process.argv.length>3)fail('SMTP_USAGE_CHECK_OR_APPLY');
 if(process.platform!=='linux'||process.getuid?.()!==0||fs.realpathSync(ROOT)!==ROOT)fail('SMTP_EXPECTED_VPS');
 const release=fs.realpathSync(CURRENT);if(!/^\/opt\/sportbuddy-releases\/[a-f0-9]{40}$/.test(release))fail('SMTP_ACTIVE_RELEASE_NOT_RECOGNIZED');
 const source=path.join(release,'.env'),target=path.join(ROOT,'.env');
 for(const file of [source,target])if(!fs.lstatSync(file).isFile()||fs.lstatSync(file).isSymbolicLink())fail('SMTP_ENV_NOT_REGULAR_FILE');
 checkPorts();
 const state=docker(['exec','-u','postgres','supabase-db','psql','-X','-w','-U','postgres','-d','postgres','-At','-v','ON_ERROR_STOP=1','-c',"SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM auth.users) AND NOT EXISTS(SELECT 1 FROM sb78.users) AND NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='sb78_api' AND rolcanlogin) THEN 'ready' ELSE 'stop' END;"]);
 if(state!=='ready')fail('SMTP_STAGING_DATABASE_NOT_EMPTY_OR_ROLE_ACTIVE');
 const values=smtpFromSportBuddy(parseEnv(fs.readFileSync(source,'utf8')));
 const transport=nodemailer.createTransport({host:values.SMTP_HOST,port:Number(values.SMTP_PORT),secure:values.SMTP_PORT==='465',requireTLS:values.SMTP_PORT==='587',auth:{user:values.SMTP_USER,pass:values.SMTP_PASS},tls:{rejectUnauthorized:true},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,disableFileAccess:true,disableUrlAccess:true});
 try{await transport.verify();}catch(error){const safe=['EAUTH','ECONNECTION','ETIMEDOUT','ESOCKET','EDNS','ETLS'].includes(error?.code)?error.code:'FAILED';fail('SMTP_EXISTING_VERIFY_'+safe);}finally{transport.close();}
 console.log('Existing SportBuddy SMTP authentication verified (no email sent).');
 const original=fs.readFileSync(target,'utf8'),suffix=randomBytes(6).toString('hex'),temp=target+'.sb78-candidate-'+suffix,backup=target+'.sb78-backup-'+suffix;
 fs.writeFileSync(temp,updateSmtpDotenv(original,values),{flag:'wx',mode:0o600});
 let installed=false;
 try{
  const before=JSON.parse(compose(target,['config','--format','json']));
  const after=JSON.parse(compose(temp,['config','--format','json']));
  verifyOnlyAuthSmtpDiff(before,after,values);
  console.log('Verified Compose diff: SMTP settings of supabase-auth only.');
  if(mode==='--check'){console.log('SMTP dry run passed; no persistent changes.');return;}
  fs.copyFileSync(target,backup,fs.constants.COPYFILE_EXCL);fs.chmodSync(backup,0o600);console.log('Private backup: '+backup);
  fs.renameSync(temp,target);installed=true;
  try{
   compose(target,['up','-d','--no-deps','--pull','never','--force-recreate','auth']);
   await waitHealthy(values);checkPorts();
   console.log('SB78 SMTP CONFIGURED; auth healthy, private ports unchanged.');
  }catch{
   const restore=target+'.sb78-restore-'+suffix;
   fs.copyFileSync(backup,restore,fs.constants.COPYFILE_EXCL);fs.chmodSync(restore,0o600);fs.renameSync(restore,target);
   try{compose(target,['up','-d','--no-deps','--pull','never','--force-recreate','auth']);}catch{fail('SMTP_ROLLBACK_RECREATE_FAILED');}
   fail('SMTP_APPLY_FAILED_PREVIOUS_CONFIG_RESTORED');
  }
 }finally{if(!installed)fs.rmSync(temp,{force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{await main();}catch(error){console.error(/^SMTP_[A-Z_]+$/.test(error.message)?error.message:'SMTP_OPERATION_FAILED');process.exitCode=1;}
}
