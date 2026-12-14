import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianModerationAdmin} from '../../server/russian-moderation-admin.js';
import {resolveRussianIdentity} from '../../server/russian-auth.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),a=randomUUID(),b=randomUUID(),post='post_'+randomUUID();
const api=createRussianModerationAdmin({pool,requireAdmin:async t=>t==='fixture'?{authorized:true,email:'moderator@example.test'}:null});
try{
 await pool.query("INSERT INTO sb78.users(id,display_name,email_normalized,status) VALUES($1,'Synthetic moderator target','fixture@example.test','active'),($2,'Synthetic protected','moderator@example.test','active')",[a,b]);
 await pool.query("INSERT INTO sb78.user_identities(user_id,provider,provider_user_id,email_normalized) VALUES($1,'supabase',$1,'fixture@example.test')",[a]);
 await pool.query("INSERT INTO sb78.feed_posts(id,author_user_id,content,created_at) VALUES($1,$2,'Synthetic moderation post',now())",[post,a]);
 await assert.rejects(api.users('ordinary'),{code:'ADMIN_ACCESS_DENIED'});
 const found=await api.users('fixture',{search:a});assert.equal(found.items.length,1);assert.equal('email' in found.items[0],false);assert.equal('raw_profile' in found.items[0],false);
 const input={userId:a,revision:1,suspended:true,reason:'Synthetic restriction'};
 await assert.rejects(api.setSuspension('fixture',{...input,userId:b}),{code:'ADMIN_PROTECTED_ACCOUNT'});
 const result=await api.setSuspension('fixture',input);assert.equal(result.user.suspended,true);
 await assert.rejects(resolveRussianIdentity(pool,{provider:'supabase',providerUserId:a}),{code:'LOCAL_AUTH_ACCOUNT_NOT_LINKED'});
 await assert.rejects(api.setSuspension('fixture',{...input,suspended:false}),{code:'ADMIN_MODERATION_STALE'});
 await api.setSuspension('fixture',{...input,revision:2,suspended:false});assert.equal((await resolveRussianIdentity(pool,{provider:'supabase',providerUserId:a})).uid,a);
 const hidden=await api.setPostHidden('fixture',{postId:post,revision:1,hidden:true,reason:'Synthetic hide'});
 assert.equal(hidden.status,'hidden');assert.equal((await api.posts('fixture',{search:post,status:'active'})).items.length,0);
 await assert.rejects(api.setPostHidden('fixture',{postId:post,revision:1,hidden:false,reason:'Synthetic stale'}),{code:'ADMIN_MODERATION_STALE'});
 await api.setPostHidden('fixture',{postId:post,revision:2,hidden:false,reason:'Synthetic restore'});
 await pool.query("UPDATE sb78.feed_posts SET status='removed',moderation_revision=moderation_revision+1 WHERE id=$1",[post]);
 await assert.rejects(api.setPostHidden('fixture',{postId:post,revision:4,hidden:false,reason:'Synthetic restore'}),{code:'ADMIN_MODERATION_STALE'});
 assert.equal((await pool.query("SELECT count(*)::int AS count FROM sb78.admin_audit WHERE entity_id IN ($1,$2)",[a,post])).rows[0].count,4);
 console.log('Moderation authorization, account access, revision, post archive and audit passed');
}finally{await pool.end();}
