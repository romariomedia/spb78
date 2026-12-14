import {createRussianSessionTransport,RussianClientError,type RussianClientSession,type RussianTransport} from './russianSessionTransport';
export type ComplaintInput={targetUserId:string;chatId:string;reason:'unsafe'|'harassment'|'spam'|'fake'|'other';details?:string};
export function createRussianComplaintClient({uid,sessionId,session,request}:{uid:string;sessionId:string;session:()=>Promise<RussianClientSession|null>;request:RussianTransport}){
 const api=createRussianSessionTransport({session,request});
 return async function submitComplaint(input:ComplaintInput):Promise<void>{
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(input.targetUserId)||input.targetUserId===uid||!/^direct_[a-f0-9]{64}$/.test(input.chatId)||!['unsafe','harassment','spam','fake','other'].includes(input.reason)||(input.details?.length??0)>800)throw Error('Проверьте данные жалобы.');
  try{
   const v=await api.post(uid,sessionId,'/complaints',{targetUserId:input.targetUserId,chatId:input.chatId,reason:input.reason,details:input.details??''});
   if(!v||typeof v!=='object'||!('ok' in v)||v.ok!==true||!('reportId' in v)||typeof v.reportId!=='string'||!/^[a-f0-9]{64}$/.test(v.reportId))throw Error('Не удалось подтвердить отправку жалобы.');
  }catch(e){if(e instanceof RussianClientError&&e.code==='SOCIAL_REPORT_DUPLICATE')throw Error('Жалоба на этот диалог уже отправлена сегодня.');throw e;}
 };
}
