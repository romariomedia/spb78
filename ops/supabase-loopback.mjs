#!/usr/bin/env node
// Supabase port hardening for the specific Reg.ru SportBuddy VPS.
// Default is a configuration-only preflight. --apply changes ONLY the existing
// Supabase override after proving that published host_ip is the sole change.
import fs from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';

const ROOT='/opt/supabase/supabase/docker';
const TARGETS={
 'api-gw':{container:'supabase-envoy',ports:[8000]},
 studio:{container:'supabase-studio',ports:[3000]},
 supavisor:{container:'supabase-pooler',ports:[5432,6543]}
};
const fail=message=>{throw new Error(message);};
const portList=ports=>['    ports: !override',...ports.map(p=>'      - "127.0.0.1:'+p+':'+p+'"')];

function serviceRange(lines,name){
 const root=lines.findIndex(line=>/^services:\s*(?:#.*)?$/.test(line));
 if(root<0||lines.filter(line=>/^services:\s*(?:#.*)?$/.test(line)).length!==1)fail('Unsupported services block in existing override');
 const nextRoot=lines.findIndex((line,i)=>i>root&&/^[^#\s]/.test(line));
 const end=nextRoot<0?lines.length:nextRoot;
 const header=new RegExp('^  '+name+':\\s*(?:#.*)?$');
 const matches=lines.map((l,i)=>i>root&&i<end&&header.test(l)?i:-1).filter(i=>i>=0);
 if(matches.length>1)fail('Duplicate service header');
 if(!matches.length)return {start:-1,end};
 const start=matches[0];
 const next=lines.findIndex((line,i)=>i>start&&i<end&&/^  [^#\s]/.test(line));
 return {start,end:next<0?end:next};
}

export function privateOverride(original){
 const lines=original.replace(/\r\n/g,'\n').split('\n');
 for(const [name,{ports}] of Object.entries(TARGETS)){
  const range=serviceRange(lines,name);
  if(range.start<0){
   lines.splice(range.end,0,'  '+name+':',...portList(ports));
   continue;
  }
  const matches=lines.map((line,i)=>i>range.start&&i<range.end&&/^    ports\s*:/.test(line)?i:-1).filter(i=>i>=0);
  if(matches.length>1)fail('Duplicate ports field');
  if(!matches.length){lines.splice(range.start+1,0,...portList(ports));continue;}
  const from=matches[0];
  let end=from+1;
  while(end<range.end&&(!lines[end].trim()||/^\s*#/.test(lines[end])||/^ {5,}\S/.test(lines[end])))end++;
  lines.splice(from,end-from,...portList(ports));
 }
 return lines.join('\n');
}

export function verifyOnlyPortBindings(before,after){
 if(before.name!=='supabase'||after.name!=='supabase')fail('Unexpected Compose project name');
 const expected=structuredClone(before);
 for(const [name,target] of Object.entries(TARGETS)){
  const service=expected.services?.[name];
  if(service?.container_name!==target.container||!Array.isArray(service.ports)||service.ports.length!==target.ports.length){
   fail('Unexpected Supabase service layout: '+name);
  }
  const seen=new Set();
  for(const p of service.ports){
   const hostPort=Number(p.published);
   if(!target.ports.includes(hostPort)||seen.has(hostPort)||Number(p.target)!==hostPort||p.protocol!=='tcp'||
     ![null,undefined,'0.0.0.0','127.0.0.1'].includes(p.host_ip)){
    fail('Unexpected port mapping for '+name);
   }
   seen.add(hostPort);
   p.host_ip='127.0.0.1';
  }
 }
 // An unfamiliar service exposing a port requires separate review.
 for(const [name,service] of Object.entries(before.services)){
  if(service.ports?.length&&!Object.hasOwn(TARGETS,name))fail('Unexpected extra published service: '+name);
 }
 if(!isDeepStrictEqual(expected,after))fail('Compose diff is not limited to the intended host_ip changes');
 return Object.entries(TARGETS).map(([name,s])=>({service:name,ports:s.ports.map(p=>'127.0.0.1:'+p)}));
}

function docker(args,root){
 try{return execFileSync('docker',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:90000,maxBuffer:8*1024*1024});}
 catch{fail('Docker command failed (details suppressed to avoid leaking configuration). Inspect locally.');}
}
function compose(root,file,args){
 return docker(['compose','-p','supabase','--project-directory',root,'-f',path.join(root,'docker-compose.yml'),'-f',file,...args],root);
}
function liveBindings(root){
 for(const {container,ports} of Object.values(TARGETS)){
  const raw=JSON.parse(docker(['inspect','-f','{{json .HostConfig.PortBindings}}',container],root));
  const names=Object.keys(raw||{});
  if(names.length!==ports.length)fail('Unexpected live port count for '+container);
  for(const port of ports){
   const bindings=raw[port+'/tcp'];
   if(bindings?.length!==1||bindings[0].HostIp!=='127.0.0.1'||Number(bindings[0].HostPort)!==port){
     fail('Live binding is not loopback on '+container+':'+port);
   }
  }
  console.log(container+': loopback bindings verified');
 }
}

function main(){
 const mode=process.argv[2]||'--check';
 if(!['--check','--apply','--verify'].includes(mode)||process.argv.length>3)fail('Usage: --check | --apply | --verify');
 if(fs.realpathSync(ROOT)!==ROOT||process.platform!=='linux')fail('Expected Supabase VPS project path');
 if(mode==='--verify'){liveBindings(ROOT);return;}
 const override=path.join(ROOT,'docker-compose.override.yml');
 if(!fs.lstatSync(override).isFile()||fs.lstatSync(override).isSymbolicLink())fail('Override must be a regular file');
 const original=fs.readFileSync(override,'utf8');
 const suffix=randomBytes(6).toString('hex');
 const temp=path.join(ROOT,'.sb78-loopback-'+suffix+'.yml');
 const candidate=privateOverride(original);
 fs.writeFileSync(temp,candidate,{flag:'wx',mode:0o600});
 let moved=false;
 try{
  const before=JSON.parse(compose(ROOT,override,['config','--format','json']));
  const after=JSON.parse(compose(ROOT,temp,['config','--format','json']));
  console.log(JSON.stringify(verifyOnlyPortBindings(before,after),null,2));
  if(mode==='--check'){console.log('Dry-run OK: no persistent changes.');return;}
  const backup=override+'.sb78-backup-'+suffix;
  fs.copyFileSync(override,backup,fs.constants.COPYFILE_EXCL);
  fs.chmodSync(backup,0o600);
  console.log('Private backup: '+backup);
  fs.renameSync(temp,override);moved=true;
  // No down, no dependency recreation, no volume removal. The old open-port
  // config is never restored automatically on failure.
  compose(ROOT,override,['up','-d','--no-deps','--force-recreate',...Object.keys(TARGETS)]);
  liveBindings(ROOT);
  console.log('Supabase loopback hardening completed.');
 }finally{if(!moved)fs.rmSync(temp,{force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{main();}catch(error){console.error(error.message);process.exitCode=1;}
}
