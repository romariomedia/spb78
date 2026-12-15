import {constants} from 'node:fs';
import {lstat,mkdir,chmod,open,rename,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
const DIR='/var/lib/sportbuddy78-backup-status';
export const BACKUP_TYPES=Object.freeze(['database','media']);
const kindOk=k=>BACKUP_TYPES.includes(k);
const bytesOk=n=>Number.isSafeInteger(n)&&n>0;
async function safeDirectory(dir,owner){const s=await lstat(dir);if(!s.isDirectory()||s.uid!==owner||(s.mode&0o022)!==0)throw Error('BACKUP_STATUS_UNSAFE');}
export function parseBackupReceipt(raw,kind,now=Date.now()){
 if(!kindOk(kind)||typeof raw!=='string'||raw.length>512)throw Error('BACKUP_STATUS_INVALID');
 const r=JSON.parse(raw);
 if(!r||Object.keys(r).length!==3||r.kind!==kind||!bytesOk(r.bytes)||typeof r.completedAt!=='string')throw Error('BACKUP_STATUS_INVALID');
 const at=Date.parse(r.completedAt);if(!Number.isFinite(at)||at<0||at>now+60000||new Date(at).toISOString()!==r.completedAt)throw Error('BACKUP_STATUS_INVALID');
 return {kind,completedAt:r.completedAt,bytes:r.bytes};
}
// Only sanitized aggregate metadata; never open a backup or expose its path.
export async function readBackupReceipt(kind,{dir=DIR,owner=0,now=Date.now()}={}){
 if(!kindOk(kind))throw Error('BACKUP_STATUS_INVALID');
 let f;try{
  await safeDirectory(dir,owner);
  f=await open(join(dir,kind+'.json'),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  const s=await f.stat();if(!s.isFile()||s.uid!==owner||(s.mode&0o022)!==0||s.size<2||s.size>512)throw Error('BACKUP_STATUS_UNSAFE');
  const buf=Buffer.alloc(513),{bytesRead}=await f.read(buf,0,513,0);
  return parseBackupReceipt(buf.subarray(0,bytesRead).toString('utf8'),kind,now);
 }catch{return null;}finally{await f?.close().catch(()=>{});}
}
export async function recordBackupSuccess(kind,bytes,{dir=DIR,owner=0,now=Date.now()}={}){
 if(!kindOk(kind)||!bytesOk(bytes)||typeof process.getuid!=='function'||process.getuid()!==owner)throw Error('BACKUP_STATUS_INVALID');
 const completedAt=new Date(now).toISOString();
 let created=false;try{await mkdir(dir,{mode:0o755});created=true;}catch(e){if(e.code!=='EEXIST')throw e;}
 await safeDirectory(dir,owner);
 // The backup entrypoints deliberately run with umask 077; the sanitized
 // receipt directory alone needs explicit read/traverse permission.
 if(created)await chmod(dir,0o755);
 const temp=join(dir,'.receipt-'+randomUUID());let f;
 try{
  f=await open(temp,'wx',0o644);await f.chmod(0o644);await f.writeFile(JSON.stringify({kind,completedAt,bytes}));await f.sync();await f.close();f=null;
  await rename(temp,join(dir,kind+'.json'));
 }finally{await f?.close().catch(()=>{});await unlink(temp).catch(()=>{});}
}
