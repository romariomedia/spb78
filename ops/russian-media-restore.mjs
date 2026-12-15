#!/usr/bin/env node
import {constants} from 'node:fs';
import {open,lstat,mkdtemp,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {createRussianStorageClient} from '../server/russian-media.js';
import {inspectRussianMediaArchive,restoreVerifiedMedia} from '../server/russian-media-restore.js';
process.umask(0o077);
const [mode,path,...rest]=process.argv.slice(2);
if(rest.length||!['--verify','--apply'].includes(mode)||!path?.startsWith('/')||process.getuid()!==0)throw Error('MEDIA_RESTORE_ARGUMENT_INVALID');
const apply=mode==='--apply',env=process.env;
if(apply&&(env.SB_RUSSIAN_MEDIA_RESTORE_ENABLED!=='yes'||env.SB_BACKUP_WRITES_PAUSED!=='yes'||env.SB_RESTORE_ISOLATED_TARGET_CONFIRMED!=='yes'||env.SB_RESTORE_ENCRYPTED_STAGING_CONFIRMED!=='yes'||!/^sb78-restore-[a-z0-9-]{4,45}$/.test(env.SB_RUSSIAN_PRIVATE_MEDIA_BUCKET??'')))throw Error('MEDIA_RESTORE_ISOLATION_REQUIRED');
let file,keyFile,key,pool,dir;
try{
 if(!env.SB_BACKUP_KEY_FILE?.startsWith('/'))throw Error('MEDIA_RESTORE_KEY_REQUIRED');
 keyFile=await open(env.SB_BACKUP_KEY_FILE,constants.O_RDONLY|constants.O_NOFOLLOW);
 const info=await keyFile.stat();
 if(!info.isFile()||info.uid!==0||(info.mode&0o077)!==0||info.size!==32)throw Error('MEDIA_RESTORE_KEY_INVALID');
 key=await keyFile.readFile();
 file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);const a=await file.stat();
 if(!a.isFile()||a.uid!==0||(a.mode&0o077)!==0)throw Error('MEDIA_RESTORE_ARCHIVE_PERMISSIONS');
 const archive={key,size:a.size,readAt:async(pos,len)=>{const b=Buffer.alloc(len);let offset=0;while(offset<len){const {bytesRead}=await file.read(b,offset,len-offset,pos+offset);if(!bytesRead)break;offset+=bytesRead;}return b.subarray(0,offset);}};
 if(!apply){const {count,bytes}=await inspectRussianMediaArchive(archive);console.log(JSON.stringify({verified:true,objects:count,bytes}));}
 else{
  // Verify authentication before writing even to the temporary staging directory.
  await inspectRussianMediaArchive(archive);
  const base=env.SB_RESTORE_ENCRYPTED_STAGING_DIR;
  if(!base?.startsWith('/'))throw Error('MEDIA_RESTORE_STAGING_REQUIRED');
  const root=await lstat(base);if(!root.isDirectory()||root.uid!==0||(root.mode&0o777)!==0o700)throw Error('MEDIA_RESTORE_STAGING_PERMISSIONS');
  dir=await mkdtemp(join(base,'sb78-restore-'));
  const stage={put:(id,b)=>writeFile(join(dir,id),b,{flag:'wx',mode:0o600}),get:id=>readFile(join(dir,id)),entries:()=>readdir(dir)};
  pool=createRussianPostgresPool();
  const storage=createRussianStorageClient();
  console.log(JSON.stringify(await restoreVerifiedMedia({archive,pool,storage,stage})));
 }
}catch{console.error('MEDIA_RESTORE_FAILED');process.exitCode=1;}
finally{if(dir)await rm(dir,{recursive:true,force:true});if(pool)await pool.end();if(file)await file.close();if(keyFile)await keyFile.close();if(key)key.fill(0);}
