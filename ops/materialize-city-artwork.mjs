// Reviewed, immutable WebP assets are packed as text for reliable transfer.
// Restore original bytes locally/offline before builds and the create-only
// catalogue import. Verify every path, byte count and hash; never fetch URLs.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const project=fileURLToPath(new URL('../',import.meta.url));
async function materializePack(root,pack,count,pathPattern){
 const dir=resolve(root,'data',pack),manifest=JSON.parse(await readFile(resolve(dir,'manifest.json'),'utf8'));
 if(manifest.version!==1||!Array.isArray(manifest.parts)||!Array.isArray(manifest.files)||manifest.files.length!==count||new Set(manifest.parts).size!==manifest.parts.length)throw Error('Invalid city artwork pack');
 const expected=new Map(manifest.files.map(f=>[f.path,f]));
 if(expected.size!==manifest.files.length)throw Error('Duplicate artwork manifest paths');
 const seen=new Set(),validated=[];
 for(const part of manifest.parts){
  if(!/^part-\d\d\.json$/.test(part))throw Error('Invalid artwork pack part');
  const records=JSON.parse(await readFile(resolve(dir,part),'utf8'));
  if(!Array.isArray(records))throw Error('Invalid artwork pack records');
  for(const entry of records){
   const f=expected.get(entry.path);
   if(!f||seen.has(entry.path)||!pathPattern.test(entry.path)||f.sha256!==entry.sha256||f.bytes!==entry.bytes||!Number.isInteger(f.bytes)||f.bytes<12||f.bytes>200000||typeof entry.base64!=='string')throw Error('Invalid artwork record');
   const bytes=Buffer.from(entry.base64,'base64');
   if(bytes.length!==f.bytes||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP'||createHash('sha256').update(bytes).digest('hex')!==f.sha256)throw Error('Artwork hash or format mismatch: '+entry.path);
   seen.add(entry.path);validated.push({path:resolve(root,entry.path),bytes});
  }
 }
 if(seen.size!==expected.size)throw Error('Incomplete artwork pack');
 for(const item of validated){await mkdir(dirname(item.path),{recursive:true});const old=await readFile(item.path).catch(()=>null);if(!old?.equals(item.bytes))await writeFile(item.path,item.bytes);}
 return seen.size;
}
export const materializeCityArtwork=(root=project)=>materializePack(root,'city-artwork-pack',38,/^public\/(elite\/cities|leisure\/verified)\/[a-z0-9-]+\.webp$/);
export const materializeRecoveryArtwork=(root=project)=>materializePack(root,'recovery-artwork-pack',15,/^public\/media\/massage\/illustration\/[a-z0-9-]+\.webp$/);
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)console.log('CITY_ARTWORK_RESTORED='+await materializeCityArtwork());
