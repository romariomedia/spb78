import nodemailer from 'nodemailer';
const emailPattern=/^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;
const invalid=()=>Object.assign(Error('ADMIN_SMTP_CONFIG_REQUIRED'),{code:'ADMIN_SMTP_CONFIG_REQUIRED',status:503});
/** Dedicated stage settings only; do not silently reuse production credentials. */
export function createRussianAdminSmtp(env=process.env,{createTransport=nodemailer.createTransport}={}){
 const host=env.SB_ADMIN_SMTP_HOST,port=Number(env.SB_ADMIN_SMTP_PORT||465);
 const user=env.SB_ADMIN_SMTP_USER,pass=env.SB_ADMIN_SMTP_PASS;
 const recipient=env.SB_ADMIN_STAGE_EMAIL?.trim().toLowerCase(),from=env.SB_ADMIN_SMTP_FROM||user;
 if(typeof host!=='string'||!/^[a-z0-9.-]{1,253}$/i.test(host)||![465,587].includes(port)||
  typeof user!=='string'||!user||typeof pass!=='string'||!pass||
  !emailPattern.test(recipient||'')||!emailPattern.test(from||''))throw invalid();
 const transport=createTransport({host,port,secure:port===465,requireTLS:port===587,
  auth:{user,pass},tls:{minVersion:'TLSv1.2',rejectUnauthorized:true},
  connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,
  disableFileAccess:true,disableUrlAccess:true});
 return Object.freeze({
  verify:()=>transport.verify(),
  async sendOtp({email,code}){
   if(email!==recipient||typeof code!=='string'||!/^\d{4}$/.test(code))throw invalid();
   const result=await transport.sendMail({from,to:recipient,subject:'SportBuddy78 — тестовый код администратора',
    text:'Ваш одноразовый код: '+code+'\nКод действует 10 минут. Никому не сообщайте его.'});
   if(!Array.isArray(result.accepted)||!result.accepted.some(x=>String(x).toLowerCase()===recipient))throw Error('ADMIN_SMTP_NOT_ACCEPTED');
  }
 });
}
