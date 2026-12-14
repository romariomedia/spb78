import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianFriendService} from '../../server/russian-friends.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool();
const [a,b,c]=Array.from({length:3},()=>randomUUID());
let clock=Date.parse('2026-12-14T08:00:00Z');
const service=createRussianFriendService({pool,now:()=>clock});
const act=(uid,operation,targetUserId)=>service.mutate(uid,{operation,targetUserId});
try{
 for(const id of [a,b,c])await pool.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic friend','active')",[id]);
 await assert.rejects(act(a,'accept',b),{code:'SOCIAL_REQUEST_NOT_FOUND'});
 await assert.rejects(act(a,'send',a),{code:'SOCIAL_INVALID_INPUT'});
 await Promise.all([act(a,'send',b),act(a,'send',b)]);
 assert.deepEqual((await service.list(a)).friendRequestsSent,[b]);
 assert.deepEqual((await service.list(b)).friendRequestsReceived,[a]);
 await act(b,'decline',a);
 assert.deepEqual((await service.list(a)).friendRequestsSent,[]);
 await act(a,'send',b);await act(a,'cancel',b);
 assert.deepEqual((await service.list(b)).friendRequestsReceived,[]);
 await Promise.all([act(a,'send',b),act(b,'send',a)]);
 assert.deepEqual((await service.list(a)).friendIds,[b]);
 assert.deepEqual((await service.list(b)).friendIds,[a]);
 assert.deepEqual((await service.list(a)).friendRequestsSent,[]);
 await act(b,'accept',a);
 await act(a,'remove',b);
 assert.deepEqual((await service.list(b)).friendIds,[]);
 await pool.query("UPDATE sb78.users SET raw_profile=$2::jsonb WHERE id=$1",[c,JSON.stringify({blockedUserIds:[a]})]);
 await assert.rejects(act(a,'send',c),{code:'SOCIAL_ACCESS_DENIED'});
 await assert.rejects(act(c,'send',a),{code:'SOCIAL_ACCESS_DENIED'});
 clock=Date.parse('2027-01-02T08:00:00Z');
 await assert.rejects(act(a,'send',b),{code:'SOCIAL_PREMIUM_REQUIRED'});
 await pool.query("UPDATE sb78.users SET premium_until=$2 WHERE id=$1",[a,new Date('2027-02-01T00:00:00Z')]);
 await act(a,'send',b);
 await assert.rejects(act(b,'accept',a),{code:'SOCIAL_PREMIUM_REQUIRED'});
 await act(b,'decline',a);
 console.log('Friend requests, concurrency, bilateral removal, blocks and premium verified');
}finally{
 try{for(const id of [a,b,c])await pool.query('DELETE FROM sb78.users WHERE id=$1',[id]);}finally{await pool.end();}
}
