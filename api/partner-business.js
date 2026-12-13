import {validPartnerPlacement} from '../shared/partner-placements.js';
import {publicCommercialSettings} from '../shared/partner-commercial.js';
import {createHash} from 'node:crypto';
import {cert,getApps,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {requireActiveUser} from '../server/user-status.js';
import {activeAccount,assertRevision,campaignId,campaignMetricKey,canCountCampaign,fail,ownCampaign,ownerTransition,publicCampaign} from '../server/partner-business.js';
if(!getApps().length){const raw=process.env.FIREBASE_SERVICE_ACCOUNT_KEY;initializeApp(raw?{credential:cert(JSON.parse(raw))}:undefined);}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
 try{
  const token=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'').trim();if(!token)throw fail('Требуется авторизация.',401);
  const {uid}=await getAuth().verifyIdToken(token,true),db=getFirestore(),body=req.body||{};
  await requireActiveUser(db,uid);
  const accounts=db.collection('partnerBusinessAccounts'),partners=db.collection('partners'),accountRef=accounts.doc(uid);
  const op=body.operation;
  if(op==='metric'){
   const id=campaignId(body.id),event=body.event,placement=body.placement??'feed';if(!validPartnerPlacement(placement))throw fail('Некорректная рекламная позиция.');if(!['view','click'].includes(event))throw fail('Некорректное событие.');
   const result=await db.runTransaction(async tx=>{
    const [config,campaign]=await Promise.all([tx.get(db.collection('partnerConfig').doc('main')),tx.get(partners.doc(id))]);
    if(config.data()?.visible!==true||!canCountCampaign(campaign.data(),uid,event,Date.now(),placement))return false;
    const seenRef=db.collection('partnerBusinessMetricDedup').doc(campaignMetricKey(uid,id,event)),metricRef=db.collection('partnerBusinessMetrics').doc(id);
    const [seen,metric]=await Promise.all([tx.get(seenRef),tx.get(metricRef)]);if(seen.exists)return false;
    const before=metric.data()||{};tx.set(metricRef,{views:Number(before.views||0)+(event==='view'?1:0),clicks:Number(before.clicks||0)+(event==='click'?1:0)});
    tx.create(seenRef,{expiresAt:new Date(Date.now()+40*86400000)});return true;
   });return res.json({ok:true,counted:result});
  }
  if(op==='list'){
   const accountSnap=await accountRef.get();if(!accountSnap.exists||accountSnap.data()?.enabled!==true)return res.json({enabled:false,campaigns:[]});
   const account=accountSnap.data(),rows=await partners.where('businessOwnerId','==',uid).limit(40).get();
   const campaigns=await Promise.all(rows.docs.map(async doc=>({...publicCampaign(doc.data(),doc.id),metrics:(await db.collection('partnerBusinessMetrics').doc(doc.id).get()).data()||{views:0,clicks:0}})));
   campaigns.sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
   const config=await db.collection('partnerConfig').doc('main').get();
   return res.json({enabled:true,name:account.name,foundingPartnerSince:account.foundingPartnerSince||'',campaigns,feedVisible:config.data()?.visible===true,commercial:publicCommercialSettings((await db.collection('partnerConfig').doc('commercial').get()).data())});
  }
  const id=body.id?campaignId(body.id):createHash('sha256').update(JSON.stringify([uid,campaignId(body.createId)])).digest('hex');
  if(!['save','submit','withdraw'].includes(op))throw fail('Неизвестная операция.');
  const campaign=await db.runTransaction(async tx=>{
   const account=activeAccount(await tx.get(accountRef)),ref=partners.doc(id),snap=await tx.get(ref);
   const isNew=!body.id;
   if(isNew&&snap.exists)return publicCampaign(ownCampaign(snap,uid),id);
   const item=isNew?{businessOwnerId:uid,reviewStatus:'draft',revision:0}:ownCampaign(snap,uid);
   if(!isNew)assertRevision(item,body.revision);
   if(isNew&&(op==='withdraw'||Number(account.campaignCount||0)>=40))throw fail('Достигнут лимит кампаний или недопустимая операция.',409);
   const next=ownerTransition(item,op,body.partner,account),now=new Date().toISOString();
   const pubRef=op==='withdraw'&&item.reviewStatus==='approved'&&item.publicationId?db.collection('partnerAdPublications').doc(item.publicationId):null,pub=pubRef?await tx.get(pubRef):null;
   const after={...item,...next,id,revision:item.revision+1,createdAt:item.createdAt||now,updatedAt:now,updatedAtMs:Date.now()};
   if(pub?.exists&&!pub.data().stoppedAt)tx.set(pubRef,{...pub.data(),stoppedAt:now});
   if(op==='submit')tx.create(db.collection('partnerAdConfirmations').doc(id+'-'+after.revision),{campaignId:id,campaignRevision:after.revision,ownerUserId:uid,organizationName:account.name,rulesVersion:after.rulesVersion,acceptedAt:after.rulesAcceptedAt,campaignSnapshot:next,contentHash:createHash('sha256').update(JSON.stringify(next)).digest('hex')});
   if(isNew){tx.create(ref,after);tx.set(accountRef,{...account,campaignCount:Number(account.campaignCount||0)+1});}else tx.set(ref,after);
   return publicCampaign(after,id);
  });return res.json({campaign});
 }catch(e){const status=Number(e.status||(e.code?.startsWith?.('auth/')?401:500));if(status===500)console.error('[partner-business]',e);return res.status(status).json({error:status===500?'Не удалось выполнить операцию.':e.message||'Требуется повторный вход.'});}
}
