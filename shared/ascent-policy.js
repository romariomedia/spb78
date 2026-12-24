// Lifetime progression is separate from rolling medal cycles and paid BOX.
export const ASCENT_TRAINING_THRESHOLDS=Object.freeze([0,1,2,3,5,7,9,11,14,17,20,23,26,29,32,36,40,44,48,52,56,60,65,70,75,80,85,90,95,100]);
export const ASCENT_WORKOUTS=ASCENT_TRAINING_THRESHOLDS;
export const ASCENT_MEDALS_PER_LEVEL=7;
export const ASCENT_MAX_LEVEL=ASCENT_TRAINING_THRESHOLDS.length;
export const ASCENT_PREMIUM_DAYS=100;
export const ASCENT_LEVELS=Object.freeze(ASCENT_TRAINING_THRESHOLDS.map((workouts,i)=>Object.freeze({level:i+1,medals:i*ASCENT_MEDALS_PER_LEVEL,workouts})));
export const ASCENT_TARGET=ASCENT_LEVELS[ASCENT_MAX_LEVEL-1];
export function ascentRequirement(level){
 if(!Number.isInteger(level)||level<1||level>ASCENT_MAX_LEVEL)throw Error('ASCENT_INVALID_LEVEL');
 const {medals,workouts}=ASCENT_LEVELS[level-1];return {medals,workouts};
}
export function ascentLevel(medals,workouts){
 if(!Number.isSafeInteger(medals)||medals<0||!Number.isSafeInteger(workouts)||workouts<0)throw Error('ASCENT_INVALID_TOTALS');
 let level=1;
 for(const row of ASCENT_LEVELS){if(medals<row.medals||workouts<row.workouts)break;level=row.level;}
 return level;
}
