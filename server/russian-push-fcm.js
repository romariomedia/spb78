import {MATCH_NOTIFICATION_COPY} from '../shared/meeting-safety.js';
import {createHash} from 'node:crypto';
// The caller supplies an explicitly configured Firebase Messaging instance.
// No Firebase Auth, Firestore, or default application initialization is used.
const invalid=new Set(['messaging/registration-token-not-registered','messaging/invalid-registration-token']);
export function createRussianFcmDelivery({devices,messaging,now=Date.now}){
 if(!devices||typeof messaging?.sendEachForMulticast!=='function')throw Error('Explicit FCM transport required');
 const partial=new Map(),ttl=86400000,maxEvents=512;
 const hash=token=>createHash('sha256').update(token).digest('hex');
 return async function deliver(event){
  const at=now(),key=JSON.stringify([event.recipientUserId,event.eventId]);
  for(const [k,v] of partial)if(v.until<=at)partial.delete(k);
  const durable=typeof event.recordAccepted==='function';
  const seen=durable?{until:at+ttl,sent:new Set(event.acceptedHashes??[])}:partial.get(key)??{until:at+ttl,sent:new Set()};
  const entries=(await devices.tokens(event.recipientUserId,{includeGeneration:true})).filter(d=>(d.platform==='android'||d.platform==='web')&&!seen.sent.has(hash(d.token)));
  if(!entries.length){partial.delete(key);return {delivered:seen.sent.size};}
  if(!durable&&!partial.has(key)){if(partial.size>=maxEvents)partial.delete(partial.keys().next().value);partial.set(key,seen);}
  const friend=event.kind==='friend_request'||event.kind==='friend_accepted';
  const cityEvent=['event_new','event_changed','event_cancelled'].includes(event.kind);
  const change=event.kind==='training_changed'||event.kind==='training_cancelled';
  const box=event.kind==='box_reward';
  const kind=box?'box_reward':cityEvent||friend||change||event.kind==='training_new'?event.kind:event.kind==='trainer_booking'?'trainer_booking':event.kind==='match'?'match':event.kind==='city_message'?'city_message':event.kind==='training_message'?'training_message':'direct_message';
  const bookingMessages={pending:'Новая заявка на персональную тренировку',accepted:'Заявка на тренировку подтверждена',rejected:'Заявка на тренировку отклонена',cancelled:'Заявка на тренировку отменена'};
  if(cityEvent&&(typeof event.catalogId!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(event.catalogId)||!Number.isFinite(event.ttlMs)||event.ttlMs<=0||event.ttlMs>(kind==='event_cancelled'?86400000:3600000)))throw Error('Invalid city event push');
  if(change&&(typeof event.trainingId!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(event.trainingId)||!Number.isFinite(event.ttlMs)||event.ttlMs<=0||event.ttlMs>(kind==='training_cancelled'?86400000:3600000)))throw Error('Invalid training change push event');
  if(kind==='training_new'&&(typeof event.trainingId!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(event.trainingId)||!Number.isFinite(event.ttlMs)||event.ttlMs<=0||event.ttlMs>3600000))throw Error('Invalid training discovery push event');
  if(friend&&(typeof event.notificationId!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(event.notificationId)))throw Error('Invalid friend push event');
  if(kind==='trainer_booking'&&(!Object.hasOwn(bookingMessages,event.bookingStatus)||typeof event.bookingEventId!=='string'||!event.bookingEventId))throw Error('Invalid booking push event');
  if(kind==='city_message'&&(typeof event.meetingId!=='string'||!event.meetingId||typeof event.messageId!=='string'||!event.messageId))throw Error('Invalid city push event');
  if(kind==='training_message'&&(typeof event.trainingId!=='string'||!event.trainingId||typeof event.messageId!=='string'||!event.messageId))throw Error('Invalid training push event');
  if(box&&(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(event.rewardId)||!/^boxn_[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(event.notificationId)||!['expiring','support_answered','received'].includes(event.rewardKind)))throw Error('Invalid BOX push event');
  const requestedTtl=cityEvent||change||kind==='training_new'?event.ttlMs:86400000;
  const ttlMs=event.remainingTtlMs===undefined?requestedTtl:Math.max(0,Math.min(requestedTtl,event.remainingTtlMs));
  if(!Number.isFinite(ttlMs)||ttlMs<=0)return {delivered:seen.sent.size};
  const result=await messaging.sendEachForMulticast({
   tokens:entries.map(d=>d.token),
   notification:{title:'SportBuddy78',body:box?(event.rewardKind==='expiring'?'Скоро истекает срок получения подарка BOX':'Есть обновление по вашей награде BOX'):kind==='event_changed'?'Изменилось спортивное событие':kind==='event_cancelled'?'Спортивное событие отменено':cityEvent?'Новое спортивное событие':kind==='training_changed'?'Изменилась тренировка':kind==='training_cancelled'?'Тренировка отменена':kind==='training_new'?'Новая тренировка рядом':kind==='trainer_booking'?bookingMessages[event.bookingStatus]:kind==='friend_request'?'Новая заявка в друзья':kind==='friend_accepted'?'Заявка в друзья принята':kind==='match'?MATCH_NOTIFICATION_COPY:(kind==='city_message'||kind==='training_message')?'Новое сообщение в группе':'Новое сообщение'},
   data:{eventId:String(event.eventId),recipient:String(event.recipientUserId),kind,...(box?{rewardId:event.rewardId,notificationId:event.notificationId}:cityEvent?{catalogId:event.catalogId}:change||kind==='training_new'?{trainingId:event.trainingId}:kind==='trainer_booking'?{bookingEventId:String(event.bookingEventId),bookingStatus:event.bookingStatus}:(kind==='match'||friend)?{notificationId:String(event.notificationId)}:kind==='city_message'?{meetingId:event.meetingId,messageId:event.messageId}:kind==='training_message'?{trainingId:event.trainingId,messageId:event.messageId}:{messageId:String(event.messageId),...(typeof event.chatId==='string'&&/^direct_[a-f0-9]{64}$/.test(event.chatId)?{chatId:event.chatId}:{})})},
   android:{collapseKey:kind,ttl:ttlMs,notification:{tag:String(event.eventId),icon:'ic_stat_sportbuddy',channelId:'sportbuddy',visibility:'private'}},
   webpush:{headers:{TTL:String(Math.floor(ttlMs/1000))},notification:{tag:String(event.eventId),icon:'https://sportbuddy78.pro/notification-brand-v1.png',badge:'https://sportbuddy78.pro/notification-badge-v1.png'}}
  });
  if(!Array.isArray(result.responses)||result.responses.length!==entries.length)throw Error('FCM delivery incomplete');
  const confirmed=[];
  for(let i=0;i<result.responses.length;i++)if(result.responses[i].success===true)confirmed.push(hash(entries[i].token));
  if(durable&&confirmed.length)await event.recordAccepted(confirmed);
  for(const h of confirmed)seen.sent.add(h);
  let retry=false;
  for(let i=0;i<result.responses.length;i++){
   const response=result.responses[i];
   if(response.success)continue;
   if(invalid.has(response.error?.code)){
    const d=entries[i];if(typeof devices.revokeIfCurrent==='function'&&d.generation)await devices.revokeIfCurrent(event.recipientUserId,{token:d.token,generation:d.generation});
    else await devices.revoke(event.recipientUserId,{token:d.token});
   }
   else retry=true;
  }
  if(retry)throw Error('FCM delivery incomplete');
  partial.delete(key);return {delivered:seen.sent.size};
 };
}
