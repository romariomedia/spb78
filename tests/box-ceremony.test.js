import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
const source=readFileSync(new URL('../src/lib/boxCeremonyAudio.ts',import.meta.url),'utf8');
const code=transformSync(source,{loader:'ts',format:'esm',target:'es2020'}).code;
const {BOX_CEREMONY,BOX_SCORE,createBoxCeremonySound}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));

test('BOX cinematic timeline and original score are bounded and synchronized',()=>{
 assert.ok(BOX_CEREMONY.podium<BOX_CEREMONY.opening&&BOX_CEREMONY.opening<BOX_CEREMONY.reveal&&BOX_CEREMONY.reveal<BOX_CEREMONY.end);
 assert.ok(BOX_CEREMONY.end<=8000);
 assert.ok(BOX_SCORE.some(c=>c.at===BOX_CEREMONY.reveal));
 for(const cue of BOX_SCORE){assert.ok(cue.at>=0&&cue.at+cue.duration<=BOX_CEREMONY.end);assert.ok(cue.duration>0&&cue.frequency>0&&cue.level>0&&cue.level<=.35);}
});
function fixture(deferred=false){
 const instances=[];
 const parameter=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}});
 class FakeAudioContext{
  constructor(){this.state='suspended';this.currentTime=10;this.destination={};this.scheduled=[];this.closeCount=0;instances.push(this);}
  resume(){if(deferred)return new Promise(resolve=>{this.finish=()=>{this.state='running';resolve();};});this.state='running';return Promise.resolve();}
  close(){this.state='closed';this.closeCount++;return Promise.resolve();}
  createGain(){return {gain:parameter(),connect(){},disconnect(){}};}
  createDynamicsCompressor(){return {threshold:parameter(),ratio:parameter(),connect(){}};}
  createOscillator(){return {frequency:parameter(),connect(){},disconnect(){},start:t=>this.scheduled.push(t),stop(){}};}
 }
 return {FakeAudioContext,instances};
}
test('sound starts only on opt-in, skips elapsed cues, and repeated stop is safe',async()=>{
 const original=globalThis.window;
 const f=fixture();globalThis.window={AudioContext:f.FakeAudioContext};
 try{
  assert.equal(f.instances.length,0);
  const handle=createBoxCeremonySound(()=>4000);
  assert.ok(handle);
  assert.equal(await handle.ready,true);
  const context=f.instances[0];
  assert.equal(context.scheduled.length,BOX_SCORE.filter(c=>c.at>=4000).length);
  assert.ok(context.scheduled.every(t=>t>=10));
  handle.stop();handle.stop();assert.equal(context.state,'closed');assert.equal(context.closeCount,1);
 }finally{if(original===undefined)delete globalThis.window;else globalThis.window=original;}
});
test('closing or skipping while sound is being unlocked never schedules cues',async()=>{
 const original=globalThis.window;const f=fixture(true);globalThis.window={AudioContext:f.FakeAudioContext};
 try{const handle=createBoxCeremonySound(()=>0);const context=f.instances[0];handle.stop();context.finish();assert.equal(await handle.ready,false);assert.equal(context.scheduled.length,0);assert.equal(context.closeCount,1);}
 finally{if(original===undefined)delete globalThis.window;else globalThis.window=original;}
});
test('unsupported sound is nonblocking',()=>{const original=globalThis.window;globalThis.window={};try{assert.equal(createBoxCeremonySound(()=>0),null);}finally{if(original===undefined)delete globalThis.window;else globalThis.window=original;}});
