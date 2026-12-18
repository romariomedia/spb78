/** Original SportBuddy78 short sports-award score. All times are relative to the
 * confirmed award, not the network request. No audio files, downloads or music samples. */
export const BOX_CEREMONY = Object.freeze({podium:1650,opening:3500,reveal:5600,end:7300});
type Cue = Readonly<{at:number;duration:number;frequency:number;endFrequency?:number;level:number;wave:OscillatorType}>;
const cue=(at:number,duration:number,frequency:number,level:number,wave:OscillatorType='sine',endFrequency?:number):Cue=>({at,duration,frequency,level,wave,endFrequency});
export const BOX_SCORE: readonly Cue[] = Object.freeze([
 // Low stadium pulse, then ascending metallic synth accents.
 cue(80,320,84,.34,'sine',46),cue(810,300,88,.23,'sine',48),
 cue(1500,440,110,.25,'sine',55),cue(1720,480,220,.13,'triangle'),
 cue(2070,310,277.18,.11,'triangle'),cue(2450,380,329.63,.12,'triangle'),
 cue(2950,430,440,.12,'triangle'),cue(3420,650,110,.25,'sine',49),
 // Opening: a restrained rising sweep with two clear anticipation accents.
 cue(3650,1550,165,.13,'triangle',440),cue(4080,260,660,.09,'sine'),
 cue(4750,380,880,.09,'sine'),cue(5370,520,98,.32,'sine',45),
 // Original short victory signature in A major, no pre-existing recording.
 cue(5600,650,440,.19,'triangle'),cue(5600,850,220,.18,'sine'),
 cue(5870,600,554.37,.15,'triangle'),cue(6120,650,659.25,.17,'triangle'),
 cue(6430,800,880,.13,'triangle'),cue(6430,760,554.37,.11,'sine'),
 cue(6430,760,440,.10,'sine'),cue(6430,760,220,.12,'sine')
]);
export type BoxCeremonySound = {ready:Promise<boolean>;stop:()=>void};

/** Called only from an explicit tap on the sound button. Schedules future cues
 * against the actual ceremony clock; already missed cues never replay. */
export function createBoxCeremonySound(elapsed:()=>number):BoxCeremonySound|null {
 if(typeof window==='undefined'||typeof window.AudioContext!=='function')return null;
 let context:AudioContext;
 try{context=new window.AudioContext();}catch{return null;}
 let stopped=false;
 const stop=()=>{if(stopped)return;stopped=true;void context.close().catch(()=>{});};
 const ready=(async()=>{
  try{
   await context.resume();
   if(stopped||context.state!=='running'){stop();return false;}
   const offset=Math.max(0,elapsed());
   if(!Number.isFinite(offset)||offset>=BOX_CEREMONY.end){stop();return false;}
   const master=context.createGain();master.gain.value=.18;master.connect(context.destination);
   const compressor=context.createDynamicsCompressor();compressor.threshold.value=-16;compressor.ratio.value=5;compressor.connect(master);
   const origin=context.currentTime+.035;
   for(const event of BOX_SCORE){
    if(event.at<offset)continue;
    const start=origin+(event.at-offset)/1000,end=start+event.duration/1000;
    const osc=context.createOscillator(),gain=context.createGain();
    osc.type=event.wave;osc.frequency.setValueAtTime(event.frequency,start);
    if(event.endFrequency)osc.frequency.exponentialRampToValueAtTime(event.endFrequency,end);
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(event.level,start+Math.min(.025,event.duration/4000));
    gain.gain.exponentialRampToValueAtTime(.0001,end);
    osc.connect(gain);gain.connect(compressor);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
    osc.start(start);osc.stop(end+.008);
   }
   return true;
  }catch{stop();return false;}
 })();
 return {ready,stop};
}
