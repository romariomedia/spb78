import {auth} from './firebaseAuth';
import {apiFetch,readApiJson} from './apiEndpoint';
import {createRunSyncClient,RunApiError} from './runSyncClient';
export type {CourseRanking,SyncResult} from './runSyncClient';
function checkUser(uid:string){if(auth.currentUser?.uid!==uid)throw new Error('Аккаунт изменился.');}
async function request<T>(uid:string,body:Record<string,unknown>):Promise<T>{
 checkUser(uid);const token=await auth.currentUser!.getIdToken();checkUser(uid);
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),20000);
 try{const response=await apiFetch('/api/personal-runs',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});
  const data=await readApiJson(response);checkUser(uid);
  if(!response.ok)throw new RunApiError(typeof data.error==='string'?data.error:'Не удалось синхронизировать историю.',response.status,data.code);
  return data as T;
 }finally{clearTimeout(timer);}
}
export const {loadRunPage,loadCourseRanking,loadRunTrack,syncPersonalRuns}=createRunSyncClient({checkUser,request});
