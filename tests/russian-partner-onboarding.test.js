import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePartnerApplication,createRussianPartnerOnboarding} from '../server/russian-partner-onboarding.js';
import {anonymousUserRoute,allowedMethod} from '../server/russian-user-http-contract.js';
import {partnerOnboardingDraft} from '../server/russian-place-catalog.js';
const requestId='12345678-1234-4234-8234-123456789abc';
const draft={requestId,subjectType:'venue',city:'spb',name:'Тестовая площадка',address:'Тестовый адрес 12',description:'Спортивный зал для тренировок',services:'Футбол, баскетбол',contact:'test@example.test',website:'https://example.test',confirmed:true,recoveryKind:null};
test('application is an authenticated non-public review request, not ownership or publish API',()=>{
 const next=normalizePartnerApplication(draft);assert.equal(next.details.name,draft.name);assert.equal(next.details.recoveryKind,null);
 for(const wrong of [{...draft,confirmed:false},{...draft,ownerUserId:'victim'},{...draft,published:true},{...draft,website:'http://example.test'},{...draft,services:',;,'},{...draft,city:'unknown'}])assert.throws(()=>normalizePartnerApplication(wrong),{code:'SOCIAL_INVALID_INPUT'});
 assert.equal(normalizePartnerApplication({...draft,subjectType:'massage',recoveryKind:'pool'}).details.recoveryKind,'pool');
 assert.throws(()=>normalizePartnerApplication({...draft,subjectType:'massage',recoveryKind:'invalid'}));
 for(const method of ['GET','POST'])assert.ok(allowedMethod('/business/applications',method));
 assert.equal(anonymousUserRoute('/business/applications'),false);
});
test('cabinet access is resolved from verified trainer or actual ownership, not a local toggle or pending application',async()=>{
 let owner=false,blocked=false,seen=[];
 const pool={query:async(sql,params)=>{seen.push({sql,params});if(sql.includes('FROM sb78.users'))return {rows:[{status:'active',raw_profile:{isSuspended:blocked}}]};if(sql.includes('business_listing_accounts'))return {rowCount:owner?1:0};if(sql.includes('partner_applications'))return {rows:[]};throw Error(sql);}};
 const service=createRussianPartnerOnboarding({pool});
 assert.deepEqual(await service.status('a'),{cabinet:false,items:[]});
 await assert.rejects(service.requireCabinet('a'),{code:'SOCIAL_PARTNER_REVIEW_REQUIRED'});
 owner=true; assert.equal(await service.requireCabinet('a'),'a');
 blocked=true;await assert.rejects(service.requireCabinet('a'),{code:'SOCIAL_ACCESS_DENIED'});
 assert.ok(seen.every(x=>x.params[0]==='a'));
});
test('only an approved new hidden business draft can be prepared before the existing pilot',()=>{
 const row={subject_id:'partner-'+requestId,published:false},today=Date.parse('2026-12-23T12:00Z');
 assert.equal(partnerOnboardingDraft(row,today),true);
 assert.equal(partnerOnboardingDraft({...row,published:true},today),false);
 assert.equal(partnerOnboardingDraft({...row,subject_id:'legacy'},today),false);
 assert.equal(partnerOnboardingDraft(row,Date.parse('2027-01-01T00:00Z')),false);
});
