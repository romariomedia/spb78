import test from 'node:test';
import assert from 'node:assert/strict';
import {parseEmailConfirmation,scramVerifier} from '../ops/russian-stage-vps-smoke.mjs';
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
