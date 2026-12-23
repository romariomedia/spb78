import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('migrated feed loads authorized photos near the viewport without a separate click',()=>{
 const feed=read('src/stage/StageFeed.tsx'),asset=read('src/stage/StageFeedAsset.tsx');
 assert.match(feed,/<StageFeedAsset key=\{modules.scopeKey\+':?'/);
 assert.match(asset,/if\(video\|\|requested\)return/);
 assert.match(asset,/new IntersectionObserver/);
 assert.match(asset,/entry\.isIntersecting/);
 assert.match(asset,/setRequested\(1\)/);
 assert.match(asset,/modules\.images\.read\(id,controller\.signal\)/);
 assert.match(asset,/alt="Фото публикации"/);
 assert.doesNotMatch(asset,/Показать фото/);
 assert.match(asset,/video&&!requested/);
 assert.match(asset,/Повторить загрузку/);
 assert.match(asset,/controller\.abort\(\)/);
 assert.match(asset,/URL\.revokeObjectURL/);
});
