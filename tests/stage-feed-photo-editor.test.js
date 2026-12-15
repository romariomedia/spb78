import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('stage feed composer uses local editor and invalidates cached upload after edits',()=>{
 const s=readFileSync(new URL('../src/components/FeedComposerView.tsx',import.meta.url),'utf8');
 assert.match(s,/stage&&file.type.startsWith\('image\/'\)/);
 assert.match(s,/<PhotoEditor /);
 assert.match(s,/onSave=\{f=>\{uploaded.current=null;setFile\(f\)/);
 assert.match(s,/lock.current\|\|editing\|\|!consent/);
});
