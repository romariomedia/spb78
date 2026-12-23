import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

const require=createRequire(import.meta.url);
async function render(mode,native,variant){
 const result=await build({entryPoints:['src/components/WebAndroidDownload.tsx'],bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',external:['react','react/jsx-runtime','lucide-react'],define:{'import.meta.env.MODE':JSON.stringify(mode)},plugins:[{name:'platform-fixture',setup(b){b.onResolve({filter:/^@capacitor\/core$/},()=>({path:'fixture',namespace:'platform'}));b.onLoad({filter:/.*/,namespace:'platform'},()=>({contents:`export const Capacitor={isNativePlatform:()=>${native}}`}));}}]});
 const m={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(require,m,m.exports);
 return renderToStaticMarkup(createElement(m.exports.WebAndroidDownload,{variant}));
}
test('public website advertises the same stable APK download before and after login',async()=>{
 for(const variant of ['entry','profile']){
  const html=await render('migrated-production',false,variant);
  assert.match(html,/href="\/downloads\/sportbuddy78\.apk"/);
  assert.match(html,/download="sportbuddy78\.apk"/);
  assert.match(html,/Скачать приложение/);
  assert.match(html,/Android/);
 }
});
test('APK, migration builds and isolated stage never show a download CTA',async()=>{
 for(const variant of ['entry','profile']){
  assert.equal(await render('migrated-production',true,variant),'');
  assert.equal(await render('production',false,variant),'');
  assert.equal(await render('migration-android-test',true,variant),'');
 }
});
