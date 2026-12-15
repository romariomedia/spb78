#!/usr/bin/env node
import {open,mkdtemp,rename,rm,lstat,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {createRussianStorageClient} from '../server/russian-media.js';
import {recordBackupSuccess} from '../server/russian-backup-status.js';
import {exportRussianMedia} from '../server/russian-media-backup.js';
const args=process.argv.slice(2);
if(args.length!==1||args[0]!=='--apply'||process.env.SB_RUSSIAN_MEDIA_BACKUP_ENABLED!=='yes'||process.env.SB_BACKUP_WRITES_PAUSED!=='yes')throw Error('MEDIA_BACKUP_EXPLICIT_ENABLE_AND_WRITE_FREEZE_REQUIRED');
process.umask(0o077);
const base='/var/backups/sportbuddy78',keyPath=process.env.SB_BACKUP_KEY_FILE;
let pool,stage,output,key;
try{
 const root=await lstat(base);if(!root.isDirectory()||root.uid!==0||(root.mode&0o777)!==0o700||process.getuid()!==0)throw Error('MEDIA_BACKUP_UNSAFE_DIRECTORY');
 if(!keyPath||!keyPath.startsWith('/'))throw Error('MEDIA_BACKUP_KEY_REQUIRED');
 const k=await open(keyPath,'r');try{const info=await k.stat();if(!info.isFile()||info.uid!==0||(info.mode&0o077)!==0||info.size!==32)throw Error('MEDIA_BACKUP_KEY_INVALID');key=await k.readFile();}finally{await k.close();}
 const lock=await open(join(base,'.media-backup.lock'),'wx',0o600);
 try{
  stage=await mkdtemp(join(base,'.media-incomplete-'));
  const temp=join(stage,'media.enc');output=await open(temp,'wx',0o600);
  pool=createRussianPostgresPool();const storage=createRussianStorageClient();
  const result=await exportRussianMedia({pool,storage,key,write:async b=>{let offset=0;while(offset<b.length){const {bytesWritten}=await output.write(b,offset,b.length-offset,null);if(!bytesWritten)throw Error('MEDIA_BACKUP_WRITE_FAILED');offset+=bytesWritten;}}});
  await output.sync();await output.close();output=null;
  const target=join(base,'media-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+stage.split('-').at(-1)+'.enc');
  await rename(temp,target);const encryptedBytes=(await stat(target)).size;
  await recordBackupSuccess('media',encryptedBytes).catch(()=>console.error('BACKUP_STATUS_WRITE_FAILED'));
  console.log(JSON.stringify({...result,encryptedBytes,archive:target}));
 }finally{await lock.close();await rm(join(base,'.media-backup.lock'),{force:true});}
}catch{console.error('MEDIA_BACKUP_FAILED');process.exitCode=1;}
finally{if(output)await output.close().catch(()=>{});if(stage)await rm(stage,{recursive:true,force:true});if(pool)await pool.end();if(key)key.fill(0);}
