import nodemailer from 'nodemailer';
import {incidentEmail} from './russian-incident-monitor.js';
const email=/^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;
export function createRussianMonitorMail(env=process.env,{createTransport=nodemailer.createTransport,scope='local'}={}){
 if(!['local','external'].includes(scope))throw Error('MONITOR_SCOPE_INVALID');
 const host=env.SB_MONITOR_SMTP_HOST,port=Number(env.SB_MONITOR_SMTP_PORT||465),user=env.SB_MONITOR_SMTP_USER,pass=env.SB_MONITOR_SMTP_PASS,from=env.SB_MONITOR_SMTP_FROM||user,to=env.SB_MONITOR_EMAIL?.trim().toLowerCase();
 if(typeof host!=='string'||!/^[a-z0-9.-]{1,253}$/i.test(host)||![465,587].includes(port)||!user||!pass||!email.test(from??'')||!email.test(to??''))throw Error('MONITOR_SMTP_CONFIG_REQUIRED');
 const transport=createTransport({host,port,secure:port===465,requireTLS:port===587,auth:{user,pass},tls:{minVersion:'TLSv1.2',rejectUnauthorized:true},connectionTimeout:5000,greetingTimeout:5000,socketTimeout:10000,disableFileAccess:true,disableUrlAccess:true});
 return Object.freeze({async send(notices){const text=incidentEmail(notices,scope);const result=await transport.sendMail({from,to,subject:scope==='external'?'SportBuddy78 — внешнее наблюдение':'SportBuddy78 — технический мониторинг (stage)',text:text+(scope==='external'?'\n\nПроверьте доступность сайта и локальный мониторинг. Причина сбоя не устанавливается этой проверкой.':'\n\nПроверьте изолированный контур. Это локальные наблюдения, не внешняя проверка доступности.')});if(!Array.isArray(result.accepted)||!result.accepted.some(x=>String(x).toLowerCase()===to))throw Error('MONITOR_SMTP_NOT_ACCEPTED');}});
}
