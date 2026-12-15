import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('match navigation and celebration retain the approved wording',()=>{
 const people=read('src/components/ElitePeople.tsx'),stage=read('src/stage/StageCommunity.tsx'),legacy=read('src/App.tsx');
 assert.ok(people.includes("['matches','Совпадения',matchCount]"));
 for(const source of [legacy,stage]){
  assert.ok(source.includes('title="ВЫ НА ОДНОЙ ВОЛНЕ!"'));
  assert.ok(source.includes('subtitle="Общие интересы. Новые знакомства"'));
 }
 assert.ok(stage.includes('<Modal variant="elite"'));
 assert.ok(!stage.includes('matchLabel='));
 assert.ok(!stage.includes('СВЯЗЬ'));
});
