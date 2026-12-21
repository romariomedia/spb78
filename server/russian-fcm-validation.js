import {randomUUID} from 'node:crypto';

export const pushProject='sportbuddy-spb';

// Use only the fields required by cert(). Never accept custom OAuth endpoints.
export function fcmAccount(value){
 if(value?.type!=='service_account'||value.project_id!==pushProject||
    typeof value.client_email!=='string'||!value.client_email.endsWith('@'+pushProject+'.iam.gserviceaccount.com')||
    typeof value.private_key!=='string'||!value.private_key.startsWith('-----BEGIN PRIVATE KEY-----')){
  throw Error('FCM_ACCOUNT_MISMATCH');
 }
 return {projectId:pushProject,clientEmail:value.client_email,privateKey:value.private_key};
}

// No subscriber token or database access. The SDK's second parameter forces validate_only.
export async function validateFcm(messaging){
 const response=await messaging.send({
  topic:'sb78-check-'+randomUUID(),data:{check:'configuration'}
 },true);
 if(typeof response!=='string'||!response.startsWith('projects/'+pushProject+'/messages/'))throw Error('FCM_UNEXPECTED_RESULT');
}
