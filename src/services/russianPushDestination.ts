// Notification payload is untrusted. No external URL, message text, or
// navigation to another account. Actual access is rechecked by the API.
export type PushDestination={eventId:string;kind:'direct_message'|'training_message'|'city_message'|'match'|'trainer_booking'|'friend_request'|'friend_accepted'|'training_new'|'training_changed'|'training_cancelled'|'event_new'|'event_changed'|'event_cancelled'|'box_reward';id:string;notificationId?:string};
const id=(v:unknown,max=180):v is string=>typeof v==='string'&&v.length<=max&&/^[A-Za-z0-9_-]+$/.test(v);
export function russianPushDestination(data:unknown,uid:string):PushDestination|null{
 if(!uid||!data||typeof data!=='object'||Array.isArray(data))return null;
 const x=data as Record<string,unknown>;if(x.recipient!==uid||!id(x.eventId))return null;
 const kind=x.kind;let target:unknown;
 switch(kind){
 case 'direct_message':target=x.chatId;if(typeof target!=='string'||!/^direct_[a-f0-9]{64}$/.test(target))return null;break;
 case 'training_changed':case 'training_cancelled':case 'training_new':case 'training_message':target=x.trainingId;break;
 case 'event_changed':case 'event_cancelled':case 'event_new':target=x.catalogId;break;
 case 'city_message':target=x.meetingId;break;
 case 'friend_request':case 'friend_accepted':case 'match':target=x.notificationId;break;
 case 'trainer_booking':target=x.bookingEventId;break;
 case 'box_reward':{
  const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
  if(!uuid(x.rewardId)||typeof x.notificationId!=='string'||!x.notificationId.startsWith('boxn_')||!uuid(x.notificationId.slice(5))||x.eventId!==x.notificationId)return null;
  return {eventId:x.eventId,kind,id:x.rewardId,notificationId:x.notificationId};
 }
 default:return null;
 }
 if(!id(target))return null;
 return {eventId:x.eventId,kind,id:target};
}
