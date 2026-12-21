export function parseBoxGoals(days:unknown,goals:unknown){
 if(typeof days!=='number'||!Number.isInteger(days)||days<3||days>365||!Array.isArray(goals)||goals.length!==3||!goals.every(Number.isInteger)||goals[0]<1||goals[0]>=goals[1]||goals[1]>=goals[2]||goals[2]>days)throw Error('Проверьте срок Premium и три возрастающие цели BOX.');
 return {trialDays:days,goals:goals as number[]};
}
export function daysLabel(n:number){
 return n+' '+(n%100>=11&&n%100<=14?'дней':n%10===1?'день':n%10>=2&&n%10<=4?'дня':'дней');
}
