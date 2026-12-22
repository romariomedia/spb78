import {materializeCityArtwork,materializeRecoveryArtwork} from './materialize-city-artwork.mjs';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
await materializeCityArtwork(root);await materializeRecoveryArtwork(root);
const baseline=JSON.parse(await readFile(resolve(root,'docs/migration/elite-asset-baseline.json'),'utf8'));
if(baseline.version!==1||baseline.referenceStatus!=='repository_reference_not_verified_live'||!Array.isArray(baseline.assets)||!baseline.assets.length)throw Error('Invalid visual baseline');
const seen=new Set(),problems=[];
function hash(bytes){return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');}
for(const a of baseline.assets){
 if(!/^public\/(elite|fonts)\/[a-zA-Z0-9._-]+$/.test(a.path)||!/^[a-f0-9]{40}$/.test(a.gitBlob)||seen.has(a.path))throw Error('Invalid baseline asset');
 seen.add(a.path);
 for(const target of [a.path,'dist-russian-stage/'+a.path.slice('public/'.length)]){
  try{const bytes=await readFile(resolve(root,target));if(hash(bytes)!==a.gitBlob)problems.push(target+': changed bytes');}
  catch{problems.push(target+': missing or unreadable');}
 }
}
// The curated city catalogue uses reviewed bundled illustrations rather than remote
// photos. Verify the complete reviewed set before shipping a device test APK.
const collection=JSON.parse(await readFile(resolve(root,'data/sb78-curated-city-2026-12.json'),'utf8'));
const records=[...collection.venues,...collection.directory];
if(records.length!==7)throw Error('Unexpected starter collection size');
const covers=new Set(records.flatMap(e=>e.card.photos??[e.card.photo]));
if(covers.size!==6||[...covers].some(p=>!/^\/(venues|leisure)\/editorial-[a-z0-9-]+\.webp$/.test(p)))throw Error('Unexpected reviewed catalogue covers');
for(const cover of covers){
 const source='public'+cover,built='dist-russian-stage'+cover;
 try{
  const original=await readFile(resolve(root,source)),copy=await readFile(resolve(root,built));
  if(original.length<12||original.length>200000||original.toString('ascii',0,4)!=='RIFF'||original.toString('ascii',8,12)!=='WEBP'||!original.equals(copy))problems.push(cover+': invalid or mismatched reviewed image');
 }catch{problems.push(cover+': missing or unreadable reviewed image');}
}
const leisure=JSON.parse(await readFile(resolve(root,'data/sb78-curated-leisure-2026-12-22.json'),'utf8'));
const creditRows=Object.values(JSON.parse(await readFile(resolve(root,'shared/city-artwork-credits.json'),'utf8')));
const licensed=new Set(creditRows.map(c=>c.path));
if(licensed.size!==creditRows.length||creditRows.some(c=>!c.author||!c.license||!c.licenseUrl.startsWith('https://creativecommons.org/')||!c.source.startsWith('https://commons.wikimedia.org/wiki/File:')))throw Error('Invalid photo credits');
for(const e of leisure.directory){
 if(e.card.photos.length<2||e.card.photos.some(p=>!licensed.has(p)))throw Error('Unverified gallery '+e.card.id);
}
for(const file of licensed){
 if(!/^\/(elite\/cities|leisure\/verified)\/[a-z0-9-]+\.webp$/.test(file))throw Error('Invalid licensed asset path');
 try{const a=await readFile(resolve(root,'public'+file)),b=await readFile(resolve(root,'dist-russian-stage'+file));
 if(a.length<12||a.length>200000||a.toString('ascii',0,4)!=='RIFF'||a.toString('ascii',8,12)!=='WEBP'||!a.equals(b))problems.push(file+': invalid or mismatched licensed asset');
 }catch{problems.push(file+': missing or unreadable licensed asset');}
}
const recoveryPhotos=Object.values(JSON.parse(await readFile(resolve(root,'shared/recovery-artwork-credits.json'),'utf8')));
const recoveryData=JSON.parse(await readFile(resolve(root,'data/sb78-curated-recovery-2026-12-22.json'),'utf8'));
const recoveryPaths=new Set(recoveryPhotos.map(c=>c.path));
if(recoveryPaths.size!==15||recoveryPhotos.some(c=>!c.author||!c.license||!c.source||!c.licenseUrl))throw Error('Invalid recovery credits');
for(const e of recoveryData.places){if(!e.card.research||!e.card.photoNote||!e.card.media.length||e.card.media.some(m=>!recoveryPaths.has(m.url)))throw Error('Unreviewed recovery card '+e.id);}
for(const c of recoveryPhotos){
 const a=await readFile(resolve(root,'public'+c.path)),b=await readFile(resolve(root,'dist-russian-stage'+c.path));
 if(a.length<12||a.length>200000||!a.equals(b))problems.push(c.path+': recovery visual mismatch');
}
if(problems.length){console.error(problems.join('\n'));process.exitCode=1;}
else console.log('Visual asset gate: '+seen.size+' original files and '+covers.size+' reviewed catalogue illustrations verified in source and isolated build. This is not a screenshot parity check.');
