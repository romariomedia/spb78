import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/components/welcomeGuideContent.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {guideChapters}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('guide keeps existing chapter entry points and concise three-step explanations',()=>{
 const chapters=guideChapters(Date.parse('2026-10-08T12:00:00Z'));
 assert.deepEqual(chapters.map(s=>s.id),['start','discover','trainings','run','bike','leisure','venues','events','chats','feed','profile','rewards']);
 for(const slide of chapters){
  assert.equal(slide.points.length,3);
  assert.ok(slide.lead&&slide.tip&&slide.path);
  assert.ok(slide.lead.length <= 90);
  for(const [title,detail] of slide.points){
   assert.ok(title.length <= 30);
   assert.ok(detail.length <= 90, slide.id+': '+detail);
  }
 }
});
test('guide switches beta wording at Moscow midnight and never promises beta BOX',()=>{
 const before=guideChapters(Date.parse('2026-12-31T20:59:59Z'));
 const after=guideChapters(Date.parse('2026-12-31T21:00:00Z'));
 assert.match(before.at(-1).points[2][1],/Во время беты BOX не выдаются/);
 assert.match(before.at(-1).points[1][1],/уже сейчас/);
 assert.match(after.at(-1).lead,/действующим сроком/);
 assert.doesNotMatch(JSON.stringify(after),/Premium открыт бесплатно/);
 assert.match(after[1].tip,/Free действует лимит совпадений/);
});

test('guide explains both GPS activities, route privacy, and actual current navigation',()=>{
 const chapters=guideChapters();
 const run=chapters.find(x=>x.id==='run'),bike=chapters.find(x=>x.id==='bike');
 assert.match(run.path,/Активность/);assert.match(JSON.stringify(run),/Неоновый GPS-маршрут/);
 assert.match(JSON.stringify(run),/Синхронизация с аккаунтом — по твоему выбору/);
 assert.match(JSON.stringify(bike),/Отдельная велоистория/);
 assert.match(chapters.find(x=>x.id==='feed').path,/Главная → Лента/);
 assert.match(chapters.at(-1).tip,/не начисляют медали/);
});
