import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianStories} from '../../server/russian-stories.js';
import {createRussianImageService} from '../../server/russian-images.js';
import {createRussianVideoService} from '../../server/russian-videos.js';
if(process.env.SB_MIGRATION_CI!=='yes')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),db=await pool.connect();
const owner=randomUUID(),viewer=randomUUID(),blocked=randomUUID();
let at=Date.parse('2026-12-20T12:00:00Z');
const now=()=>at;
// Use real PostgreSQL and the restricted runtime login. All synthetic rows
// remain in one outer transaction; service transactions use savepoints.
const adapter={query:(...args)=>db.query(...args),connect:async()=>({
 query:(sql,args)=>db.query(sql==='BEGIN'?'SAVEPOINT story_case':sql==='COMMIT'?'RELEASE SAVEPOINT story_case':sql==='ROLLBACK'?'ROLLBACK TO SAVEPOINT story_case':sql,args),
 release(){}
})};
const stories=createRussianStories({pool:adapter,now,allowVideos:true});
const photoOnly=createRussianStories({pool:adapter,now});
// The storage adapter is a spy: authorization must happen before any read.
const files=new Map(),reads=[];
const media={async read(uid,id){reads.push({uid,id});assert.equal(uid,owner);assert.ok(files.has(id));return files.get(id);}};
const images=createRussianImageService({pool:adapter,media,now,allowStories:true});
const videos=createRussianVideoService({pool:adapter,media,now,allowStories:true});
const imagesOff=createRussianImageService({pool:adapter,media,now});
const videosOff=createRussianVideoService({pool:adapter,media,now});
async function denied(service,uid,id){const n=reads.length;await assert.rejects(service.read(uid,id),{code:'MEDIA_NOT_FOUND'});assert.equal(reads.length,n,'Denied requests must not access storage');}
async function asset(kind='image'){
 const id=randomUUID(),video=kind==='video';
 await db.query("INSERT INTO sb78.media_assets(id,owner_user_id,provider,provider_key,public_url,media_type,mime_type,bytes,created_at,metadata) VALUES($1,$2,'supabase_storage',$3,'',$4,$5,1000,$6,$7::jsonb)",[id,owner,'private/'+owner+'/'+id+(video?'.mp4':'.jpg'),kind,video?'video/mp4':'image/jpeg',new Date(at),JSON.stringify({visibility:'private',purpose:video?'story-video':'story-image'})]);
 files.set(id,{mimeType:video?'video/mp4':'image/jpeg',bytes:Buffer.alloc(1000)});
 return id;
}
const payload=mediaAssetId=>({mediaAssetId,requestId:randomUUID(),caption:'Synthetic story',confirmed:true});
try{
 await db.query('BEGIN');
 for(const uid of [owner,viewer,blocked])await db.query("INSERT INTO sb78.users(id,display_name,status,is_verified) VALUES($1,'Synthetic story','active',true)",[uid]);
 await db.query("UPDATE sb78.users SET raw_profile=$2::jsonb WHERE id=$1",[blocked,JSON.stringify({blockedUserIds:[owner]})]);
 // A rejected story upload must stop before decoding/FFmpeg/storage.
 const fakeMp4=Buffer.alloc(16);fakeMp4.write('ftyp',4,'ascii');
 await db.query('UPDATE sb78.users SET is_verified=false WHERE id=$1',[viewer]);
 await assert.rejects(images.upload(viewer,Buffer.from('not decoded'),'image/jpeg','story-image'),{code:'STORY_PREMIUM_REQUIRED'});
 await assert.rejects(videos.upload(viewer,fakeMp4,'video/mp4','story-video'),{code:'STORY_PREMIUM_REQUIRED'});
 await db.query('UPDATE sb78.users SET is_verified=true WHERE id=$1',[viewer]);
 const betaTime=at;at=Date.parse('2027-01-02T00:00:00Z');
 await assert.rejects(images.upload(viewer,Buffer.from('not decoded'),'image/jpeg','story-image'),{code:'STORY_PREMIUM_REQUIRED'});
 await assert.rejects(videos.upload(viewer,fakeMp4,'video/mp4','story-video'),{code:'STORY_PREMIUM_REQUIRED'});
 at=betaTime;
 const p=payload(await asset());
 await denied(images,viewer,p.mediaAssetId);
 await denied(images,owner,p.mediaAssetId);
 const first=await stories.create(owner,p);
 assert.equal((await stories.create(owner,p)).id,first.id);
 const v=payload(await asset('video'));
 await assert.rejects(photoOnly.create(owner,v),{code:'STORY_MEDIA_NOT_FOUND'});
 await denied(videos,viewer,v.mediaAssetId);
 const second=await stories.create(owner,v);
 assert.equal((await images.read(viewer,p.mediaAssetId)).mimeType,'image/jpeg');
 assert.equal((await videos.read(viewer,v.mediaAssetId)).mimeType,'video/mp4');
 await denied(imagesOff,viewer,p.mediaAssetId);
 await denied(videosOff,viewer,v.mediaAssetId);
 await denied(images,blocked,p.mediaAssetId);
 await denied(videos,blocked,v.mediaAssetId);
 await db.query("UPDATE sb78.users SET raw_profile=$2::jsonb WHERE id=$1",[owner,JSON.stringify({blockedUserIds:[viewer]})]);
 await denied(images,viewer,p.mediaAssetId);
 await denied(videos,viewer,v.mediaAssetId);
 await db.query("UPDATE sb78.users SET raw_profile='{}'::jsonb WHERE id=$1",[owner]);
 const list=await stories.list(viewer);
 assert.equal(list.videoEnabled,true);
 const own=list.stories.filter(s=>s.authorId===owner);
 assert.equal(own.length,2);
 assert.equal(own.find(s=>s.id===first.id).expiresAt,at+86400000);
 assert.equal(own.find(s=>s.id===second.id).mediaType,'video');
 assert.equal((await photoOnly.list(viewer)).stories.filter(s=>s.authorId===owner).length,1);
 assert.equal((await stories.list(blocked)).stories.some(s=>s.authorId===owner),false);
 await assert.rejects(stories.remove(viewer,{id:first.id}),{code:'STORY_NOT_FOUND'});
 await stories.remove(owner,{id:first.id});
 await denied(images,viewer,p.mediaAssetId);
 await denied(images,owner,p.mediaAssetId);
 assert.equal((await stories.list(viewer)).stories.some(s=>s.id===first.id),false);
 const remaining=[];for(let i=0;i<3;i++){const id=await asset();remaining.push(id);await stories.create(owner,payload(id));}
 const extra=payload(await asset());
 await assert.rejects(stories.create(owner,extra),{code:'STORY_LIMIT'});
 // At the common publication cap neither image decoding nor video transcoding may start.
 await assert.rejects(images.upload(owner,Buffer.from('not decoded'),'image/jpeg','story-image'),{code:'STORY_LIMIT'});
 await assert.rejects(videos.upload(owner,fakeMp4,'video/mp4','story-video'),{code:'STORY_LIMIT'});
 at+=86400000;
 await denied(videos,viewer,v.mediaAssetId);
 await denied(videos,owner,v.mediaAssetId);
 for(const id of remaining)await denied(images,viewer,id);
 assert.equal((await stories.list(viewer)).stories.some(s=>s.authorId===owner),false);
 console.log('Russian stories: real SQL, restricted runtime, feature flags, ownership, expiry and shared quota passed');
}finally{
 await db.query('ROLLBACK').catch(()=>{});db.release();await pool.end();
}
