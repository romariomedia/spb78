import {createHash,X509Certificate,verify as verifySignature} from 'node:crypto';
import {readFile,mkdtemp,writeFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile);
const OID='2b06010401d679020111',PROVISIONING='2b06010401d67902011e';
const hex64=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const deny=()=>Object.assign(Error('TRAINING_ATTESTATION_INVALID'),{code:'TRAINING_ATTESTATION_INVALID',status:409});
const unavailable=()=>Object.assign(Error('TRAINING_ATTESTATION_UNAVAILABLE'),{code:'TRAINING_ATTESTATION_UNAVAILABLE',status:503});
const insist=v=>{if(!v)throw deny();};
// Limited strict DER reader: only definite lengths, bounded input, no recursion
// through untrusted arbitrary structures. OpenSSL validates the actual PKIX path.
function der(b,offset=0){
 let i=offset;insist(i<b.length);const first=b[i++],cls=first>>6,constructed=!!(first&32);
 let tag=first&31;if(tag===31){tag=0;let count=0,x;do{insist(i<b.length&&++count<=3);x=b[i++];insist(count!==1||x!==128);tag=tag*128+(x&127);}while(x&128);insist(tag>=31);}
 insist(i<b.length);let size=b[i++];if(size&128){const n=size&127;insist(n>=1&&n<=3&&i+n<=b.length&&b[i]!==0);size=0;for(let j=0;j<n;j++)size=size*256+b[i++];insist(size>=128);}
 insist(i+size<=b.length);return {cls,constructed,tag,value:b.subarray(i,i+size),end:i+size};
}
function nodes(b){const out=[];for(let i=0;i<b.length;){insist(out.length<128);const x=der(b,i);out.push(x);i=x.end;}return out;}
function exact(b){const x=der(b);insist(x.end===b.length);return x;}
function typed(x,tag,constructed=false,cls=0){insist(x&&x.cls===cls&&x.tag===tag&&x.constructed===constructed);return x.value;}
const seq=x=>nodes(typed(x,16,true)),set=x=>nodes(typed(x,17,true)),oct=x=>typed(x,4);
function integer(x,tag=2){const b=typed(x,tag);insist(b.length>=1&&b.length<=7&&!(b[0]&128)&&!(b.length>1&&b[0]===0&&!(b[1]&128)));let n=0;for(const v of b)n=n*256+v;insist(Number.isSafeInteger(n));return n;}
function explicit(x){insist(x&&x.cls===2&&x.constructed);return exact(x.value);}
function tags(x){const m=new Map();for(const t of seq(x)){insist(t.cls===2&&t.constructed&&!m.has(t.tag));m.set(t.tag,explicit(t));}return m;}
function extensions(raw){
 const cert=seq(exact(raw));insist(cert.length===3);
 const body=seq(cert[0]),ext=body.filter(x=>x.cls===2&&x.tag===3);insist(ext.length<=1);
 const result=new Map();if(!ext.length)return result;
 for(const x of seq(explicit(ext[0]))){const f=seq(x);insist(f.length===2||f.length===3);const oid=typed(f[0],6).toString('hex');insist(!result.has(oid));if(f.length===3)typed(f[1],1);result.set(oid,oct(f.at(-1)));}
 return result;
}
// Fixed endian format matches TrainingAttestationPayload.java. All fields are
// covered by the certificate challenge AND possession signature. Normalize -0
// because JSON serialization loses its sign.
export function trainingAttestationPayload({trainingId,challenge,lat,lng,locationEvidence}){
 insist(typeof trainingId==='string'&&/^[a-zA-Z0-9_-]{1,180}$/.test(trainingId)&&hex64(challenge));
 const e=locationEvidence;insist(e?.source==='android_native'&&typeof e.mocked==='boolean'&&Number.isFinite(lat)&&Math.abs(lat)<=90&&Number.isFinite(lng)&&Math.abs(lng)<=180&&Number.isFinite(e.accuracyMeters)&&e.accuracyMeters>=0.01&&e.accuracyMeters<=100&&Number.isSafeInteger(e.ageMs)&&e.ageMs>=0&&e.ageMs<=10000);
 const id=Buffer.from(trainingId,'ascii'),buf=Buffer.alloc(2+id.length+33);
 buf.writeUInt16BE(id.length);id.copy(buf,2);let i=2+id.length;
 for(const n of [lat,lng,e.accuracyMeters]){buf.writeDoubleBE(n===0?0:n,i);i+=8;}
 buf.writeBigUInt64BE(BigInt(e.ageMs),i);buf[i+8]=e.mocked?1:0;
 return Buffer.concat([Buffer.from('SB78-CHECKIN-ATTEST-V1\0','ascii'),Buffer.from(challenge,'hex'),buf]);
}
function keyDescription(raw,challengeHash,policy){
 const d=seq(exact(raw));insist(d.length===8);
 integer(d[0]);integer(d[2]);insist([1,2].includes(integer(d[1],10))&&[1,2].includes(integer(d[3],10)));
 insist(oct(d[4]).equals(challengeHash)&&oct(d[5]).length===0);
 const sw=tags(d[6]),hw=tags(d[7]);for(const k of sw.keys())insist(!hw.has(k));
 // Require generated, secure-hardware signing key, P-256, SHA-256, verified locked boot.
 insist(integer(hw.get(2))===3&&integer(hw.get(10))===1&&integer(hw.get(702))===0);
 insist(set(hw.get(1)).map(x=>integer(x)).join(',')==='2'&&set(hw.get(5)).map(x=>integer(x)).join(',')==='4');
 const boot=seq(hw.get(704));insist(boot.length===3||boot.length===4);insist(oct(boot[0]).length>0&&typed(boot[1],1).equals(Buffer.from([255]))&&integer(boot[2],10)===0);
 if(boot.length===4)insist(oct(boot[3]).length>0);
 for(const k of [...sw.keys(),...hw.keys()])insist(![710,711,712,713,714,715,716,717,720,723].includes(k));
 const app=seq(exact(oct(sw.get(709)??hw.get(709))));insist(app.length===2);
 const packages=set(app[0]),signers=set(app[1]);insist(packages.length===1&&signers.length===1);
 const p=seq(packages[0]);insist(p.length===2&&oct(p[0]).equals(Buffer.from(policy.packageName,'ascii'))&&integer(p[1])>=policy.minVersion);
 insist(oct(signers[0]).equals(Buffer.from(policy.signerSha256,'hex')));
}
function base64(v,max){insist(typeof v==='string'&&v.length>=4&&v.length<=max&&/^[A-Za-z0-9+/]+={0,2}$/.test(v));const b=Buffer.from(v,'base64');insist(b.toString('base64')===v);return b;}
export function parseTrainingAttestation(v){
 insist(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')==='chain,signature,version'&&v.version===1&&Array.isArray(v.chain)&&v.chain.length>=2&&v.chain.length<=6);
 const chain=v.chain.map(x=>base64(x,8000));insist(v.chain.reduce((n,x)=>n+x.length,0)<=12000);
 const signature=base64(v.signature,128);return {chain,signature};
}
const serial=x=>x.serialNumber.replace(/^0+/,'').toLowerCase()||'0';
async function boundedJson(path,max){const info=await stat(path);if(!info.isFile()||info.size>max)throw unavailable();const contents=await readFile(path,'utf8');if(Buffer.byteLength(contents)>max)throw unavailable();return JSON.parse(contents);}
// Configuration is exclusively operator-provided. Never trust a client root,
// status snapshot, package, signing fingerprint or application version.
export function createTrainingAttestationVerifier({rootsPath,statusPath,packageName,signerSha256,minVersion,now=Date.now}){
 if(typeof rootsPath!=='string'||!rootsPath||typeof statusPath!=='string'||!statusPath||!['ru.sportbuddy.mobile','ru.sportbuddy.mobile.migrationtest'].includes(packageName)||!hex64(signerSha256)||!Number.isSafeInteger(minVersion)||minVersion<1)throw Error('TRAINING_ATTESTATION_CONFIG_INVALID');
 let active=0;
 return async function verify(input){
  if(active>=2)throw unavailable();active++;
  let temp;
  try{
   const proof=parseTrainingAttestation(input.attestation),payload=trainingAttestationPayload(input);
   let roots,status,revoked;
   try{
    const rootJson=await boundedJson(rootsPath,256*1024);if(!Array.isArray(rootJson)||rootJson.length<1||rootJson.length>16)throw unavailable();
    roots=rootJson.map(x=>new X509Certificate(x));
    status=await boundedJson(statusPath,8*1024*1024);
    const age=now()-Date.parse(status.fetchedAt);if(!Number.isFinite(age)||age<0||age>86400000||!status.entries||typeof status.entries!=='object'||Array.isArray(status.entries))throw unavailable();
    const keys=Object.keys(status.entries);if(keys.some(x=>!/^[a-fA-F0-9]{1,128}$/.test(x)||!status.entries[x]||typeof status.entries[x]!=='object'))throw unavailable();
    revoked=new Set(keys.map(x=>x.replace(/^0+/,'').toLowerCase()||'0'));
   }catch{throw unavailable();}
   const certs=proof.chain.map(x=>new X509Certificate(x));
   insist(new Set(certs.map(x=>x.fingerprint256)).size===certs.length);
   for(let i=0;i<certs.length-1;i++)insist(certs[i].checkIssued(certs[i+1])&&certs[i].verify(certs[i+1].publicKey)&&certs[i+1].ca);
   const last=certs.at(-1),anchors=roots.filter(x=>x.raw.equals(last.raw)||(last.checkIssued(x)&&last.verify(x.publicKey)));
   insist(anchors.length===1&&anchors[0].ca);const anchor=anchors[0];
   const complete=anchor.raw.equals(last.raw)?certs:[...certs,anchor];
   for(const c of complete){const t=now();insist(Date.parse(c.validFrom)<=t&&Date.parse(c.validTo)>=t&&!revoked.has(serial(c)));}
   // Conservative pilot: accept only the standard leaf attestation, and reject
   // any extension above it (an attacker-controlled appended leaf is not trusted).
   const exts=complete.map(c=>extensions(c.raw));insist(exts[0].has(OID)&&exts.slice(1).every(e=>!e.has(OID)));
   insist(exts.every((e,i)=>!e.has(PROVISIONING)||i===1));
   const pk=certs[0].publicKey;insist(!certs[0].ca&&pk.asymmetricKeyType==='ec'&&pk.asymmetricKeyDetails?.namedCurve==='prime256v1');
   keyDescription(exts[0].get(OID),createHash('sha256').update(payload).digest(),{packageName,signerSha256,minVersion});
   insist(verifySignature('sha256',payload,pk,proof.signature));
   // Standard path validator, exact operator anchor, no default system CAs,
   // no network retrieval or shell; bounded execution, files removed immediately.
   temp=await mkdtemp(join(tmpdir(),'sb78-attest-'));
   const pem=(name,c)=>writeFile(join(temp,name),c,{mode:0o600});
   await Promise.all([pem('root.pem',anchor.toString()),pem('leaf.pem',certs[0].toString()),pem('inter.pem',complete.slice(1,-1).map(c=>c.toString()).join('\n'))]);
   const args=['verify','-no-CAfile','-no-CApath','-no-CAstore','-trusted',join(temp,'root.pem'),'-purpose','any','-x509_strict','-auth_level','2','-attime',String(Math.floor(now()/1000))];
   if(complete.length>2)args.push('-untrusted',join(temp,'inter.pem'));
   args.push(join(temp,'leaf.pem'));
   try{await run('/usr/bin/openssl',args,{timeout:3000,maxBuffer:16384});}catch(e){if(e.code==='ENOENT'||e.killed)throw unavailable();throw deny();}
   return true;
  }catch(e){if(e?.code==='TRAINING_ATTESTATION_UNAVAILABLE')throw e;throw deny();}
  finally{active--;if(temp)await rm(temp,{recursive:true,force:true}).catch(()=>{});}
 };
}
