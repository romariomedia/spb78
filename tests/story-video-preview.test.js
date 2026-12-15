import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const r=await build({entryPoints:['src/services/storyVideoPreview.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {validateStoryVideo}=await import('data:text/javascript;base64,'+Buffer.from(r.outputFiles[0].text).toString('base64'));
test('story video preview accepts supported portrait and landscape clips',()=>{
 for(const [w,h] of [[720,1280],[1080,1920],[1920,1080],[640,360]])assert.equal(validateStoryVideo(30,w,h),'');
});
test('story video preview rejects overlong, invalid and oversized clips',()=>{
 for(const [d,w,h] of [[30.01,720,1280],[0,720,1280],[Infinity,720,1280],[NaN,720,1280],[10,0,1280],[10,3840,2160],[10,1920,1920]])assert.notEqual(validateStoryVideo(d,w,h),'');
});
