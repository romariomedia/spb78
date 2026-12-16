#!/usr/bin/env node
// Read-only Linux inventory. Never print addresses, secrets, nginx -T,
// process arguments, environment files, private keys or WireGuard keys.
import {execFileSync} from 'node:child_process';
import {lstatSync} from 'node:fs';
import {isIP} from 'node:net';
import {resolve} from 'node:path';
export const hostname='device-test.sportbuddy78.pro';
export function privateIpv4(value){
 if(typeof value!=='string'||isIP(value)!==4)return false;
 const [a,b]=value.split('.').map(Number);
 return a===10||a===172&&b>=16&&b<=31||a===192&&b===168;
}
export function vpnSelection({iface,address,peer}){
 if(typeof iface!=='string'||!/^[a-zA-Z0-9_-]{1,15}$/.test(iface)||iface==='lo'||!privateIpv4(address)||!privateIpv4(peer)||address===peer)throw Error('VPN_SELECTION_INVALID');
 return {iface,address,peer};
}
export function listenerSummary(output){
 const sockets=output.trim().split('\n').filter(Boolean).map(line=>line.trim().split(/\s+/)[3]??'');
 const items={};
 for(const port of [3011,3012,3013,3014,3015]){
  const endpoints=sockets.filter(x=>x.endsWith(':'+port));
  items[port]=endpoints.length===0?'absent':endpoints.every(x=>x==='127.0.0.1:'+port)?'loopback':'unsafe';
 }
 return items;
}
export function verifyWireguard({links,addresses,allowed},selection){
 const {iface,address,peer}=vpnSelection(selection);
 const link=links.find(x=>x.ifname===iface);
 const assigned=addresses.find(x=>x.ifname===iface);
 const ok=link?.linkinfo?.info_kind==='wireguard'&&link.flags?.includes('UP')&&assigned?.addr_info?.some(a=>a.family==='inet'&&a.local===address);
 // Require exactly one /32 assignment to the approved peer; reject broad
 // overlapping ranges rather than treating a VPN as an IP allowlist.
 const entries=allowed.trim().split('\n').filter(Boolean).flatMap(line=>line.trim().split(/\s+/).slice(1).join(' ').split(/[,\s]+/).filter(Boolean));
 const exact=entries.filter(a=>a===peer+'/32').length===1;
 const overlap=entries.some(c=>{
  const [ip,bits]=c.split('/');if(isIP(ip)!==4)return false;
  const n=Number(bits);if(!Number.isInteger(n)||n<0||n>32)return true;
  const num=s=>s.split('.').reduce((v,x)=>(v*256+Number(x))>>>0,0);
  const mask=n===0?0:(0xffffffff<<(32-n))>>>0;
  return (num(ip)&mask)===(num(peer)&mask)&&c!==peer+'/32';
 });
 return {wireguardInterface:!!ok,peerExact:exact&&!overlap};
}
function command(bin,args){try{return execFileSync(bin,args,{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:10000,maxBuffer:1024*1024});}catch{return null;}}
function protectedFile(path){try{const s=lstatSync(path);return s.isFile()&&s.uid===0&&(s.mode&0o077)===0;}catch{return false;}}
function certificate(){const dir='/etc/letsencrypt/live/'+hostname;
 const cert=dir+'/fullchain.pem',key=dir+'/privkey.pem';
 return command('openssl',['x509','-in',cert,'-noout','-checkhost',hostname])?.includes('does match certificate')===true
 &&command('openssl',['x509','-in',cert,'-noout','-checkend','604800'])!==null
 &&command('openssl',['pkey','-in',key,'-pubout'])!==null
 &&command('openssl',['x509','-in',cert,'-pubkey','-noout'])===command('openssl',['pkey','-in',key,'-pubout']);
}
export function preflight(args=process.argv.slice(2)){
 if(args.length!==1&&args.length!==4||!['--inventory','--check'].includes(args[0])||args[0]==='--inventory'&&args.length!==1||args[0]==='--check'&&args.length!==4)throw Error('USAGE_INVENTORY_OR_CHECK_INTERFACE_ADDRESS_PEER');
 const node=Number(process.versions.node.split('.')[0])>=22;
 const listenersRaw=command('ss',['-H','-ltn']);
 const listeners=listenersRaw===null?null:listenerSummary(listenersRaw);
 const linksRaw=command('ip',['-j','-d','link','show']);
 const links=linksRaw===null?[]:JSON.parse(linksRaw);
 const result={mode:args[0],root:process.getuid?.()===0,node22:node,nginxConfigValid:command('nginx',['-t'])!==null,wireguardInterfaces:links.filter(l=>l.linkinfo?.info_kind==='wireguard').map(l=>({name:l.ifname,up:l.flags?.includes('UP')===true})),listeners,certificateHostExpiryAndKeyMatch:certificate(),stageUserPresent:command('id',['-u','sportbuddy-stage'])!==null,privateEnvironmentPresent:protectedFile('/etc/sportbuddy78/device-stage.env'),privateProxyIncludePresent:protectedFile('/etc/sportbuddy78/device-proxy-key.conf'),deploymentAuthorized:false};
 if(args[0]==='--check'){
  const selection=vpnSelection({iface:args[1],address:args[2],peer:args[3]});
  const addr=command('ip',['-j','address','show','dev',selection.iface]),allowed=command('wg',['show',selection.iface,'allowed-ips']);
  result.vpn=addr===null||allowed===null?{wireguardInterface:false,peerExact:false}:verifyWireguard({links,addresses:JSON.parse(addr),allowed},selection);
  result.localPrerequisites=!!(result.root&&node&&result.nginxConfigValid&&result.stageUserPresent&&result.certificateHostExpiryAndKeyMatch&&result.privateEnvironmentPresent&&result.privateProxyIncludePresent&&result.vpn.wireguardInterface&&result.vpn.peerExact&&listeners?.[3011]==='loopback'&&[3012,3013,3014].every(p=>listeners?.[p]!=='unsafe')&&listeners?.[3015]==='absent');
 }
 return result;
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(import.meta.filename)){try{const r=preflight();console.log(JSON.stringify(r,null,2));if(r.mode==='--check'&&!r.localPrerequisites)process.exitCode=2;}catch{console.error('DEVICE_PREFLIGHT_FAILED');process.exitCode=1;}}
