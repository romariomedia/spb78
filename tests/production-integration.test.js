import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
test('release candidate keeps both the live running API and new private GPS API',()=>{
 const app=read('server/app.js'),gate=read('server/legal-acceptance-gate.js');
 assert.match(app,/'running'/);assert.match(app,/'personal-runs'/);
 assert.match(gate,/name==='running'/);assert.match(gate,/name==='personal-runs'/);
 const indexes=JSON.parse(read('firestore.indexes.json'));
 assert.ok(indexes.indexes.some(i=>i.collectionGroup==='runningResults'&&i.fields.some(f=>f.fieldPath==='endedAt')));
 assert.ok(indexes.indexes.some(i=>i.collectionGroup==='runningBest'));
 assert.ok(indexes.fieldOverrides.some(i=>i.collectionGroup==='runTraceChunks'&&i.fieldPath==='payload'));
});
test('Elite activity keeps old history accessible without merging incompatible GPS formats',()=>{
 const app=read('src/App.tsx');
 assert.match(app,/Прежние пробежки и маршруты/);
 assert.match(app,/<RunningPanel[^>]+initialOpen/);
 assert.match(app,/<RunPanel[^>]+initialActivity=/);
 assert.match(app,/legacyRunOpen&&currentUser&&!runView/);
});
test('native registrations preserve both recorder generations',()=>{
 const manifest=read('android/app/src/main/AndroidManifest.xml'),main=read('android/app/src/main/java/ru/sportbuddy/mobile/MainActivity.java');
 for(const name of ['RunGpsService','RunningService'])assert.ok(manifest.includes('.'+name));
 for(const name of ['RunGpsPlugin','RunningRecorderPlugin'])assert.ok(main.includes('registerPlugin('+name+'.class)'));
});

test('production dashboard order remains available as optional quick links on Elite Home',()=>{
 const app=read('src/App.tsx'),dashboard=read('src/components/DashboardSections.tsx');
 assert.match(app,/Мой порядок быстрых переходов/);
 assert.match(app,/<DashboardSections key=\{currentUser.id\}/);
 assert.match(dashboard,/sb78-home-order-v1/);
});
