import {publicCommercialSettings,updateCommercialSettings,assertPilotPublication} from '../shared/partner-commercial.js';
import {cert,getApps,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {requireAdminSession,writeAdminAudit} from '../server/admin-control.js';
import {requireActiveUser} from '../server/user-status.js';
import {readAdminPage} from '../server/admin-page.js';
import {assertRevision,campaignId,fail,reviewCampaign} from '../server/partner-business.js';
if(!getApps().length){const raw=process.env.FIREBASE_SERVICE_ACCOUNT_KEY;initializeApp(raw?{credential:cert(JSON.parse(raw))}:undefined);}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
 try{
  const db=getFirestore(),body=req.body||{},session=await requireAdminSession(db,body.sessionId),op=body.operation;
  const accounts=db.collection('partnerBusinessAccounts'),partners=db.collection('partners');
  const commercialRef=db.collection('partnerConfig').doc('commercial');
  if(op==='getCommercial')return res.json({settings:publicCommercialSettings((await commercialRef.get()).data())});
  if(['saveCommercial','startPilot'].includes(op)){
   const settings=await db.runTransaction(async tx=>{const snap=await tx.get(commercialRef),before=snap.data()||{},after=updateCommercialSettings(before,body,op);tx.set(commercialRef,after);await writeAdminAudit(db,session,{action:'partner.business.'+op,entityType:'partnerConfig',entityId:'commercial',before,after},tx);return publicCommercialSettings(after);});return res.json({settings});
  }
  if(op==='listAccounts')return res.json(await readAdminPage(accounts,body.cursor));
  if(op==='grant'||op==='setAccess'){
   let uid,email,name;
   if(op==='grant'){
    email=String(body.email||'').trim();name=String(body.name||'').trim().slice(0,100);
    if(!email||name.length<2)throw fail('Укажите email аккаунта и название организации.');
    let user;try{user=await getAuth().getUserByEmail(email);}catch(e){if(e.code==='auth/user-not-found')throw fail('Аккаунт с таким email не найден.',404);throw e;}
    if(user.disabled)throw fail('Аккаунт заблокирован.',409);uid=user.uid;email=user.email||email;await requireActiveUser(db,uid);
   }else uid=campaignId(body.uid);
   const ref=accounts.doc(uid);
   const account=await db.runTransaction(async tx=>{
    const snap=await tx.get(ref),before=snap.data()||{};
    if(op==='setAccess'&&!snap.exists)throw fail('Партнёр не найден.',404);
    if(op==='grant'&&snap.exists)throw fail('Аккаунт уже подключён. Управляйте доступом в списке.',409);
    const enabled=op==='grant'||body.enabled===true;
    const rows=!enabled?await tx.get(partners.where('businessOwnerId','==',uid).limit(40)):null;
    const after={...before,uid,...(op==='grant'?{name,email,campaignCount:0}:{}),enabled,updatedAtMs:Date.now()};
    tx.set(ref,after);
    for(const doc of rows?.docs||[]){const item=doc.data();if(['approved','pending'].includes(item.reviewStatus))tx.set(doc.ref,{...item,isActive:false,reviewStatus:'paused',reviewNote:'Доступ организации отключён администратором.',revision:item.revision+1,updatedAt:new Date().toISOString(),updatedAtMs:Date.now()});}
    await writeAdminAudit(db,session,{action:'partner.business.access',entityType:'partnerBusinessAccount',entityId:uid,before,after},tx);return after;
   });return res.json({account});
  }
  if(!['approve','reject','pause'].includes(op))throw fail('Неизвестная операция.');
  const id=campaignId(body.id),ref=partners.doc(id);
  const campaign=await db.runTransaction(async tx=>{
   const snap=await tx.get(ref),before=snap.data();if(!before?.businessOwnerId)throw fail('Кампания не найдена.',404);
   assertRevision(before,body.revision);
   if(op==='approve'&&(await tx.get(accounts.doc(before.businessOwnerId))).data()?.enabled!==true)throw fail('Доступ организации отключён.',409);
   const pilot=op==='approve'?assertPilotPublication((await tx.get(commercialRef)).data(),before):{};
   const value=reviewCampaign(before,op,body),after={...before,...value,...pilot,revision:before.revision+1,updatedAt:new Date().toISOString(),updatedAtMs:Date.now()};
   tx.set(ref,after);await writeAdminAudit(db,session,{action:'partner.business.'+op,entityType:'partner',entityId:id,before,after},tx);return after;
  });return res.json({campaign});
 }catch(e){const status=Number(e.status||500);if(status===500)console.error('[admin-partner-business]',e);return res.status(status).json({error:status===500?'Не удалось выполнить операцию.':e.message});}
}
