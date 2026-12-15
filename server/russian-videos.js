import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {requireRussianStoryPublisher} from './russian-stories.js';
import {feedCutoff} from '../shared/feed-retention.js';
import {FEED_PUBLICATION_CONSENT_VERSION} from '../shared/feed-publication.js';
const exec=promisify(execFile),MIB=1024*1024;
export const VIDEO_LIMITS=Object.freeze({inputBytes:25*MIB,outputBytes:8*MIB,seconds:30,edge:1280,shortEdge:720,fps:30});
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const mp4=b=>Buffer.isBuffer(b)&&b.length>=16&&b.toString('ascii',4,8)==='ftyp';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
async function run(bin,args,timeout){return exec(bin,args,{timeout,killSignal:'SIGKILL',maxBuffer:256*1024,windowsHide:true,env:{PATH:'/usr/bin:/bin',LANG:'C'}});}
async function probe(path){
 const {stdout}=await run('/usr/bin/ffprobe',['-v','error','-protocol_whitelist','file,pipe','-format_whitelist','mov','-show_entries','format=duration:stream=codec_type,codec_name,width,height,avg_frame_rate:stream_disposition=attached_pic','-of','json',path],10000);
 const r=JSON.parse(stdout),streams=r.streams??[],videos=streams.filter(s=>s.codec_type==='video'),audio=streams.filter(s=>s.codec_type==='audio'),v=videos[0],duration=Number(r.format?.duration);
 if(videos.length!==1||audio.length>1||streams.length!==videos.length+audio.length||v.disposition?.attached_pic||!Number.isFinite(duration)||duration<=0)throw fail('MEDIA_INVALID_FILE');
 const [n,d]=String(v.avg_frame_rate).split('/').map(Number),fps=n/d;
 if(!Number.isFinite(fps)||fps<=0||fps>60||!Number.isInteger(v.width)||!Number.isInteger(v.height)||v.width<2||v.height<2||v.width*v.height>1920*1080||Math.max(v.width,v.height)>1920)throw fail('MEDIA_INVALID_FILE');
 return {duration,width:v.width,height:v.height,codec:v.codec_name,fps,audio:audio[0]?.codec_name};
}
export async function normalizeRussianVideo(bytes,{portrait=false}={}){
 if(!mp4(bytes))throw fail('MEDIA_INVALID_FILE');
 if(bytes.length>VIDEO_LIMITS.inputBytes)throw fail('MEDIA_TOO_LARGE',413);
 const dir=await mkdtemp(join(tmpdir(),'sb78-video-')),input=join(dir,'input.mp4'),output=join(dir,'output.mp4');
 try{
  await writeFile(input,bytes,{mode:0o600});
  const source=await probe(input);
  if(source.duration>VIDEO_LIMITS.seconds)throw fail('MEDIA_VIDEO_DURATION',413);
  const scale=portrait?"scale=720:1280:force_original_aspect_ratio=increase:force_divisible_by=2,crop=720:1280,setsar=1,fps=30":"scale=w='min(iw,if(gte(iw,ih),1280,720))':h='min(ih,if(gte(iw,ih),720,1280))':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1,fps=30";
  await run('/usr/bin/ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-y','-protocol_whitelist','file,pipe','-format_whitelist','mov','-threads','1','-i',input,'-map','0:v:0','-map','0:a:0?','-map_metadata','-1','-map_chapters','-1','-filter_threads','1','-vf',scale,'-c:v','libx264','-preset','veryfast','-threads','1','-pix_fmt','yuv420p','-b:v','1400k','-maxrate','1600k','-bufsize','3200k','-c:a','aac','-b:a','96k','-ac','2','-movflags','+faststart','-t','30','-fs',String(VIDEO_LIMITS.outputBytes+1),output],90000);
  const info=await stat(output);if(info.size>VIDEO_LIMITS.outputBytes)throw fail('MEDIA_TOO_LARGE',413);
  const result=await probe(output);
  if((portrait&&(result.width!==720||result.height!==1280))||result.codec!=='h264'||result.audio&&result.audio!=='aac'||Math.max(result.width,result.height)>1280||Math.min(result.width,result.height)>720||result.fps>30.01||result.duration>30.1||Math.abs(result.duration-source.duration)>0.25)throw fail('MEDIA_INVALID_FILE');
  const data=await readFile(output);if(!mp4(data))throw fail('MEDIA_INVALID_FILE');
  return data;
 }catch(e){if(e?.code?.startsWith?.('MEDIA_'))throw e;throw fail('MEDIA_VIDEO_PROCESSING_FAILED',422);}
 finally{await rm(dir,{recursive:true,force:true});}
}
export async function verifyRussianVideoTools(){
 await run('/usr/bin/ffmpeg',['-version'],5000);
 await run('/usr/bin/ffprobe',['-version'],5000);
}
export function createRussianVideoService({pool,media,now=Date.now,normalize=normalizeRussianVideo,allowStories=false}={}){
 if(!pool||!media)throw fail('MEDIA_NOT_CONFIGURED',503);
 let busy=false;
 async function active(uid){const {rows:[r]}=await pool.query("SELECT id,raw_profile FROM sb78.users WHERE id=$1 AND status='active' AND raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb",[uid]);if(!r)throw fail('MEDIA_ACCOUNT_UNAVAILABLE',403);return r;}
 async function access(viewer,id){
  const actor=await active(viewer);
  const {rows:[r]}=await pool.query("SELECT a.owner_user_id,a.created_at,a.metadata->>'purpose' AS purpose,u.raw_profile FROM sb78.media_assets a JOIN sb78.users u ON u.id=a.owner_user_id AND u.status='active' WHERE a.id=$1 AND a.provider='supabase_storage' AND a.public_url='' AND a.mime_type='video/mp4' AND a.media_type='video' AND a.bytes BETWEEN 1 AND 8388608 AND a.metadata->>'visibility'='private' AND (a.metadata->>'purpose'='feed-video' OR ($2 AND a.metadata->>'purpose'='story-video')) AND a.cleanup_state='live' AND u.raw_profile->'isSuspended' IS DISTINCT FROM 'true'::jsonb",[id,allowStories]);
  if(!r)throw fail('MEDIA_NOT_FOUND',404);
  const owner=r.owner_user_id===viewer,at=now();
  if(!owner&&(r.raw_profile?.blockedUserIds?.includes?.(viewer)||actor.raw_profile?.blockedUserIds?.includes?.(r.owner_user_id)))throw fail('MEDIA_NOT_FOUND',404);
  if(r.purpose==='story-video'){if((await pool.query('SELECT 1 FROM sb78.stories WHERE media_asset_id=$1 AND author_user_id=$2 AND removed_at IS NULL AND expires_at>$3 AND created_at<=$3',[id,r.owner_user_id,new Date(at)])).rowCount)return r.owner_user_id;throw fail('MEDIA_NOT_FOUND',404);}
  if(owner&&new Date(r.created_at).getTime()>at-7*86400000)return r.owner_user_id;
  if((await pool.query("SELECT 1 FROM sb78.feed_posts WHERE media_asset_id=$1 AND author_user_id=$2 AND (status='active' OR ($6 AND status='hidden')) AND media_type='video' AND publication_consent_version=$3 AND legacy_media_url IS NULL AND created_at>$4 AND created_at<=$5 LIMIT 1",[id,r.owner_user_id,FEED_PUBLICATION_CONSENT_VERSION,feedCutoff(at),new Date(at),owner])).rowCount)return r.owner_user_id;
  throw fail('MEDIA_NOT_FOUND',404);
 }
 return Object.freeze({
  async upload(uid,bytes,mime,purpose='feed-video'){
   if(purpose!=='feed-video'&&!(allowStories&&purpose==='story-video'))throw fail('MEDIA_INVALID_FILE');
   if(mime!=='video/mp4'||!mp4(bytes))throw fail('MEDIA_INVALID_FILE');
   if(bytes.length>VIDEO_LIMITS.inputBytes)throw fail('MEDIA_TOO_LARGE',413);
   if(busy)throw fail('MEDIA_UPLOAD_BUSY',429);
   busy=true;let db,locked=false,destroy=false;
   try{
    if(purpose==='story-video')await requireRussianStoryPublisher(pool,uid,now());else await active(uid);db=await pool.connect();
    const {rows:[lock]}=await db.query("SELECT pg_try_advisory_lock(hashtext('sb78-feed-video-worker')) AS locked");locked=lock.locked;
    if(!locked)throw fail('MEDIA_UPLOAD_BUSY',429);
    const {rows:[q]}=await db.query("SELECT count(*) FILTER(WHERE cleanup_state<>'deleted')::int AS total,count(*) FILTER(WHERE created_at >= $2)::int AS recent FROM sb78.media_assets WHERE owner_user_id=$1 AND provider='supabase_storage' AND metadata->>'purpose'=$3",[uid,new Date(now()-86400000),purpose]);
    if(q.total>=20||q.recent>=(purpose==='story-video'?5:3))throw fail('MEDIA_QUOTA_EXCEEDED',429);
    const result=await normalize(bytes,{portrait:purpose==='story-video'});
    if(!mp4(result)||result.length>VIDEO_LIMITS.outputBytes)throw fail('MEDIA_INVALID_FILE');
    if(purpose==='story-video')await requireRussianStoryPublisher(db,uid,now());
    const saved=await media.upload(uid,result,'video/mp4',{purpose,db});
    return {...saved,purpose};
   }finally{
    try{if(locked)await db.query("SELECT pg_advisory_unlock(hashtext('sb78-feed-video-worker'))");}catch{destroy=true;}
    finally{db?.release(destroy);busy=false;}
   }
  },
  async read(uid,id){
   if(!uuid(id))throw fail('MEDIA_INVALID_ID');
   const owner=await access(uid,id),file=await media.read(owner,id);
   if(await access(uid,id)!==owner||file.mimeType!=='video/mp4'||file.bytes.length>VIDEO_LIMITS.outputBytes)throw fail('MEDIA_NOT_FOUND',404);
   return file;
  }
 });
}
