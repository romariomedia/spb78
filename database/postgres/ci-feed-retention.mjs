import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianMediaService} from '../../server/russian-media.js';
import {createRussianImageService} from '../../server/russian-images.js';
import {createRussianSocialService,FEED_PUBLICATION_CONSENT_VERSION} from '../../server/russian-social.js';
import {createRussianModerationAdmin} from '../../server/russian-moderation-admin.js';
import {createRussianMediaCleanup} from '../../server/russian-media-cleanup.js';
import {createRussianFeedRetention} from '../../server/russian-feed-retention.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),owner=randomUUID(),viewer=randomUUID(),objects=new Map(),assets=[];
const at=Date.parse('2026-11-30T12:00:00Z'),now=()=>at,cutoff=at-30*86400000;
const storage={async put(k,b){objects.set(k,Buffer.from(b));},async get(k){return objects.get(k);},async remove(k){objects.delete(k);}};
const media=createRussianMediaService({pool,storage}),images=createRussianImageService({pool,media,now}),social=createRussianSocialService({pool,now,allowImages:true}),retention=createRussianFeedRetention({pool,now}),cleanup=createRussianMediaCleanup({pool,storage,now,feedOnly:true});
const admin=createRussianModerationAdmin({pool,now,requireAdmin:async()=>({authorized:true,email:'fixture@example.test'})});
const key=id=>'private/'+owner+'/'+id+'.jpg';
const jpeg=await sharp({create:{width:24,height:24,channels:3,background:'#92af23'}}).jpeg().toBuffer();
try{
 for(const uid of [owner,viewer])await pool.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic retention','active')",[uid]);
 async function upload(purpose){const r=await media.upload(owner,jpeg,'image/jpeg',{purpose});assets.push(r.id);await pool.query('UPDATE sb78.media_assets SET created_at=$2 WHERE id=$1',[r.id,new Date(cutoff-86400000)]);return r.id;}
 const expiredAsset=await upload('feed-image'),shared=await upload('feed-image'),avatar=await upload('avatar'),proof=await upload('sport-verification');
 async function post(asset,date,status='active'){
  const id='post_'+randomUUID();
  await pool.query("INSERT INTO sb78.feed_posts(id,author_user_id,content,media_asset_id,media_type,status,publication_consent_version,created_at) VALUES($1,$2,'Synthetic retention post',$3,$4,$5,$6,$7)",[id,owner,asset,asset?'image':null,status,FEED_PUBLICATION_CONSENT_VERSION,new Date(date)]);
  return id;
 }
 const old=await post(expiredAsset,cutoff),oldShared=await post(shared,cutoff-1000,'hidden'),fresh=await post(shared,cutoff+1000);
 await pool.query('INSERT INTO sb78.feed_likes(post_id,user_id) VALUES($1,$2)',[old,viewer]);
 await pool.query("INSERT INTO sb78.feed_comments(id,post_id,author_user_id,content,created_at) VALUES($1,$2,$3,'Synthetic reaction',now())",['c_'+randomUUID(),old,viewer]);
 const feed=await social.listFeed(viewer);
 assert.equal(feed.retentionDays,30);
 assert.ok(feed.posts.some(x=>x.id===fresh));assert.ok(!feed.posts.some(x=>x.id===old));
 await assert.rejects(social.mutateFeed(viewer,{operation:'like',postId:old}),{code:'SOCIAL_POST_NOT_FOUND'});
 await assert.rejects(images.read(viewer,expiredAsset),{code:'MEDIA_NOT_FOUND'});
 assert.equal((await images.read(viewer,shared)).mimeType,'image/jpeg');
 await assert.rejects(admin.setPostHidden('fixture',{postId:oldShared,revision:1,hidden:false,reason:'Synthetic restore'}),{code:'ADMIN_MODERATION_STALE'});
 const day=new Date(cutoff+3*3600000).toISOString().slice(0,10);
 const before=(await pool.query('SELECT posts,likes,comments FROM sb78.feed_expired_daily WHERE day=$1',[day])).rows[0]??{posts:0,likes:0,comments:0};
 assert.ok((await retention.preview()).expiredInBatch>=2);
 assert.equal((await pool.query('SELECT count(*)::int AS count FROM sb78.feed_posts WHERE id=$1',[old])).rows[0].count,1);
 for(let i=0;i<20;i++){if((await retention.purgeBatch()).deleted<50)break;}
 const remaining=await pool.query('SELECT id FROM sb78.feed_posts WHERE id=ANY($1::varchar[])',[[old,oldShared,fresh]]);
 assert.deepEqual(remaining.rows.map(x=>x.id),[fresh]);
 assert.equal((await pool.query('SELECT count(*)::int AS count FROM sb78.feed_likes WHERE post_id=$1',[old])).rows[0].count,0);
 assert.equal((await pool.query('SELECT count(*)::int AS count FROM sb78.feed_comments WHERE post_id=$1',[old])).rows[0].count,0);
 const after=(await pool.query('SELECT posts,likes,comments FROM sb78.feed_expired_daily WHERE day=$1',[day])).rows[0];
 assert.ok(Number(after.posts)-Number(before.posts)>=2);assert.ok(Number(after.likes)-Number(before.likes)>=1);assert.ok(Number(after.comments)-Number(before.comments)>=1);
 assert.equal((await retention.purgeBatch()).deleted,0);
 for(let i=0;i<5;i++)await cleanup.runBatch(50);
 assert.equal(objects.has(key(expiredAsset)),false);for(const id of [shared,avatar,proof])assert.equal(objects.has(key(id)),true);
 console.log('30-day exact cutoff, inaccessible old posts, atomic anonymous totals, cascade and shared image protection passed');
}finally{
 await pool.query('DELETE FROM sb78.feed_posts WHERE author_user_id=$1',[owner]).catch(()=>{});
 for(const id of assets)await pool.query('DELETE FROM sb78.media_assets WHERE id=$1',[id]).catch(()=>{});
 await pool.query('DELETE FROM sb78.users WHERE id=ANY($1::varchar[])',[[owner,viewer]]).catch(()=>{});
 await pool.end();
}
