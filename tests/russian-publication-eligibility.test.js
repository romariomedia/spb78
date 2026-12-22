import test from 'node:test';
import assert from 'node:assert/strict';
import {publicationProfileEligible} from '../server/russian-publication-eligibility.js';
const avatar='12345678-1234-4234-8234-123456789011',portfolio='12345678-1234-4234-8234-123456789012';
const row={id:'fixture',status:'active',email_normalized:'fixture@example.test',display_name:'Synthetic Athlete',bio:'Synthetic description',is_verified:false,raw_profile:{adultConfirmed:true,genderSet:true,cityId:'spb',sports:['Бег'],avatarAssetId:avatar,portfolioAssetIds:[portfolio]}};
function fixture({linked=true,assets=[{id:avatar,purpose:'avatar'},{id:portfolio,purpose:'portfolio'}]}={}){
 const calls=[];return {calls,db:{async query(sql,args){calls.push({sql,args});return sql.includes('user_identities')?{rowCount:linked?1:0}:{rows:assets};}}};
}
test('ordinary profile gets posting access with linked email and owned current avatar/portfolio, not a verification badge',async()=>{
 const {db,calls}=fixture();assert.equal(await publicationProfileEligible(db,row,true),true);assert.equal(row.is_verified,false);
 assert.deepEqual(calls[0].args,[row.id,row.email_normalized]);assert.deepEqual(calls[1].args,[row.id,[avatar,portfolio]]);assert.match(calls[1].sql,/owner_user_id=\$1/);assert.match(calls[1].sql,/cleanup_state='live'/);assert.match(calls[1].sql,/ FOR SHARE$/);
});
test('missing, reused, forged, detached or incorrectly typed photo and unlinked email deny posting',async()=>{
 for(const options of [{linked:false},{assets:[]},{assets:[{id:avatar,purpose:'avatar'}]},{assets:[{id:avatar,purpose:'portfolio'},{id:portfolio,purpose:'avatar'}]}])assert.equal(await publicationProfileEligible(fixture(options).db,row),false);
 for(const patch of [{portfolioAssetIds:[]},{portfolioAssetIds:[avatar]},{avatarAssetId:'forged'},{sports:[]},{isSuspended:true}]){const {db,calls}=fixture();assert.equal(await publicationProfileEligible(db,{...row,raw_profile:{...row.raw_profile,...patch}}),false);assert.equal(calls.length,0);}
 assert.equal(await publicationProfileEligible(fixture().db,{...row,bio:'short'}),false);
});
test('previously manually verified active accounts retain posting eligibility',async()=>{const {db,calls}=fixture();assert.equal(await publicationProfileEligible(db,{status:'active',is_verified:true}),true);assert.equal(await publicationProfileEligible(db,{status:'suspended',is_verified:true}),false);assert.equal(calls.length,0);});
