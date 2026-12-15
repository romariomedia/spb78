import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
async function source(path){const r=await build({entryPoints:[path],bundle:true,write:false,format:'esm',platform:'node'});return import('data:text/javascript;base64,'+Buffer.from(r.outputFiles[0].text).toString('base64'));}
const {cropRect,defaultEdits,photoPresets,applyPhotoPixels}=await source('src/services/photoEditor.ts');
const {avatarSources}=await source('src/services/avatarSources.ts');
test('crop stays inside image for all supported ratios and zoom positions',()=>{
 for(const aspect of ['original','square','portrait','story','landscape'])for(const zoom of [1,2,3])for(const x of [0,50,100])for(const y of [0,50,100]){
  const r=cropRect(1200,800,{...defaultEdits,aspect,zoom,x,y});assert.ok(r.x>=0&&r.y>=0&&r.x+r.w<=1200.001&&r.y+r.h<=800.001);assert.ok(r.w>0&&r.h>0);
 }
});
test('avatar falls back to original CDN upload without modifying external/signed sources',()=>{
 const src='https://res.cloudinary.com/test/image/upload/f_auto,q_auto,w_96,h_96,c_thumb,g_face,r_max,dpr_auto/v12/avatar.jpg';
 assert.deepEqual(avatarSources(src),[src,'https://res.cloudinary.com/test/image/upload/v12/avatar.jpg','/avatar-placeholder.svg']);
 const signed='https://res.cloudinary.com/test/image/upload/s--abc--/v12/avatar.jpg';assert.deepEqual(avatarSources(signed),[signed,'/avatar-placeholder.svg']);
 assert.deepEqual(avatarSources('https://vk.example/avatar.jpg'),['https://vk.example/avatar.jpg','/avatar-placeholder.svg']);
});

test('landscape and story crops preserve the requested aspect ratio',()=>{
 for(const [w,h] of [[1200,800],[800,1200],[1920,1080],[600,600]])for(const aspect of ['landscape','story']){
  const r=cropRect(w,h,{...defaultEdits,aspect,zoom:2,x:100,y:0});
  assert.ok(Math.abs(r.w/r.h-(aspect==='landscape'?16/9:9/16))<1e-10);
  assert.ok(r.x>=0&&r.y>=0&&r.x+r.w<=w+1e-8&&r.y+r.h<=h+1e-8);
 }
});
test('all twelve presets preserve alpha, zero intensity and valid pixel values',()=>{
 const input=[190,100,60,255,30,90,220,128,0,0,0,0,255,255,255,255];
 assert.equal(Object.keys(photoPresets).length,12);
 for(const filter of Object.keys(photoPresets)){
  const zero=new Uint8ClampedArray(input);applyPhotoPixels(zero,{...defaultEdits,filter,intensity:0});assert.deepEqual([...zero],input);
  const full=new Uint8ClampedArray(input);applyPhotoPixels(full,{...defaultEdits,filter,intensity:100});
  for(let i=3;i<full.length;i+=4)assert.equal(full[i],input[i]);
  if(filter==='original')assert.deepEqual([...full],input);
  if(filter==='mono'||filter==='noir')for(let i=0;i<full.length;i+=4){assert.equal(full[i],full[i+1]);assert.equal(full[i],full[i+2]);}
  const half=new Uint8ClampedArray(input);applyPhotoPixels(half,{...defaultEdits,filter,intensity:50});
  for(let i=0;i<half.length;i++)assert.ok(half[i]>=0&&half[i]<=255);
 }
});
