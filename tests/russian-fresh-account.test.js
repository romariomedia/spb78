import test from 'node:test';
import assert from 'node:assert/strict';
import {createFreshRegistrationService} from '../server/russian-fresh-account.js';
import {USER_LEGAL_VERSION} from '../shared/legal-version.js';
const secret='only-a-synthetic-registration-secret-12345';
const input={email:'person@example.test',password:'Password123',name:'Тестовый Атлет',gender:'female',city:'khb',adultConfirmed:true,termsAccepted:true,personalDataAccepted:true,legalVersion:USER_LEGAL_VERSION};
test('fresh registration requires separate consents and 18+ before sending credentials anywhere',async()=>{
 let sent=0,writes=0;
 const svc=createFreshRegistrationService({pool:{query:async()=>{writes++;}},auth:{signUpEmail:async()=>{sent++;}},secret});
 for(const patch of [{termsAccepted:false},{personalDataAccepted:false},{legalVersion:'obsolete'},{adultConfirmed:false},{city:'bad'},{gender:'bad'},{name:'person@example.test'},{password:'Password1'+'x'.repeat(65)},{password:'Пароль1'+'я'.repeat(35)}]){
  await assert.rejects(svc.begin({...input,...patch}));
 }
 assert.equal(sent,0);assert.equal(writes,0);
});
test('consent intent is recorded first, only password travels to local auth, nothing secret is stored',async()=>{
 let row;const calls=[];
 const svc=createFreshRegistrationService({pool:{query:async(sql,params)=>{calls.push('local database');row=params;assert.match(sql,/sb78.registration_intents/);}},
  auth:{signUpEmail:async(email,password)=>{calls.push('local auth');assert.equal(email,input.email);assert.equal(password,input.password);}},secret,now:()=>Date.parse('2026-12-14T00:00:00Z')});
 const result=await svc.begin(input);
 assert.equal(result.status,'confirmation_required');
 assert.deepEqual(calls,['local database','local auth']);
 assert.equal(row[0],result.intentId);
 assert.match(row[1],/^[0-9a-f]{64}$/);
 assert.equal(row.includes(input.email),false);
 assert.equal(row.includes(input.password),false);
 assert.equal(row[4],'khb');
 assert.equal(row[5],USER_LEGAL_VERSION);
 assert.equal(row[7],'2026-12-15T00:00:00.000Z');
});
test('fresh onboarding refuses incomplete runtime configuration',()=>{
 assert.throws(()=>createFreshRegistrationService({pool:{},auth:{},secret:'short'}),/SECRET/);
});
