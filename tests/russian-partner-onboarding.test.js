import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePartnerApplication,createRussianPartnerOnboarding} from '../server/russian-partner-onboarding.js';
import {anonymousUserRoute,allowedMethod} from '../server/russian-user-http-contract.js';
import {partnerCardAvailability} from '../server/russian-place-catalog.js';
const requestId='12345678-1234-4234-8234-123456789abc';
const draft={requestId,subjectType:'venue',city:'spb',name:'Тестовая площадка',address:'Тестовый адрес 12',description:'Спортивный зал для тренировок',services:'Футбол, баскетбол',contact:'test@example.test',website:'https://example.test',confirmed:true,recoveryKind:null,providerType:null,publicConsent:false,entityType:'self_employed',legalName:'Тестовый владелец',inn:'123456789012',ogrn:''};
test('application is an authenticated non-public review request, not ownership or publish API',()=>{
 const next=normalizePartnerApplication(draft);assert.equal(next.details.name,draft.name);assert.equal(next.details.recoveryKind,null);
 for(const wrong of [{...draft,confirmed:false},{...draft,ownerUserId:'victim'},{...draft,published:true},{...draft,website:'http://example.test'},{...draft,services:',;,'},{...draft,city:'unknown'}])assert.throws(()=>normalizePartnerApplication(wrong),{code:'SOCIAL_INVALID_INPUT'});
 assert.equal(normalizePartnerApplication({...draft,subjectType:'massage',recoveryKind:'pool',providerType:'private',publicConsent:true}).details.recoveryKind,'pool');
 assert.throws(()=>normalizePartnerApplication({...draft,subjectType:'massage',recoveryKind:'invalid',providerType:'private',publicConsent:true}));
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
test('confirmed owners remain able to edit after paid placement expires; pause and archive remove rights',()=>{
 const row={published:true,card:{},paid_until:null,complimentary_until:null};
 const after=Date.parse('2027-03-31T00:00:00+03:00');
 assert.deepEqual(partnerCardAvailability(row,true,after),{editable:true,mayPublish:true,visibility:'expired'});
 assert.equal(partnerCardAvailability(row,false,after).visibility,'visible');
 assert.deepEqual(partnerCardAvailability({...row,admin_paused:true},false,after),{editable:false,mayPublish:false,visibility:'paused'});
 assert.equal(partnerCardAvailability({...row,archived:true},false,after).editable,false);
 assert.equal(partnerCardAvailability({...row,published:false,card:{providerType:'private'},private_consent:true},false,after).mayPublish,true);
 assert.equal(partnerCardAvailability({...row,published:false,card:{providerType:'private'}},false,after).mayPublish,false);
});

test('three business statuses require the corresponding registration identifiers, without requiring OGRN for NPD',()=>{
 const npd={...draft,entityType:'self_employed',legalName:'Тестовый владелец',inn:'123456789012',ogrn:''};
 const ip={...npd,entityType:'ip',ogrn:'123456789012345'};
 const company={...npd,entityType:'legal_entity',legalName:'ООО Тестовая компания',inn:'1234567890',ogrn:'1234567890123'};
 for(const v of [npd,ip,company])assert.equal(normalizePartnerApplication(v).details.entityType,v.entityType);
 for(const wrong of [{...npd,inn:'1234567890'},{...npd,ogrn:'123456789012345'},{...ip,ogrn:''},{...company,inn:'123456789012'},{...company,ogrn:'123456789012345'},{...npd,entityType:''}])assert.throws(()=>normalizePartnerApplication(wrong),{code:'SOCIAL_PARTNER_ENTITY_INVALID'});
 assert.equal(normalizePartnerApplication({...npd,subjectType:'massage',recoveryKind:'massage',providerType:'private',publicConsent:true}).details.providerType,'private');
 assert.equal(normalizePartnerApplication({...company,subjectType:'massage',recoveryKind:'spa',providerType:'salon',publicConsent:false}).details.providerType,'salon');
 assert.throws(()=>normalizePartnerApplication({...company,subjectType:'massage',recoveryKind:'massage',providerType:'private',publicConsent:true}),{code:'SOCIAL_PARTNER_ENTITY_INVALID'});
});

test('all entitled business types are free through March 30 Moscow time, while pause still denies visibility',async()=>{
 const {projectRussianBusiness}=await import('../server/russian-business.js');
 const end=Date.parse('2027-03-31T00:00:00+03:00');
 for(const subject_type of ['venue','massage','trainer']){
  const row={subject_type,subject_id:'x',owner_user_id:'owner',label:'Fixture',verified:true,admin_paused:false};
  const free=projectRussianBusiness(row,true,end-1);assert.equal(free.allowed,true);assert.equal(free.activeUntil,'2027-03-30T21:00:00.000Z');
  assert.equal(projectRussianBusiness(row,true,end).allowed,false);
  assert.equal(projectRussianBusiness({...row,admin_paused:true},false,end-1).allowed,false);
 }
});

test('discount eligibility requires operator-approved NPD status matching private legal identity',async()=>{
 const {verifiedNpdBusiness}=await import('../server/russian-business.js');
 const ip={entityType:'ip',inn:'123456789012',ogrn:'123456789012345',legalName:'Тестовый владелец'};
 const details=normalizePartnerApplication({...draft,...ip,npd:true}).details;
 assert.equal(details.npd,true);
 assert.equal(normalizePartnerApplication({...draft,...ip,npd:false}).details.npd,false);
 let row={details,entity_type:ip.entityType,inn:ip.inn,ogrn:ip.ogrn,legal_name:ip.legalName};
 const db={query:async(sql,params)=>{assert.match(sql,/status='approved'/);assert.deepEqual(params,['owner']);return {rows:row?[row]:[]};}};
 assert.equal(await verifiedNpdBusiness(db,'owner'),true);
 row={...row,inn:'123456789999'};assert.equal(await verifiedNpdBusiness(db,'owner'),false);
 row=null;assert.equal(await verifiedNpdBusiness(db,'owner'),false);
});

test('public business pins must be in the approved city; invalid, blank and cross-city coordinates fail closed',async()=>{
 const {validPartnerCityPoint}=await import('../shared/partner-city-point.js');
 assert.equal(validPartnerCityPoint('spb',{lat:59.94,lng:30.31}),true);
 assert.equal(validPartnerCityPoint('khb',{lat:48.48,lng:135.07}),true);
 for(const p of [{lat:59.94,lng:30.31},{lat:0,lng:0},{lat:NaN,lng:135.07},{lat:'48.48',lng:135.07},null])assert.equal(validPartnerCityPoint('khb',p),false);
 assert.equal(validPartnerCityPoint('other',{lat:48.48,lng:135.07}),false);
});
