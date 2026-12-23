import {build} from 'esbuild';
import assert from 'node:assert/strict';
import test from 'node:test';
const {outputFiles}=await build({entryPoints:['src/stage/stageStreetPolicy.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {streetMapPolicy}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
test('production city and training maps show streets immediately unless user opted out',()=>{
 assert.deepEqual(streetMapPolicy('migrated-production',true,false),{production:true,isolated:false,initialEnabled:true});
 assert.equal(streetMapPolicy('migrated-production',false,true).initialEnabled,false);
});
test('private stage requires consent and isolated Android does not enable external maps',()=>{
 assert.equal(streetMapPolicy('',true,false).initialEnabled,false);
 for(const scope of ['migration-android-vpn','migration-android-offline']){
  assert.deepEqual(streetMapPolicy(scope,false,false),{production:false,isolated:true,initialEnabled:false});
  assert.equal(streetMapPolicy(scope,true,true).initialEnabled,false);
 }
});
