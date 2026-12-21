import {readFileSync} from 'node:fs';
import {initializeApp,cert,deleteApp} from 'firebase-admin/app';
import {getMessaging} from 'firebase-admin/messaging';
import {fcmAccount,pushProject,validateFcm} from '../server/russian-fcm-validation.js';

let app,step='CONFIG';
try{
 if(process.argv.length!==3||process.argv[2]!=='--validate-only'||process.env.SB_RUSSIAN_PUSH_WORKER_ENABLED)throw Error();
 const input=JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));
 const account=fcmAccount(input);
 step='CREDENTIAL';
 app=initializeApp({credential:cert(account),projectId:pushProject},'sb78-validation');
 step='VALIDATION';
 await validateFcm(getMessaging(app));
 console.log('FCM_VALIDATE_ONLY_OK');
}catch(error){
 const code=typeof error?.code==='string'&&/^(messaging|app)\/[a-z-]{1,60}$/.test(error.code)?error.code:'check-failed';
 console.error('FCM_CHECK_FAILED',step,code);
 process.exitCode=1;
}finally{
 if(app)await deleteApp(app).catch(()=>{process.exitCode=1;});
}
