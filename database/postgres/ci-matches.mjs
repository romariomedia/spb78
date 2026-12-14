import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianMatchService} from '../../server/russian-matches.js';
import {createRussianDirectChatService} from '../../server/russian-direct-chats.js';
import {createRussianSocialService} from '../../server/russian-social.js';
import {PUBLIC_DISSEMINATION_VERSION} from '../../server/public-consent.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool();
const [a,b,c]=Array.from({length:3},()=>randomUUID());
let clock=Date.parse('2027-02-01T12:00:00Z');
const matches=createRussianMatchService({pool,now:()=>clock,freeMatchLimit:1});
const social=createRussianSocialService({pool,now:()=>clock});
const chats=createRussianDirectChatService({pool});
const like=(uid,targetUserId)=>matches.mutate(uid,{targetUserId});
try{
 for(const [id,gender] of [[a,'male'],[b,'female'],[c,'female']]){
  await pool.query("INSERT INTO sb78.users(id,display_name,gender,avatar_url,raw_profile,status) VALUES($1,'Synthetic athlete',$2,'https://example.invalid/photo.jpg',$3::jsonb,'active')",[id,gender,JSON.stringify({activeLooking:true,genderSet:true})]);
 }
 await assert.rejects(like(a,b),{code:'SOCIAL_MATCH_PROFILE_REQUIRED'});
 for(const id of [a,b,c])await social.consent(id,{operation:'grant',confirmed:true,version:PUBLIC_DISSEMINATION_VERSION,groups:['identity','profile']});
 assert.equal((await like(a,b)).isMatch,false);
 await assert.rejects(chats.history(a,{targetUserId:b}),{code:'SOCIAL_ACCESS_DENIED'});
 const results=await Promise.all([like(b,a),like(b,a)]);
 assert.equal(results.filter(r=>r.isNewMatch).length,1);
 assert.ok(results.every(r=>r.isMatch));
 await chats.send(a,{targetUserId:b,requestId:randomUUID(),text:'Synthetic match message'});
 assert.equal((await chats.list(b)).chats.length,1);
 await matches.mutate(a,{targetUserId:b,operation:'remove'});
 await assert.rejects(chats.history(a,{targetUserId:b}),{code:'SOCIAL_ACCESS_DENIED'});
 assert.equal((await chats.list(b)).chats.length,0);
 await like(a,c);
 await assert.rejects(like(c,a),{code:'SOCIAL_MATCH_LIMIT'});
 clock+=8*86400000;
 assert.equal((await like(c,a)).isNewMatch,true);
 console.log('Match integration passed');
}finally{await pool.end();}
