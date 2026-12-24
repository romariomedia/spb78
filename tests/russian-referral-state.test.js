import test from 'node:test';
import assert from 'node:assert/strict';
import {createRussianReferralService} from '../server/russian-referrals.js';
import {shareReferralLink,PUBLIC_REFERRAL_ORIGIN} from '../shared/referral-links.js';

const uid='12345678-1234-1234-1234-123456789012';
function fixture(enabled=true,{stats={total:0,qualified:0,pending:0,expired:0,days:0},year=null}={}){
 let code=null;
 const queries=[];
 const pool={query:async(sql,params)=>{
  queries.push(sql);
  if(sql.includes('FROM sb78.users'))return {rows:[{id:uid,status:'active',raw_profile:{}}]};
  if(sql.includes('FROM sb78.referral_settings'))return {rows:[{enabled,revision:1,bonus_days:7,inviter_cap_days:28,qualification_days:3,window_days:14,min_portfolio:2,milestone_count:10,milestone_days:365,b2c_bps:2500,b2b_bps:3000,commission_months:12}]};
  if(sql.startsWith('INSERT INTO sb78.referral_codes')){assert.equal(params[0],uid);code??=params[1];return {rows:[]};}
  if(sql.includes('FROM sb78.referral_codes'))return {rows:code?[{code}]:[]};
  if(sql.includes('FILTER(WHERE qualified_at')){assert.ok(sql.includes('expires_at >= $2'));assert.ok(sql.includes('expires_at < $2'));assert.ok(params[1] instanceof Date);return {rows:[stats]};}
  if(sql.includes('FROM sb78.referral_year_grants'))return {rows:year?[year]:[]};
  if(sql.includes('FROM sb78.ambassador_applications')||sql.includes('FROM sb78.referral_attributions WHERE invitee_user_id'))return {rows:[]};
  throw Error('Unexpected referral query: '+sql);
 }};
 return {pool,queries};
}

test('disabled referral program remains closed for both private and production runtime modes',async()=>{
 for(const linkMode of ['private','public']){
  const {pool,queries}=fixture(false),service=createRussianReferralService({pool,linkMode});
  const disabled=await service.state(uid);assert.equal(disabled.enabled,false);assert.equal(disabled.terms.milestoneCount,10);assert.deepEqual(Object.keys(disabled).sort(),['enabled','terms']);
  await assert.rejects(service.issueCode(uid),{code:'REFERRAL_DISABLED'});
  assert.ok(!queries.some(q=>q.includes('sb78.referral_codes')));
 }
});

test('enabled public runtime issues one stable code and public link, closed-stage runtime keeps sharing private',async()=>{
 const {pool}=fixture();
 const publicService=createRussianReferralService({pool,linkMode:'public'});
 assert.equal((await publicService.state(uid)).code,null);
 const issued=await publicService.issueCode(uid);
 assert.equal(issued.enabled,true);assert.match(issued.code,/^SB78R-[A-F0-9]{20}$/);
 assert.equal(issued.linkMode,'public');assert.equal(issued.payoutsAvailable,false);
 assert.equal((await publicService.issueCode(uid)).code,issued.code);
 assert.equal(shareReferralLink(issued.code,issued.linkMode,{scope:'public-native',origin:'https://localhost'}),PUBLIC_REFERRAL_ORIGIN+'/invite?ref='+issued.code);
 const stage=await createRussianReferralService({pool}).state(uid);
 assert.equal(stage.linkMode,'private');assert.equal(stage.payoutsAvailable,false);
 assert.equal(shareReferralLink(stage.code,stage.linkMode,{scope:'public-native',origin:'https://localhost'}),null);
 assert.throws(()=>createRussianReferralService({pool,linkMode:'untrusted'}),/REFERRAL_LINK_MODE_INVALID/);
});

test('funnel reflects actual expiry buckets and separately exposes the one-time top-up',async()=>{
 const {pool}=fixture(true,{stats:{total:13,qualified:10,pending:2,expired:1,days:28},year:{days:337,milestone_count:10}});
 const state=await createRussianReferralService({pool,now:()=>1000,linkMode:'public'}).state(uid);
 assert.equal(state.pending,2);assert.equal(state.expired,1);assert.equal(state.total,state.qualified+state.pending+state.expired);assert.deepEqual(state.yearGrant,{days:337,milestoneCount:10});assert.equal(state.earnedDays,365);assert.equal(state.payoutsAvailable,false);
});
