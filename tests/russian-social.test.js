import test from 'node:test';
import assert from 'node:assert/strict';
import {createRussianSocialService} from '../server/russian-social.js';

const row={id:'fixture',display_name:'Synthetic',email_normalized:'private@example.test',status:'active',gender:'male',location_name:'Хабаровск',subscription_plan:'free',is_verified:false,raw_profile:{cityId:'khb',bio:'text',hidden:'private',phone:'private-phone'}};
const mock=()=>{
 const writes=[];
 const query=async(sql)=>{writes.push(sql);return {rows:sql.startsWith('SELECT * FROM sb78.users')?[row]:[]};};
 return {pool:{query,connect:async()=>({query,release(){}})},writes};
};
test('own profile is explicit projection and protected fields cannot be injected into an update',async()=>{
 const {pool,writes}=mock(),social=createRussianSocialService({pool});
 const result=await social.profile(row.id);assert.equal(result.profile.email,row.email_normalized);assert.equal(result.profile.hidden,undefined);assert.equal(result.profile.publicationEligible,false);
 for(const patch of [{id:'other'},{isVerified:true},{publicationEligible:true},{premiumUntil:'2099-01-01'},{gender:'female'},{avatar:'https://example.test/a'},{cityId:'unknown'},{cityId:'spb',districtId:'khb-centralny'}])await assert.rejects(social.updateProfile(row.id,patch));
 assert.ok(writes.every(sql=>!sql.startsWith('UPDATE')));
});
test('unverified reader cannot create a feed post by supplying verification, author or media fields',async()=>{
 const {pool,writes}=mock(),social=createRussianSocialService({pool});
 await assert.rejects(social.createPost(row.id,{isVerified:true,authorId:'other',content:'test'}),{code:'SOCIAL_VERIFICATION_REQUIRED'});
 assert.ok(writes.every(sql=>!sql.startsWith('INSERT')));
});
