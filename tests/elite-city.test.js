import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
async function bundle(entry,plugins=[]){const out=await build({entryPoints:[entry],bundle:true,write:false,format:'esm',platform:'node',plugins});return import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));}
const {CITY_CATEGORIES,citySearchResults,matchesCityQuery,normalizeCityQuery,isCityCategoryAvailable,venueCityEntry}=await bundle('src/lib/cityCatalog.ts');
test('six approved city categories; recovery, leisure and rinks respect existing feature flag',()=>{
 assert.deepEqual(CITY_CATEGORIES.map(c=>c.id),['places','trainers','recovery','leisure','rinks','events']);
 assert.deepEqual(CITY_CATEGORIES.filter(c=>isCityCategoryAvailable(c.id,false)).map(c=>c.id),['places','trainers','events']);
});
test('city search normalizes Cyrillic, hyphens and ordering and respects category filtering',()=>{
 assert.equal(normalizeCityQuery('  ЛЁД — Каток! '),'лед каток');
 assert.equal(matchesCityQuery('Парк 300-летия Санкт-Петербурга','ПЕТЕРБУРГА парк'),true);
 const rows=[venueCityEntry({id:'one',name:'Парк 300-летия',address:'Приморский район',sports:['Бег','Футбол']}),{id:'two',category:'rinks',title:'Каток в парке',subtitle:'Приморский район',keywords:'лёд'}];
 assert.equal(citySearchResults(rows,'ПАРК приморский','places')[0].id,'one');
 assert.equal(citySearchResults(rows,'лед','rinks')[0].id,'two');assert.equal(citySearchResults(rows,'лед','places').length,0);
});
const stubPlugin={name:'city-services-fixtures',setup(b){
 b.onResolve({filter:/^\.(\/venues|\/leisure|\/massage|\/sportIdVerification|\/events)$/},args=>({path:args.path,namespace:'city-fixture'}));
 b.onLoad({filter:/.*/,namespace:'city-fixture'},args=>({contents:({
  './venues':'export const refreshVenues=()=>globalThis.__cityFixtures.venues();',
  './leisure':'export const listLeisureDestinations=()=>globalThis.__cityFixtures.leisure();',
  './massage':'export const loadMassage=(signal)=>globalThis.__cityFixtures.massage(signal);',
  './sportIdVerification':'export const loadPersonalTrainers=(cursor)=>globalThis.__cityFixtures.trainers(cursor);',
  './events':"export const refreshEvents=()=>globalThis.__cityFixtures.events();export const filterUpcomingCityEvents=(items)=>items.filter(x=>x.status==='published');"
 })[args.path],loader:'js'}));
}};
const {loadCityIndex}=await bundle('src/services/citySearch.ts',[stubPlugin]);
function fixtures(){return {venues:async()=>[{id:'v',name:'Арена',sports:['Футбол'],address:'Петербург'},{id:'hidden',name:'Скрытая',sports:[],isPublished:false}],events:async()=>[{id:'e',title:'Матч',status:'published',sport:'Хоккей'},{id:'draft',title:'Черновик',status:'draft'}],trainers:async cursor=>({trainers:[{id:'t',name:'Тренер',personalTrainer:{sports:['Бег']}}],nextCursor:cursor?null:'next'}),leisure:async()=>({destinations:[{id:'p',name:'Парк',format:'Прогулка',isPublished:true},{id:'r',name:'Каток',category:'rink',format:'Коньки'}]}),massage:async()=>[{id:'m',name:'Массаж',address:'Центр',services:'Спортивный массаж',isPublished:true}]};}
test('real source adapters preserve category IDs, publication filtering and trainer deduplication',async()=>{
 globalThis.__cityFixtures=fixtures();const index=await loadCityIndex(true);
 assert.deepEqual(index.entries.map(x=>x.category+':'+x.id).sort(),['events:e','leisure:p','places:v','recovery:m','rinks:r','trainers:t']);assert.deepEqual(index.issues,[]);
});
test('unavailable sections preserve real results in other categories; disabled flag skips protected catalog reads',async()=>{
 const f=fixtures();f.massage=async()=>{throw Error('down')};globalThis.__cityFixtures=f;let index=await loadCityIndex(true);assert.ok(index.issues.includes('recovery'));assert.ok(index.entries.some(x=>x.id==='v'));
 f.leisure=async()=>{throw Error('must not call')};index=await loadCityIndex(false);assert.deepEqual(index.issues,[]);assert.ok(index.entries.every(x=>['places','trainers','events'].includes(x.category)));
});
test('aborted slow catalog reports partial results instead of hanging',async()=>{
 const f=fixtures();f.massage=()=>new Promise(()=>{});globalThis.__cityFixtures=f;const c=new AbortController();setTimeout(()=>c.abort(),15);const index=await loadCityIndex(true,c.signal);assert.ok(index.issues.includes('recovery'));assert.ok(index.entries.some(x=>x.id==='v'));
});
