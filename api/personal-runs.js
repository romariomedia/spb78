import {getApps,initializeApp,cert} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {runAction} from '../server/personal-runs.js';

export function createRunHandler({verify,db,now=Date.now}){
 return async (req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  const token=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'').trim();
  if(!token)return res.status(401).json({error:'Требуется вход'});
  try{
   const {uid}=await verify(token,true);
   if(typeof uid!=='string'||!uid||uid.includes('/'))return res.status(401).json({error:'Требуется вход'});
   const result=await runAction(db(),uid,req.body,now());
   return res.json(result);
  }catch(e){
   const status=e.code?.startsWith?.('auth/')?401:e.status||500;
   if(status===429)res.setHeader('Retry-After','60');
   return res.status(status).json({error:e.status?e.message:status===401?'Войдите в аккаунт заново.':'Не удалось обработать пробежку',...(e.status&&e.code?{code:e.code}:{})});
  }
 };
}
export default createRunHandler({
 verify:(token,revoke)=>{if(!getApps().length)initializeApp({credential:cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY||'{}'))});return getAuth().verifyIdToken(token,revoke);},
 db:getFirestore
});
