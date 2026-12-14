import test from 'node:test';
import assert from 'node:assert/strict';
import {parseEmailConfirmation,scramVerifier,stageInputFromEnv,newTestPassword,connectStagePool} from '../ops/russian-stage-vps-smoke.mjs';
import {createHash,createHmac,pbkdf2Sync} from 'node:crypto';

test('default confirmation URL is parsed locally; no request to its host is needed',()=>{
 const hash='ab'.repeat(28);
 assert.deepEqual(parseEmailConfirmation('123456'),{otp:'123456'});
 assert.deepEqual(parseEmailConfirmation(`http://127.0.0.1:8000/auth/v1/verify?token=${hash}&type=signup`),{tokenHash:hash});
 assert.deepEqual(parseEmailConfirmation(`https://example.test/confirm?token_hash=${hash}&type=email`),{tokenHash:hash});
 for(const value of [`https://example.test/confirm?token=${hash}&type=recovery`,'https://example.test/confirm','javascript:alert(1)','1234','https://example.test/confirm?token=small&type=email'])assert.throws(()=>parseEmailConfirmation(value),/STAGE_INVALID_CONFIRMATION_INPUT/);
});

test('runtime role provisioning generates a PostgreSQL-compatible SCRAM verifier and does not embed plaintext',()=>{
 const password='synthetic-test-password',salt=Buffer.from('0102030405060708090a0b0c0d0e0f10','hex');
 const verifier=scramVerifier(password,salt);
 const [scheme,iterations,values]=verifier.split('$');
 assert.equal(scheme,'SCRAM-SHA-256');assert.equal(iterations,`4096:${salt.toString('base64')}`);
 const salted=pbkdf2Sync(password,salt,4096,32,'sha256');
 const client=createHmac('sha256',salted).update('Client Key').digest();
 const stored=createHash('sha256').update(client).digest('base64');
 const server=createHmac('sha256',salted).update('Server Key').digest('base64');
 assert.equal(values,`${stored}:${server}`);assert.equal(verifier.includes(password),false);
 assert.notEqual(scramVerifier(password),scramVerifier(password));
});
test('operator can pass email and explicit confirmation before stdin prompt without exposing the email in logs',()=>{
 assert.deepEqual(stageInputFromEnv({}),{email:'',confirmed:false});
 assert.deepEqual(stageInputFromEnv({SB_STAGE_TEST_EMAIL:' Test@Example.Test ',SB_STAGE_TEST_CONFIRM:'TEST'}),{email:'test@example.test',confirmed:true});
 assert.throws(()=>stageInputFromEnv({SB_STAGE_TEST_EMAIL:'invalid'}),/STAGE_INVALID_TEST_EMAIL/);
 assert.throws(()=>stageInputFromEnv({SB_STAGE_TEST_CONFIRM:'yes'}),/STAGE_CANCELLED/);
});
test('random test password fits actual Supabase bcrypt limit and has sufficient entropy',()=>{
 const pw=newTestPassword();assert.ok(Buffer.byteLength(pw,'utf8')<=72);assert.match(pw,/^Sb78Test9-[a-f0-9]{48}$/);assert.notEqual(pw,newTestPassword());
});
test('pooler cache retries reuse the same credential and close each failed pool',async()=>{
 const env={SB_POSTGRES_URL:'fixture'},attempts=[],waits=[];let closed=0;
 const result=await connectStagePool(env,{createPool:passed=>{
  attempts.push(passed);const fail=attempts.length<3;
  return {query:async()=>{if(fail)throw Object.assign(Error('private'),{code:'28P01'});},end:async()=>{closed++;}};
 },wait:async ms=>{waits.push(ms);}});
 assert.equal(attempts.length,3);assert.ok(attempts.every(value=>value===env));assert.deepEqual(waits,[20000,40000]);assert.equal(closed,2);assert.equal(typeof result.query,'function');
});
test('pooler connection does not retry permission errors or retry indefinitely',async()=>{
 for(const [code,count] of [['42501',1],['28P01',3]]){
  let attempts=0;await assert.rejects(connectStagePool({}, {createPool:()=>{attempts++;return {query:async()=>{throw Object.assign(Error('private'),{code});},end:async()=>{}};},wait:async()=>{}}),{code});assert.equal(attempts,count);
 }
});
