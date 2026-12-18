import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createPrivateKey,sign,X509Certificate} from 'node:crypto';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createTrainingAttestationVerifier,trainingAttestationPayload,parseTrainingAttestation} from '../server/russian-training-attestation.js';
const input={trainingId:'tr_demo',challenge:'ab'.repeat(32),lat:59.9386,lng:30.3141,locationEvidence:{source:'android_native',mocked:false,accuracyMeters:12,ageMs:200}};
const policy={packageName:'ru.sportbuddy.mobile.migrationtest',signerSha256:'c7'.repeat(32),minVersion:5};
const hash=b=>createHash('sha256').update(b).digest();
function tlv(tag,data){const b=Buffer.from(data),n=b.length,len=n<128?[n]:n<256?[129,n]:[130,n>>8,n&255];return Buffer.concat([Buffer.from(Array.isArray(tag)?tag:[tag]),Buffer.from(len),b]);}
const seq=(...x)=>tlv(48,Buffer.concat(x)),set=(...x)=>tlv(49,Buffer.concat(x)),int=n=>tlv(2,[n]),en=n=>tlv(10,[n]),oct=x=>tlv(4,Buffer.from(x));
const ex=(tag,val)=>tlv(tag<31?160+tag:[191,128+(tag>>7),tag&127],val);
function description({challengeHash=hash(trainingAttestationPayload(input)),level=1,boot=0,locked=true,signer=policy.signerSha256,packageName=policy.packageName,version=5}={}){
 const app=oct(seq(set(seq(oct(packageName),int(version))),set(oct(Buffer.from(signer,'hex')))));
 return seq(int(4),en(level),int(4),en(level),oct(challengeHash),oct([]),
  seq(ex(709,app)),
  seq(tlv(161,set(int(2))),tlv(162,int(3)),tlv(165,set(int(4))),tlv(170,int(1)),ex(702,int(0)),ex(704,seq(oct([1]),tlv(1,[locked?255:0]),en(boot),oct([2])))));
}
test('canonical wire format matches the Android fixture and covers every check-in value',()=>{
 const h=hash(trainingAttestationPayload(input)).toString('hex');
 assert.equal(h,'23cee964a8c0b17cbbece9d911991862799d3d1583cd4088d384967f072e0faf');
 for(const modified of [{...input,lat:59.9387},{...input,lng:30.3142},{...input,trainingId:'tr_other'},{...input,challenge:'ac'.repeat(32)},{...input,locationEvidence:{...input.locationEvidence,mocked:true}},{...input,locationEvidence:{...input.locationEvidence,ageMs:201}}])assert.notEqual(hash(trainingAttestationPayload(modified)).toString('hex'),h);
 assert.deepEqual(trainingAttestationPayload({...input,lat:-0}),trainingAttestationPayload({...input,lat:0}));
});
test('synthetic PKIX attestation: valid chain and signature, no trust in attacker-controlled claim',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sb78-attest-fixture-'));try{
  const path=n=>join(dir,n),openssl=(...args)=>execFileSync('/usr/bin/openssl',args,{cwd:dir,stdio:'ignore',timeout:5000});
  openssl('req','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1','-nodes','-keyout','root.key','-out','root.pem','-days','1','-subj','/CN=SB78 Synthetic Test Root','-addext','basicConstraints=critical,CA:TRUE','-addext','keyUsage=critical,keyCertSign,cRLSign','-addext','subjectKeyIdentifier=hash');
  openssl('req','-new','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1','-nodes','-keyout','leaf.key','-out','leaf.csr','-subj','/CN=SB78 Synthetic Attestation');
  const root=await readFile(path('root.pem'),'utf8'),key=createPrivateKey(await readFile(path('leaf.key')));
  await writeFile(path('roots.json'),JSON.stringify([root]));
  const status=(entries={},fetchedAt=new Date().toISOString())=>writeFile(path('status.json'),JSON.stringify({entries,fetchedAt}));
  await status();
  const verify=createTrainingAttestationVerifier({...policy,rootsPath:path('roots.json'),statusPath:path('status.json')});
  let serial=0;
  async function proof(options={}){
   const ext=description(options).toString('hex').match(/../g).join(':');
   await writeFile(path('leaf.ext'),'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\nsubjectKeyIdentifier=hash\nauthorityKeyIdentifier=keyid,issuer\n1.3.6.1.4.1.11129.2.1.17=DER:'+ext+'\n');
   openssl('x509','-req','-in','leaf.csr','-CA','root.pem','-CAkey','root.key','-set_serial',String(++serial),'-out','leaf.pem','-days','1','-sha256','-extfile','leaf.ext');
   const leaf=new X509Certificate(await readFile(path('leaf.pem')));
   return {version:1,chain:[leaf.raw.toString('base64'),new X509Certificate(root).raw.toString('base64')],signature:sign('sha256',trainingAttestationPayload(input),key).toString('base64')};
  }
  const valid=await proof();assert.equal(await verify({...input,attestation:valid}),true);
  const deny=x=>assert.rejects(verify(x),{code:'TRAINING_ATTESTATION_INVALID'});
  await deny({...input,lat:input.lat+0.001,attestation:valid});
  await deny({...input,challenge:'aa'.repeat(32),attestation:valid});
  await deny({...input,attestation:{...valid,signature:Buffer.alloc(64).toString('base64')}});
  for(const options of [{level:0},{boot:2},{locked:false},{packageName:'ru.fake'},{signer:'d1'.repeat(32)},{version:4},{challengeHash:Buffer.alloc(32)}])await deny({...input,attestation:await proof(options)});
  await status({'1':{status:'REVOKED'}});await deny({...input,attestation:valid});
  await status({},new Date(Date.now()-86400001).toISOString());await assert.rejects(verify({...input,attestation:valid}),{code:'TRAINING_ATTESTATION_UNAVAILABLE'});
  await status();await writeFile(path('roots.json'),JSON.stringify([new X509Certificate(Buffer.from(valid.chain[0],'base64')).toString()]));
  await deny({...input,attestation:valid});
  assert.throws(()=>parseTrainingAttestation({...valid,chain:['A'.repeat(8000),'A'.repeat(8000)]}));
 }finally{await rm(dir,{recursive:true,force:true});}
});
