import {constants} from 'node:fs';
import {lstat,open,rename,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
const names=new Set(['heartbeat.json','incidents.json']);
async function check(dir,name){
 if(!names.has(name)||typeof process.getuid!=='function')throw Error('MONITOR_STATE_INVALID');
 const d=await lstat(dir);if(!d.isDirectory()||d.uid!==process.getuid()||(d.mode&0o077)!==0)throw Error('MONITOR_STATE_UNSAFE');
 return join(dir,name);
}
export async function readPrivateState(dir,name){
 const path=await check(dir,name);let f;
 try{
  f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  const s=await f.stat();if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size<2||s.size>8192)throw Error('MONITOR_STATE_UNSAFE');
  const buf=Buffer.alloc(8193),{bytesRead}=await f.read(buf,0,buf.length,0);if(bytesRead>8192)throw Error('MONITOR_STATE_INVALID');
  return JSON.parse(buf.subarray(0,bytesRead).toString('utf8'));
 }catch(e){if(e.code==='ENOENT')return null;throw e;}finally{await f?.close();}
}
export async function writePrivateState(dir,name,value){
 const path=await check(dir,name),temp=join(dir,'.state-'+randomUUID()),body=JSON.stringify(value);
 if(typeof body!=='string'||Buffer.byteLength(body)>8192)throw Error('MONITOR_STATE_INVALID');
 let f;try{f=await open(temp,'wx',0o600);await f.writeFile(body);await f.sync();await f.close();f=null;await rename(temp,path);}
 finally{await f?.close().catch(()=>{});await unlink(temp).catch(()=>{});}
}
