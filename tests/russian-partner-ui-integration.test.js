import test from 'node:test';
import assert from 'node:assert/strict';
import {request as httpRequest} from 'node:http';
import {build} from 'esbuild';
import {createRussianStageApp} from '../server/russian-stage-app.js';
import {createRussianUiGateway} from '../server/russian-ui-gateway.js';

const out=await build({stdin:{contents:"export {createRussianBusinessClient} from './src/services/russianBusiness'; export {createRussianPlaceClient} from './src/services/russianPlaces';",resolveDir:process.cwd()},bundle:true,format:'esm',platform:'node',write:false});
const {createRussianBusinessClient,createRussianPlaceClient}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
const key='a'.repeat(64),email='fixture@example.test',providerId='12345678-1234-1234-1234-123456789011',videoId='12345678-1234-1234-1234-123456789012',adId='12345678-1234-1234-1234-123456789013',photoId='c'.repeat(64),at='2027-01-02T00:00:00.000Z';
const photoPath='/catalog-photos/asset-'+photoId+'.webp',webp=Buffer.from('RIFF0000WEBP1234'),mp4=Buffer.from('0000ftyp123456789');
const error=(code,status)=>Object.assign(Error(code),{code,status});
const listen=async app=>{const s=app.listen(0,'127.0.0.1');await new Promise(r=>s.once('listening',r));return s;};
const close=s=>new Promise(r=>s.close(r));
test('partner cabinet routes work through isolated user gateway with synthetic services',async()=>{
 let row={subjectType:'venue',subjectId:'venue-1',revision:1,card:{name:'Fixture venue',address:'Fixture address',sports:['Футбол'],status:'curated',photos:[]},published:false,editable:true};
 let photo=false,video=false,ad=null,profile={entityType:'self_employed',legalName:'Synthetic owner',inn:'123456789012',ogrn:'',address:'',email,phone:'',representative:'',basis:'',ready:true,errors:[]},revision=1;
 const legal=()=>({profile,revision,offerVersion:'fixture',legalVersion:'fixture'});
 const scope=(uid,type,id)=>{assert.equal(uid,'owner');assert.equal(type,'venue');assert.equal(id,'venue-1');};
 const photoResult={id:photoId,path:photoPath,width:1600,height:800,bytes:webp.length};
 const videoResult={id:videoId,mediaType:'video',mimeType:'video/mp4',purpose:'partner-video',bytes:mp4.length};
 const upstream=await listen(createRussianStageApp({
  pool:{async query(_sql,args){assert.deepEqual(args,['supabase',providerId]);return {rows:[{id:'owner',status:'active'}]};}},
  auth:{async verifyUserToken(token){if(token!=='fixture')throw error('LOCAL_AUTH_INVALID_IDENTITY',401);return {provider:'supabase',providerUserId:providerId,email};}},registration:{},stageKey:key,allowedEmail:email,
  partnerCards:{async list(uid){assert.equal(uid,'owner');return {items:[row],pilotFrom:'2027-01-01T00:00:00+03:00',pilotUntil:'2027-04-01T00:00:00+03:00',pilotActive:true,videoPublicationEnabled:true};},async save(uid,input){scope(uid,input.subjectType,input.subjectId);if(input.revision!==row.revision)throw error('SOCIAL_PARTNER_STALE',409);row={...row,revision:row.revision+1,card:{...row.card,...input.changes},published:input.published};return row;}},
  partnerPhotos:{async list(...args){scope(...args);return {limit:24,items:photo?[{...photoResult,createdAt:at,detachedAt:null,attached:row.card.photos.includes(photoPath)}]:[]};},async upload(uid,type,id,bytes,mime){scope(uid,type,id);assert.deepEqual(bytes,webp);assert.equal(mime,'image/webp');photo=true;return photoResult;},async preview(uid,type,id,asset){scope(uid,type,id);assert.equal(asset,photoId);return webp;}},
  partnerVideos:{async list(...args){scope(...args);return {limit:3,used:video?1:0,usedBytes:video?mp4.length:0,items:video?[{...videoResult,createdAt:at,detachedAt:null}]:[]};},async upload(uid,type,id,bytes,mime){scope(uid,type,id);assert.deepEqual(bytes,mp4);assert.equal(mime,'video/mp4');video=true;return videoResult;},async preview(uid,type,id,asset){scope(uid,type,id);assert.equal(asset,videoId);return {mimeType:'video/mp4',bytes:mp4};},async readPublished(uid,type,id,asset){scope(uid,type,id);if(!row.published||!row.card.partnerVideoIds?.includes(asset))throw error('MEDIA_NOT_FOUND',404);return {mimeType:'video/mp4',bytes:mp4};}},
  businessLegal:{async get(uid){assert.equal(uid,'owner');return legal();},async save(uid,input){assert.equal(uid,'owner');if(input.revision!==revision)throw error('SOCIAL_BUSINESS_PROFILE_STALE',409);profile={...profile,...input.profile};revision++;return {...legal(),ok:true};}},
  partnerAds:{async list(uid){assert.equal(uid,'owner');return {items:ad?[ad]:[]};},async create(uid,input){scope(uid,input.subjectType,input.subjectId);return ad??=( {id:input.requestId,subjectType:input.subjectType,subjectId:input.subjectId,format:input.format,brief:input.brief,status:'new',response:'',revision:1,createdAt:at,updatedAt:at});}},
  places:{async list(uid,input){assert.equal(uid,'owner');assert.equal(input.subjectType,'venue');return {items:row.published?[{...row.card,id:row.subjectId,isPublished:true,isPromoted:false}]:[],nextCursor:null,authoritative:true};}}
 }));
 const gateway=await listen(createRussianUiGateway({stageKey:key,fetchImpl:(url,init)=>fetch(url.replace('http://127.0.0.1:3011','http://127.0.0.1:'+upstream.address().port),init)}));
 const request=async(path,init={})=>{const headers=new Headers(init.headers);headers.set('Host','127.0.0.1:3013');headers.set('X-SB78-UI','1');const body=init.body instanceof Blob?Buffer.from(await init.body.arrayBuffer()):init.body;if(body!==undefined)headers.set('Content-Length',String(Buffer.byteLength(body)));return new Promise((resolve,reject)=>{const req=httpRequest('http://127.0.0.1:'+gateway.address().port+'/stage-api'+path,{method:init.method,headers:Object.fromEntries(headers),signal:init.signal},res=>{const parts=[];res.on('data',x=>parts.push(x));res.on('error',reject);res.on('end',()=>resolve(new Response(Buffer.concat(parts),{status:res.statusCode,headers:res.headers})));});req.on('error',reject);req.end(body);});};
 let session={uid:'owner',sessionId:'fixture-login',accessToken:'fixture'};
 const args={uid:'owner',sessionId:'fixture-login',session:async()=>session,request};
 const client=createRussianBusinessClient(args),catalog=createRussianPlaceClient(args);
 try{
  const first=await client.cards(),draft=first.items[0];assert.equal(first.photoLibraryEnabled,true);assert.equal(first.videoPublicationEnabled,true);
  assert.equal((await client.listCardPhotos(draft)).items.length,0);
  assert.equal((await client.listCardVideos(draft)).used,0);
  assert.equal((await client.uploadCardPhoto(draft,new Blob([webp],{type:'image/webp'}))).id,photoId);
  assert.equal((await client.uploadCardVideo(draft,new Blob([mp4],{type:'video/mp4'}))).id,videoId);
  assert.equal((await client.previewCardPhoto(draft,photoId)).size,webp.length);
  assert.equal((await client.previewCardVideo(draft,videoId)).size,mp4.length);
  await assert.rejects(catalog.readPartnerVideo('venue','venue-1',videoId));
  const saved=await client.saveCard(draft,{photos:[photoPath],partnerVideoIds:[videoId]},true);
  assert.equal(saved.revision,2);assert.equal((await client.cards()).items[0].published,true);
  assert.equal((await client.listCardPhotos(saved)).items[0].attached,true);assert.equal((await client.listCardVideos(saved)).usedBytes,mp4.length);
  await assert.rejects(client.saveCard(draft,{},true),{code:'SOCIAL_PARTNER_STALE'});
  assert.deepEqual((await catalog.loadVenues('spb'))[0].partnerVideoIds,[videoId]);
  assert.equal((await catalog.readPartnerVideo('venue','venue-1',videoId)).size,mp4.length);
  const old=await client.profile();const changed=await client.saveProfile({...old.profile,legalName:'Updated fixture'},old.revision);assert.equal(changed.revision,2);
  await assert.rejects(client.saveProfile(old.profile,old.revision),{code:'SOCIAL_BUSINESS_PROFILE_STALE'});
  const ad=await client.createAdRequest(saved,'feed_card','Synthetic advertising brief',adId);assert.equal(ad.id,adId);assert.equal((await client.adRequests()).length,1);
  assert.equal((await client.createAdRequest(saved,'feed_card','Synthetic advertising brief',adId)).id,adId);assert.equal((await client.adRequests()).length,1);
  for(const path of ['/partners/draft-media/list','/partners/campaign-videos/select','/business/checkout-test'])assert.equal((await request(path,{method:'POST',headers:{Authorization:'Bearer fixture','Content-Type':'application/json'},body:'{}'})).status,404);
  assert.equal((await request('/business/photos/list/venue/venue-1')).status,401);
  session={...session,sessionId:'different-login'};await assert.rejects(client.cards(),/Аккаунт изменился/);
 }finally{await close(gateway);await close(upstream);}
});
