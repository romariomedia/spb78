import {publicationSnapshot,normalizeManualReport} from '../server/partner-ad-reporting.js';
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
  const publications=db.collection('partnerAdPublications'),reports=db.collection('partnerAdReports');
  if(op==='listPublications'){
   const id=campaignId(body.id),campaign=(await partners.doc(id).get()).data();if(!campaign?.businessOwnerId)throw fail('Кампания не найдена.',404);
   const rows=await publications.where('campaignId','==',id).limit(60).get();
   const entries=await Promise.all(rows.docs.map(async doc=>{const record=doc.data(),items=await reports.where('publicationId','==',doc.id).limit(60).get();return {...record,reports:items.docs.map(d=>d.data()).sort((a,b)=>b.month.localeCompare(a.month))};}));
   return res.json({publications:entries.sort((a,b)=>b.approvedAt.localeCompare(a.approvedAt))});
  }
  if(op==='saveReport'){
   const id=campaignId(body.publicationId),record=await db.runTransaction(async tx=>{const publication=(await tx.get(publications.doc(id))).data();if(!publication)throw fail('Размещение не найдено.',404);const value=normalizeManualReport(publication,body);const ref=reports.doc(value.id),before=(await tx.get(ref)).data()||null;tx.set(ref,value);await writeAdminAudit(db,session,{action:'partner.business.manualReport',entityType:'partnerAdReport',entityId:value.id,before,after:value},tx);return value;});return res.json({report:record});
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
    const stops=await Promise.all((rows?.docs||[]).filter(doc=>doc.data().reviewStatus==='approved'&&doc.data().publicationId).map(async doc=>{const ref=publications.doc(doc.data().publicationId);return {ref,snap:await tx.get(ref)};}));
    const after={...before,uid,...(op==='grant'?{name,email,campaignCount:0}:{}),enabled,updatedAtMs:Date.now()};
    tx.set(ref,after);
    for(const stop of stops){if(stop.snap.exists&&!stop.snap.data().stoppedAt)tx.set(stop.ref,{...stop.snap.data(),stoppedAt:new Date().toISOString()});}
    for(const doc of rows?.docs||[]){const item=doc.data();if(['approved','pending'].includes(item.reviewStatus))tx.set(doc.ref,{...item,isActive:false,reviewStatus:'paused',reviewNote:'Доступ организации отключён администратором.',revision:item.revision+1,updatedAt:new Date().toISOString(),updatedAtMs:Date.now()});}
    await writeAdminAudit(db,session,{action:'partner.business.access',entityType:'partnerBusinessAccount',entityId:uid,before,after},tx);return after;
   });return res.json({account});
  }
  if(!['approve','reject','pause'].includes(op))throw fail('Неизвестная операция.');
  const id=campaignId(body.id),ref=partners.doc(id);
  const campaign=await db.runTransaction(async tx=>{
   const snap=await tx.get(ref),before=snap.data();if(!before?.businessOwnerId)throw fail('Кампания не найдена.',404);
   assertRevision(before,body.revision);
   const accountRef=accounts.doc(before.businessOwnerId);
   const account=op==='approve'?(await tx.get(accountRef)).data():null;
   if(op==='approve'&&account?.enabled!==true)throw fail('Доступ организации отключён.',409);
   const pilot=op==='approve'?assertPilotPublication((await tx.get(commercialRef)).data(),before):{};
   const stopRef=op==='pause'&&before.publicationId?publications.doc(before.publicationId):null,stop=stopRef?await tx.get(stopRef):null;
   const value=reviewCampaign(before,op,body),foundingSince=op==='approve'?(account.foundingPartnerSince||new Date().toISOString()):before.foundingPartnerSince||'',after={...before,...value,...pilot,foundingPartnerSince:foundingSince,revision:before.revision+1,updatedAt:new Date().toISOString(),updatedAtMs:Date.now()};
   if(op==='approve'&&!account.foundingPartnerSince){tx.set(accountRef,{...account,foundingPartnerSince:foundingSince,updatedAtMs:Date.now()});await writeAdminAudit(db,session,{action:'partner.business.foundingPartner',entityType:'partnerBusinessAccount',entityId:before.businessOwnerId,before:account,after:{...account,foundingPartnerSince:foundingSince}},tx);}
   if(op==='approve'){after.publicationId=id+'-'+after.revision;tx.create(publications.doc(after.publicationId),publicationSnapshot({...after,id},after.updatedAt));}
   if(stop?.exists&&!stop.data().stoppedAt)tx.set(stopRef,{...stop.data(),stoppedAt:after.updatedAt});
   tx.set(ref,after);await writeAdminAudit(db,session,{action:'partner.business.'+op,entityType:'partner',entityId:id,before,after},tx);return after;
  });return res.json({campaign});
 }catch(e){const status=Number(e.status||500);if(status===500)console.error('[admin-partner-business]',e);return res.status(status).json({error:status===500?'Не удалось выполнить операцию.':e.message});}
}
