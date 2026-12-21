import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {DEFAULT_ANDROID_PACKAGE_NAME as app,inspectApkFile,assertTrustedApkSigning,sha256File} from '../server/apk-inspection.js';

const run=promisify(execFile);
const cert='1b1da30e9fd7a535e7c685e24e9e0f4ba0ec6d8caf7b7183aedf934e23e6cdf5';
function version(value){
 if(!['number','string'].includes(typeof value)||!/^[1-9][0-9]{0,9}$/.test(String(value))||Number(value)>2100000000)throw Error('INVALID_VERSION_CODE');
 return Number(value);
}
export function checkVersions(previous,next){
 const from=version(previous),to=version(next);
 if(to<=from)throw Error('UPDATE_VERSION_NOT_HIGHER');
 return {from,to};
}
export function installedBase(output){
 const lines=output.trim().split(/\r?\n/);
 if(lines.length!==1||!/^package:\/data\/app\/[A-Za-z0-9_~+=.\/-]+\/base\.apk$/.test(lines[0])||lines[0].includes('..'))throw Error('REQUIRE_SINGLE_INSTALLED_BASE_APK');
 return lines[0].slice(8);
}
export async function trustedIdentity(info){
 if(info.packageName!==app)throw Error('WRONG_APPLICATION_ID');
 await assertTrustedApkSigning(info,{SB_ANDROID_SIGNING_CERT_SHA256:cert});
 return version(info.versionCode);
}
async function deviceVersion(){
 const dir=await mkdtemp(join(tmpdir(),'sb78-upgrade-'));
 try{
  const path=join(dir,'base.apk');
  const {stdout}=await run('adb',['shell','pm','path',app],{timeout:15000});
  await run('adb',['pull',installedBase(stdout),path],{timeout:90000});
  return await trustedIdentity(await inspectApkFile(path));
 }finally{await rm(dir,{recursive:true,force:true});}
}
async function main(args){
 const [mode,a,b]=args;
 if(mode==='--versions'&&args.length===3)return checkVersions(a,b);
 if(!((mode==='--device'&&args.length===2)||(['--signed','--files'].includes(mode)&&args.length===3)))throw Error('UPDATE_CHECK_USAGE');
 const candidate=resolve(mode==='--device'?a:b);
 const next=await trustedIdentity(await inspectApkFile(candidate));
 const previous=mode==='--device'?await deviceVersion():mode==='--files'?await trustedIdentity(await inspectApkFile(resolve(a))):version(a);
 return {packageName:app,...checkVersions(previous,next),candidateSha256:await sha256File(candidate),baseline:mode.slice(2),installationVerified:false};
}
if(process.argv[1]&&resolve(process.argv[1])===import.meta.filename){
 main(process.argv.slice(2)).then(result=>console.log(JSON.stringify(result))).catch(e=>{
  const code=[e.code,e.message].find(x=>typeof x==='string'&&/^[A-Z_]{3,70}$/.test(x));
  console.error(code||'APK_UPDATE_CHECK_FAILED');process.exitCode=1;
 });
}
