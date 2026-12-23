import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const require=createRequire(import.meta.url);
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Afisha exposes distinct readable card structure, metadata and real actions',async()=>{
 const result=await build({entryPoints:['src/components/CityEventCardView.tsx'],bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',external:['react','react/jsx-runtime','lucide-react']});
 const m={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(require,m,m.exports);
 const markup=renderToStaticMarkup(createElement(m.exports.CityEventCardView,{event:{title:'СКА — Спартак',description:'Матч регулярного сезона.',league:'КХЛ',locationName:'СКА Арена'},whenLabel:'06.01.2027 · 17:00 МСК',ticketUrl:'https://example.test/tickets',onAttend:()=>{},count:0}));
 for(const label of ['sb-city-event-card','sb-city-event-info','sb-city-event-date','sb-city-event-actions','06.01.2027','СКА Арена','Билеты','https://example.test/tickets'])assert.ok(markup.includes(label),label);
});
test('migrated catalog styles explicitly cover card grids, contacts, fallback and tap targets',()=>{
 const css=read('src/stage/stageCityCatalog.css');
 for(const selector of ['.sb-recovery-grid','.sb-city-list-body','.sb-city-price','.sb-city-event-fallback','.sb-city-event-actions','.sb-recovery-detail .sb-catalog-gallery','.sb-recovery-catalog .sb-catalog-contact'])assert.ok(css.includes(selector),selector);
 assert.match(css,/min-height:46px/);
 const stage=read('src/stage/StageCityDirectory.tsx');
 assert.match(stage,/import ['"]\.\/stageCityCatalog\.css/);
 assert.match(stage,/attempt>=2/);
 assert.match(stage,/onError=\{\(\)=>setError\(true\)\}/);
 const recovery=read('src/components/MassageSectionView.tsx');
 assert.match(recovery,/Тематическое фото/);
 assert.match(recovery,/CatalogContacts phone=\{item.phone\}/);
 assert.match(recovery,/CatalogDescription title="О месте"/);
 assert.match(recovery,/Имеются противопоказания/);
});
