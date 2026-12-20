import {readdir,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve(import.meta.dirname,'..');
const read=p=>readFile(resolve(root,p),'utf8');
export function verifyMigrationInventory(files,workflow){
 const expected=files.filter(f=>/^\d{3}_[a-z0-9_]+\.sql$/.test(f)).sort();
 if(!expected.length||expected.some((f,i)=>Number(f.slice(0,3))!==i+1))throw Error('MIGRATION_NUMBER_GAP_OR_DUPLICATE');
 const applied=[...workflow.matchAll(/< database\/postgres\/(\d{3}_[a-z0-9_]+\.sql)\b/g)].map(m=>m[1]);
 if(JSON.stringify(expected)!==JSON.stringify(applied))throw Error('CI_MIGRATION_ORDER_MISMATCH');
 return expected;
}
export async function inventory(){
 const files=await readdir(resolve(root,'database/postgres'));
 const migrations=verifyMigrationInventory(files,await read('.github/workflows/russian-data-platform.yml'));
 const entries=[];for(const name of migrations){const body=await read('database/postgres/'+name);entries.push({name,sha256:createHash('sha256').update(body).digest('hex')});}
 const capacitor=await read('capacitor.config.ts'),apk=await read('.github/workflows/rustore-apk.yml'),stage=await read('vite.russian-stage.config.ts');
 // Evidence of the currently distinct build paths, NOT a certification of a
 // migrated APK. Intentional migration must update the inventory explicitly.
 const migratedAndroid=capacitor.includes("migrated?'dist-migrated-production'")&&apk.includes('npm run build:migrated')&&apk.includes('assembleMigratedProduction')&&apk.includes('bash ops/check-public-apk.sh')&&apk.includes("SB78_MIGRATED_PRODUCTION: 'yes'");
 const isolatedStage=/dist-russian-stage/.test(stage)&&/sb78-stage-isolation/.test(stage);
 if(!migratedAndroid||!isolatedStage)throw Error('BUILD_BOUNDARY_CHANGED_REVIEW_REQUIRED');
 return {migrationCount:entries.length,latest:entries.at(-1).name,migrations:entries,android:{existingBuild:'migratedProduction',migratedApkVerified:false,cleartextEnabled:!capacitor.includes('cleartext: !migrationTest&&!migrated'),mixedContentEnabled:!capacitor.includes('allowMixedContent: !migrationTest&&!migrated'),offlineTestVariantPrepared:true},stage:{isolatedBuild:true,liveDeviceVerified:false},releaseReady:false,limits:['Static inventory only; no VPS access, deployed revision or actual device verification.','Do not replay historical migrations on a populated database.','No credentials or real user records read.']};
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(import.meta.filename))console.log(JSON.stringify(await inventory()));
