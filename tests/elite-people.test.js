import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const out=await build({entryPoints:['src/lib/elitePeople.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {sharedSports,visibleMatches}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
test('mutual match displays only genuine shared sport interests, without duplicate or invented sports',()=>{
 assert.deepEqual(sharedSports(['Бег','Теннис'],['Падел','Бег','Бег']),['Бег']);
 assert.deepEqual(sharedSports(['Бег'],['Падел']),[]);
 assert.deepEqual(sharedSports([],['Теннис']),[]);
});
test('matches use authoritative ids, exclude self and blocked profiles, do not fabricate missing identities',()=>{
 const people=['me','a','b','c','other'].map(id=>({id,name:id}));
 const user={id:'me',matchIds:['a','a','me','missing','c','b'],blockedUserIds:['b']};
 assert.deepEqual(visibleMatches(user,people).map(p=>p.id),['a','c']);
 assert.deepEqual(visibleMatches({...user,matchIds:[]},people),[]);
});
