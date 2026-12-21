import test from 'node:test';
import assert from 'node:assert/strict';
import {validateRole} from '../ops/russian-public-runtime.mjs';
import {apiSettings} from '../server/russian-public-services.js';
test('public gateway rejects identical secrets, stage variables or database access',()=>{
 const env={SB_PUBLIC_ROLE:'gateway',SB_PUBLIC_API_KEY:'a'.repeat(64),SB_PUBLIC_INGRESS_KEY:'b'.repeat(64)};
 validateRole('gateway',env);
 for(const extra of [{SB_STAGE_OPERATOR_KEY:'x'},{SB_POSTGRES_URL:'x'},{SB_PUBLIC_INGRESS_KEY:env.SB_PUBLIC_API_KEY}])assert.throws(()=>validateRole('gateway',{...env,...extra}));
});
test('public API configuration excludes operator and checkout settings',()=>{
 const env={SB_PUBLIC_ROLE:'api',SB_PUBLIC_API_KEY:'a'.repeat(64),SB_RUSSIAN_TRAINING_APP_ATTESTATION:'required'};
 validateRole('api',env);
 for(const field of ['SB_STAGE_ALLOWED_EMAIL','SB_PUBLIC_INGRESS_KEY','SB_RUSSIAN_PAYMENT_TEST_STAGE_ENABLED','SB_YOOKASSA_TEST_SECRET']){
  const mixed={...env,[field]:'x'};
  assert.throws(()=>validateRole('api',mixed));
  assert.equal(apiSettings(mixed)[field],undefined);
 }
});
