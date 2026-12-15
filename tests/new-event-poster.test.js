import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newEventPoster,reviewedNewEvents} from '../shared/new-event-poster.js';
test('only explicit newly reviewed local posters enter the new event import',()=>{const fresh='/catalog-photos/events/2027-01/fixture.webp';assert.equal(newEventPoster(fresh),fresh);assert.deepEqual(reviewedNewEvents([{id:'fixture',coverUrl:fresh}]),[{id:'fixture',coverUrl:fresh}]);assert.deepEqual(reviewedNewEvents([]),[]);for(const path of ['/event-posters/old.webp','/event-covers/old.png','https://sportbuddy78.pro/event-posters/old.webp','/catalog-photos/events/../old.webp','/catalog-photos/events/%2e%2e/old.webp']){assert.equal(newEventPoster(path),'');assert.throws(()=>reviewedNewEvents([{coverUrl:path}]));}});
test('isolated stage retains event card structure without importing legacy event cover glob',()=>{const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');assert.doesNotMatch(read('src/components/CityEventCardView.tsx'),/import .*EventCover/);assert.doesNotMatch(read('vite.russian-stage.config.ts'),/\['event-posters','event-covers'/);assert.match(read('src/stage/StageCityDirectory.tsx'),/newEventPoster\(item.photo\)/);assert.match(read('ops/import-russian-city-directory.mjs'),/const events=file\?/);});

test('stage feed uses only the isolated event catalogue and shared event card',()=>{const s=readFileSync(new URL('../src/stage/StageFeed.tsx',import.meta.url),'utf8');assert.match(s,/cityDirectory\.list\('event','spb'/);assert.match(s,/<StageEventCard /);assert.doesNotMatch(s,/services\/events|eventCoverPresets/);});

test('reviewed administrator uploads render in stage without becoming legacy import files',()=>{const path='/catalog-photos/asset-'+'a'.repeat(64)+'.webp';assert.equal(newEventPoster(path),path);assert.throws(()=>reviewedNewEvents([{coverUrl:path}]));});
