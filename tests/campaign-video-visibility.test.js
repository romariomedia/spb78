import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const out=await build({entryPoints:['src/stage/campaignVideoVisibility.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {chooseVisibleCampaignVideo}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
test('one visible active advertising video, stable selection, hidden and expired exclusion',()=>{
 const rows=[{id:'a',ratio:.7,endsAt:200},{id:'b',ratio:.9,endsAt:200},{id:'c',ratio:1,endsAt:100}];
 assert.equal(chooseVisibleCampaignVideo(rows,null,100),'b');
 assert.equal(chooseVisibleCampaignVideo(rows,'a',100),'a');
 assert.equal(chooseVisibleCampaignVideo(rows,'a',100,false),null);
 assert.equal(chooseVisibleCampaignVideo(rows,'b',200),null);
 assert.equal(chooseVisibleCampaignVideo([{id:'a',ratio:.59,endsAt:200}],null,100),null);
});
