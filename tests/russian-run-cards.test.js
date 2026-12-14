import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {access} from 'node:fs/promises';
const bundle=await build({stdin:{contents:"export * from './src/services/russianRunCards.ts';export * from './src/lib/runCard.ts';",resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node',define:{'import.meta.env':'{}'}});
const {createRussianRunCardClient,runCardScene,runCardStatus}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const uid='runner',key='supabase:'+uid;
const points=[{lat:59.94,lng:30.3,accuracy:3,at:1000,segment:1},{lat:59.9401,lng:30.3,accuracy:3,at:5000,segment:1}];
const run={id:'run-a',endedAt:5000,meters:11,durationMs:4000,early:true,points,courseId:'park-300'};
const png=()=>new Blob(['fixture'],{type:'image/png'});
function fixture(){
 const store=new Map([['sb78_personal_runs_v1:'+key,JSON.stringify([run])],['sb78_personal_runs_v1:'+uid,JSON.stringify([{...run,id:'legacy'}])]]);
 globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 let current={uid,sessionId:'one'};const calls=[];
 const api=createRussianRunCardClient({session:async()=>current,loadTrack:async()=>{throw Error('Not found');},render:async(...args)=>{calls.push(args);return png();}});
 return {api,calls,change:v=>{current=v;}};
}
test('scene uses only known bundled route artwork and does not invent a Primorsky photo',async()=>{
 for(const courseId of ['park-300','neva-embankments','primorsky-victory','__proto__',undefined]){
  const scene=runCardScene({courseId});await access('public'+scene.src);assert.match(scene.caption,/ИЛЛЮСТРАЦИЯ/);
 }
 assert.equal(runCardScene({courseId:'primorsky-victory'}).src,'/elite/city-hero.webp');
 assert.equal(runCardStatus(run),'ЗАВЕРШЕНО ДОСРОЧНО');
 assert.equal(runCardStatus({...run,early:false,rankingEligible:true,courseStatus:'passed',courseElapsedMs:4000}),'ЛИЧНЫЙ РЕЗУЛЬТАТ');
 assert.equal(runCardStatus({...run,early:false,serverSaved:true,rankingEligible:true,courseStatus:'passed',courseElapsedMs:4000}),'РЕЗУЛЬТАТ В РЕЙТИНГЕ');
});
test('owned result can export photo or transparent PNG; no legacy storage fallback',async()=>{
 const f=fixture();const photo=new File(['fixture'],'photo.jpg',{type:'image/jpeg'});
 await f.api.preview(uid,run.id,{background:'photo',photo,format:'story'});
 assert.equal(f.calls[0][0].id,run.id);assert.equal(f.calls[0][2],photo);assert.equal(f.calls[0][3],'story');
 assert.equal((await f.api.exportFile(uid)).name,'SB78-run-run-a.png');
 await f.api.preview(uid,run.id,{background:'transparent'});
 assert.equal(f.calls[1][1],'transparent');
 await assert.rejects(f.api.preview(uid,'legacy',{background:'city'}),/Not found/);
 await assert.rejects(f.api.exportFile(uid),/Сначала/);
});
test('exact map requires separate consent and logout invalidates PNG export',async()=>{
 const f=fixture();
 await assert.rejects(f.api.preview(uid,run.id,{background:'map'}),/Подтвердите/);
 assert.equal(f.calls.length,0);
 await f.api.preview(uid,run.id,{background:'map',mapConsent:true});
 f.change({uid,sessionId:'two'});
 await assert.rejects(f.api.exportFile(uid),/Аккаунт изменился/);
 f.api.invalidate();await assert.rejects(f.api.exportFile(uid),/Сначала/);
});
test('remote full track is owner scoped and late generation is discarded',async()=>{
 fixture();let current={uid,sessionId:'one'},resolve;
 const pending=new Promise(r=>{resolve=r;});
 const api=createRussianRunCardClient({session:async()=>current,loadTrack:async(subject,id)=>{assert.equal(subject,uid);assert.equal(id,'remote');return pending;},render:async()=>{throw Error('Must not render stale');}});
 const request=api.preview(uid,'remote',{background:'trace'});
 await new Promise(r=>setImmediate(r));current={uid:'other',sessionId:'two'};
 resolve({...run,id:'remote'});await assert.rejects(request,/Аккаунт изменился/);
});
