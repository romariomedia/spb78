// Shared criteria for server and client. Gold uses a rolling calendar window.
export const MEDAL_POLICY=Object.freeze({
 bronze:Object.freeze({loginDays:7,workouts:0,rewardDays:5,windowDays:null}),
 silver:Object.freeze({loginDays:7,workouts:3,rewardDays:7,windowDays:null}),
 gold:Object.freeze({loginDays:25,workouts:14,rewardDays:30,windowDays:30})
});
export const shiftMedalDay=(day,offset)=>new Date(Date.parse(day+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
export const goldWindowStart=today=>shiftMedalDay(today,1-MEDAL_POLICY.gold.windowDays);
