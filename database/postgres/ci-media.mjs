import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import sharp from 'sharp';
import {createRussianImageService} from '../../server/russian-images.js';
import {createRussianSocialService,FEED_PUBLICATION_CONSENT_VERSION} from '../../server/russian-social.js';
import {PUBLIC_DISSEMINATION_VERSION} from '../../shared/public-consent-policy.js';
import {createRussianMediaService} from '../../server/russian-media.js';

if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Media integration must run only on disposable CI PostgreSQL');
const pool=createRussianPostgresPool();
const owner=randomUUID(),stranger=randomUUID(),objects=new Map(),assets=[];
const bytes=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.from('synthetic media fixture')]);
const storage={
 async put(key,value,mime){assert.ok(['image/png','image/jpeg'].includes(mime));objects.set(key,Buffer.from(value));},
 async get(key){return objects.get(key);},
 async remove(key){objects.delete(key);}
};
const media=createRussianMediaService({pool,storage});
try{
 for(const id of [owner,stranger])await pool.query(
  "INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic media test','active')",[id]
 );
 const result=await media.upload(owner,bytes,'image/png');assets.push(result.id);
 assert.equal(result.bytes,bytes.length);
 const {rows}=await pool.query(
  "SELECT owner_user_id,provider,provider_key,public_url,media_type,mime_type,metadata->>'visibility' AS visibility FROM sb78.media_assets WHERE id=$1",
  [result.id]
 );
 assert.equal(rows.length,1);assert.equal(rows[0].owner_user_id,owner);
 assert.equal(rows[0].provider,'supabase_storage');
 assert.equal(rows[0].public_url,'');assert.equal(rows[0].visibility,'private');
 assert.equal(rows[0].mime_type,'image/png');
 assert.match(rows[0].provider_key,/^private\//);
 assert.deepEqual((await media.read(owner,result.id)).bytes,bytes);
 await assert.rejects(media.read(stranger,result.id),{code:'MEDIA_NOT_FOUND'});
 await assert.rejects(media.upload(owner,Buffer.from('fake'),'image/jpeg'),{code:'MEDIA_INVALID_FILE'});
 assert.equal(objects.size,1);
 const now=()=>Date.parse('2026-12-20T12:00:00Z'),photos=createRussianImageService({pool,media,now}),social=createRussianSocialService({pool,allowImages:true,now});
 const image=await sharp({create:{width:1200,height:900,channels:3,background:'#89ab43'}}).png().toBuffer();
 const avatar=await photos.upload(owner,image,'image/png','avatar');assets.push(avatar.id);
 const portfolio=await photos.upload(owner,image,'image/png','portfolio');assets.push(portfolio.id);
 const feed=await photos.upload(owner,image,'image/png','feed-image');assets.push(feed.id);
 const proof=await media.upload(owner,await sharp(image).jpeg().toBuffer(),'image/jpeg',{purpose:'sport-verification'});assets.push(proof.id);
 assert.equal((await sharp((await photos.read(owner,avatar.id)).bytes).metadata()).width,768);
 await assert.rejects(photos.read(stranger,avatar.id),{code:'MEDIA_NOT_FOUND'});
 await assert.rejects(photos.read(owner,proof.id),{code:'MEDIA_NOT_FOUND'});
 await assert.rejects(photos.setProfile(owner,{avatarAssetId:proof.id,portfolioAssetIds:[],revision:0}),{code:'MEDIA_NOT_FOUND'});
 await assert.rejects(photos.setProfile(stranger,{avatarAssetId:avatar.id,portfolioAssetIds:[],revision:0}),{code:'MEDIA_NOT_FOUND'});
 await photos.setProfile(owner,{avatarAssetId:avatar.id,portfolioAssetIds:[portfolio.id],revision:0});
 await assert.rejects(photos.setProfile(owner,{avatarAssetId:null,portfolioAssetIds:[],revision:0}),{code:'MEDIA_PROFILE_STALE'});
 await social.consent(owner,{operation:'grant',confirmed:true,version:PUBLIC_DISSEMINATION_VERSION,groups:['identity']});
 assert.equal((await photos.read(stranger,avatar.id)).mimeType,'image/jpeg');
 await assert.rejects(photos.read(stranger,portfolio.id),{code:'MEDIA_NOT_FOUND'});
 await social.consent(owner,{operation:'revoke'});
 await assert.rejects(photos.read(stranger,avatar.id),{code:'MEDIA_NOT_FOUND'});
 await pool.query("UPDATE sb78.users SET is_verified=true WHERE id=$1",[owner]);
 const publication={publicConsentConfirmed:true,publicConsentVersion:FEED_PUBLICATION_CONSENT_VERSION,content:'Synthetic image'};
 await assert.rejects(social.createPost(owner,{...publication,mediaAssetId:proof.id}),{code:'MEDIA_NOT_FOUND'});
 const p=(await social.createPost(owner,{...publication,mediaAssetId:feed.id})).post;
 assert.equal(p.mediaAssetId,feed.id);
 assert.equal((await photos.read(stranger,feed.id)).mimeType,'image/jpeg');
 await social.mutateFeed(owner,{operation:'remove',postId:p.id});
 await assert.rejects(photos.read(stranger,feed.id),{code:'MEDIA_NOT_FOUND'});
 await pool.query("DELETE FROM sb78.feed_posts WHERE id=$1",[p.id]).catch(()=>{});
 console.log('Russian media PostgreSQL: private asset registry, owner-only read, no public URL, format validation verified.');
}finally{
 for(const id of assets)await pool.query('DELETE FROM sb78.media_assets WHERE id=$1',[id]).catch(()=>{});
 for(const id of [owner,stranger])await pool.query('DELETE FROM sb78.users WHERE id=$1',[id]).catch(()=>{});
 await pool.end();
}
