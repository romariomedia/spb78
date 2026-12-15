import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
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
if(problems.length){console.error(problems.join('\n'));process.exitCode=1;}
else console.log('Visual asset gate: '+seen.size+' original files verified in source and isolated build. This is not a screenshot parity check.');
