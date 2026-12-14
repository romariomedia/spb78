// The caller supplies an explicitly configured Firebase Messaging instance.
// No Firebase Auth, Firestore, or default application initialization is used.
const invalid=new Set(['messaging/registration-token-not-registered','messaging/invalid-registration-token']);
export function createRussianFcmDelivery({devices,messaging}){
 if(!devices||typeof messaging?.sendEachForMulticast!=='function')throw Error('Explicit FCM transport required');
 return async function deliver(event){
  const entries=(await devices.tokens(event.recipientUserId)).filter(d=>d.platform==='android'||d.platform==='web');
  if(!entries.length)return {delivered:0};
  const result=await messaging.sendEachForMulticast({
   tokens:entries.map(d=>d.token),
   notification:{title:'SportBuddy78',body:'Новое сообщение'},
   data:{eventId:String(event.eventId),messageId:String(event.messageId),kind:'direct_message'},
   android:{collapseKey:'direct_message',ttl:86400000,notification:{tag:String(event.eventId)}},
   webpush:{notification:{tag:String(event.eventId)}}
  });
  let retry=false;
  for(let i=0;i<result.responses.length;i++){
   const response=result.responses[i];
   if(response.success)continue;
   if(invalid.has(response.error?.code))await devices.revoke(event.recipientUserId,{token:entries[i].token});
   else retry=true;
  }
  if(retry)throw Error('FCM delivery incomplete');
  return {delivered:result.successCount};
 };
}
