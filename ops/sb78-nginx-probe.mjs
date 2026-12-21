import {mkdtemp,readFile,writeFile,rm,access} from 'node:fs/promises';
import {request} from 'node:http';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {requireProductionKey} from '../server/russian-production-policy.js';

function get(socketPath,path,headers={}){
 return new Promise((ok,fail)=>{
  const req=request({socketPath,path,headers:{Host:'sportbuddy78.pro',...headers},agent:false,timeout:8000},res=>{
   let body='';res.setEncoding('utf8');
   res.on('data',chunk=>{body+=chunk;});
   res.once('end',()=>ok({status:res.statusCode,body,headers:res.headers}));
   res.once('error',fail);
  });
  req.on('timeout',()=>req.destroy(Error('NGINX_TIMEOUT')));
  req.on('error',fail);req.end();
 });
}
// Separate unprivileged nginx master, Unix socket only, single-use key.
// No /etc/nginx includes, no public listeners, no requests to the legacy app.
export async function probeNginx(ingressKey){
 requireProductionKey(ingressKey);
 const dir=await mkdtemp('/tmp/sb78-nginx-');
 let child,exited;
 try{
  const path=dir+'/local.sock';
  const proxy=(await readFile(new URL('./sb78-production-proxy.conf.template',import.meta.url),'utf8'))
   .replace('__CLIENT_IP__','127.0.0.1').replace('__INGRESS_KEY__',ingressKey);
  const conf=`daemon off;
worker_processes 1;
pid ${dir}/nginx.pid;
error_log /dev/null crit;
events { worker_connections 128; }
http {
 access_log off;
 client_body_temp_path ${dir}/body;
 proxy_temp_path ${dir}/proxy;
 fastcgi_temp_path ${dir}/fastcgi;
 scgi_temp_path ${dir}/scgi;
 uwsgi_temp_path ${dir}/uwsgi;
 server {
  listen unix:${path};
  server_name sportbuddy78.pro;
  ${proxy}
 }
}`;
  await writeFile(dir+'/nginx.conf',conf,{mode:0o600});
  const args=['-p',dir+'/','-c',dir+'/nginx.conf','-e','stderr'];
  execFileSync('/usr/sbin/nginx',['-t',...args],{stdio:'ignore',timeout:6000});
  child=spawn('/usr/sbin/nginx',args,{stdio:'ignore'});
  exited=once(child,'exit');
  for(let n=0;n<60;n++){
   if(await access(path).then(()=>true,()=>false))break;
   await delay(50);
  }
  const headers={'X-SB78-UI':'1',Origin:'https://localhost'};
  const home=await get(path,'/');
  if(home.status!==200||!home.body.includes('content="migrated-production"'))throw Error('NGINX_HOME');
  const offer=await get(path,'/api/auth/offer',headers);
  if(offer.status!==200||offer.headers['access-control-allow-origin']!==headers.Origin||!JSON.parse(offer.body).trialDays)throw Error('NGINX_OFFER');
  const icon=await get(path,'/favicon.ico');
  if(icon.status!==200||!icon.body.length)throw Error('NGINX_ICON');
  if((await get(path,'/admin-stage-api/presentation',headers)).status!==404)throw Error('NGINX_ADMIN');
  console.log('NGINX_ISOLATED_OK');
 }finally{
  if(child&&child.exitCode===null&&child.signalCode===null){
   child.kill('SIGTERM');
   const timer=setTimeout(()=>child.kill('SIGKILL'),3000);
   try{await exited;}finally{clearTimeout(timer);}
  }
  await rm(dir,{recursive:true,force:true});
 }
}
