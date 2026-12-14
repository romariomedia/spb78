import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianMediaService} from '../../server/russian-media.js';
import {createRussianImageService} from '../../server/russian-images.js';
import {createRussianMediaCleanup} from '../../server/russian-media-cleanup.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),owner=randomUUID(),objects=new Map(),assets=[],removed=[];
let clock=Date.now(),failKey='';
const storage={async put(k,b){objects.set(k,Buffer.from(b));},async get(k){return objects.get(k);},async remove(k){removed.push(k);if(k===failKey)throw Error('Synthetic temporary failure');objects.delete(k);}};
const media=createRussianMediaService({pool,storage}),photos=createRussianImageService({pool,media,now:()=>clock}),cleanup=createRussianMediaCleanup({pool,storage,now:()=>clock});
const key=id=>'private/'+owner+'/'+id+'.jpg';
try{
 await pool.query("INSERT INTO sb78.users(id,display_name,status) VALUES($1,'Synthetic cleanup','active')",[owner]);
 const jpg=await sharp({create:{width:24,height:24,channels:3,background:'#92af23'}}).jpeg().toBuffer();
 async function upload(purpose,old=true){const x=await media.upload(owner,jpg,'image/jpeg',{purpose});assets.push(x.id);if(old)await pool.query('UPDATE sb78.media_assets SET created_at=$2 WHERE id=$1',[x.id,new Date(clock-8*86400000)]);return x.id;}
 const avatar=await upload('avatar'),portfolio=await upload('portfolio'),unused=await upload('avatar'),retry=await upload('portfolio'),hidden=await upload('feed-image'),postRemoved=await upload('feed-image'),recent=await upload('avatar',false),proof=await upload('sport-verification'),general=await upload('general');
 await photos.setProfile(owner,{avatarAssetId:avatar,portfolioAssetIds:[portfolio],revision:0});
 for(const [id,status] of [[hidden,'hidden'],[postRemoved,'removed']])await pool.query("INSERT INTO sb78.feed_posts(id,author_user_id,media_asset_id,status,created_at) VALUES($1,$2,$3,$4,now())",['post_'+randomUUID(),owner,id,status]);
 const before=await cleanup.preview(50);assert.equal(before.candidatesInBatch,3);assert.equal(removed.length,0);
 failKey=key(retry);
 const result=await cleanup.runBatch(50);assert.deepEqual(result,{queued:3,deleted:2,retry:1,leaseLost:0});
 assert.equal(objects.has(key(unused)),false);assert.equal(objects.has(key(postRemoved)),false);
 for(const id of [avatar,portfolio,hidden,recent,proof,general,retry])assert.equal(objects.has(key(id)),true);
 await assert.rejects(photos.read(owner,retry),{code:'MEDIA_NOT_FOUND'});
 await assert.rejects(photos.setProfile(owner,{avatarAssetId:unused,portfolioAssetIds:[],revision:1}),{code:'MEDIA_NOT_FOUND'});
 await assert.rejects(photos.setProfile(owner,{avatarAssetId:avatar,portfolioAssetIds:[retry],revision:1}),{code:'MEDIA_NOT_FOUND'});
 assert.equal((await cleanup.runBatch(50)).deleted,0);
 clock+=5*60000;failKey='';
 assert.equal((await cleanup.runBatch(50)).deleted,1);
 assert.equal(objects.has(key(retry)),false);
 assert.equal((await cleanup.preview()).queued,0);
 assert.equal((await pool.query("SELECT cleanup_state FROM sb78.media_assets WHERE id=$1",[retry])).rows[0].cleanup_state,'deleted');
 assert.equal((await cleanup.runBatch()).deleted,0);
 console.log('Media cleanup dry run, reference protection, stale reattachment, retry and repeat verified');
}finally{
 await pool.query('DELETE FROM sb78.feed_posts WHERE author_user_id=$1',[owner]).catch(()=>{});
 for(const id of assets)await pool.query('DELETE FROM sb78.media_assets WHERE id=$1',[id]).catch(()=>{});
 await pool.query('DELETE FROM sb78.users WHERE id=$1',[owner]).catch(()=>{});
 await pool.end();
}
