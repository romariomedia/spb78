import sharp from 'sharp';
import {createRussianCatalogPhotos} from '../../server/russian-catalog-photos.js';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {request} from 'node:http';
import {createRussianPostgresPool} from '../../server/russian-postgres.js';
import {createRussianRewards,createRussianRewardsAdmin} from '../../server/russian-rewards.js';
import {createRussianFinanceAdmin} from '../../server/russian-finance-admin.js';
import {createRussianAdminAuth} from '../../server/russian-admin-auth.js';
import {createRussianAdminStageApp} from '../../server/russian-admin-stage-app.js';
import {createRussianStageApp} from '../../server/russian-stage-app.js';
import {createRussianAdminUiGateway} from '../../server/russian-admin-ui-gateway.js';
import {createRussianUiGateway} from '../../server/russian-ui-gateway.js';
import {createRussianTrainingService} from '../../server/russian-trainings.js';

// A real HTTP + PostgreSQL rehearsal. Never run on an operational database.
// No external mail, identity-provider traffic, payment or actual prize.
if(process.env.SB_MIGRATION_CI!=='yes'||process.env.GITHUB_ACTIONS!=='true'||process.env.CI!=='true')throw Error('Disposable CI only');
const pool=createRussianPostgresPool(),DAY=86400000;
const runAt=Date.parse('2034-01-20T12:00:00Z');
let clock=runAt-8*DAY;
const now=()=>clock,servers=[];
const randomToken=()=>randomBytes(32).toString('hex');
const userKey=randomToken(),adminKey=randomToken(),adminEmail='box-cycle-'+randomUUID()+'@example.test',password=randomToken();
let otp=null;
const adminAuth=createRussianAdminAuth({pool,email:adminEmail,password,pepper:randomToken(),sendOtp:async m=>{assert.equal(m.email,adminEmail);otp=m.code;},now});
const rewards=createRussianRewards({pool,now,testPayments:true,sportId:{rewards:async()=>({rewards:[]})}});
const rewardsAdmin=createRussianRewardsAdmin({pool,now,requireAdmin:adminAuth.requireAdmin});
const finance=createRussianFinanceAdmin({pool,now,requireAdmin:adminAuth.requireAdmin});
const trainings=createRussianTrainingService({pool,now});
const accounts=new Map();
async function account(){
 const uid=randomUUID(),providerUserId=randomUUID(),email='box-cycle-'+randomUUID()+'@example.test',token=randomToken();
 await pool.query("INSERT INTO sb78.users(id,display_name,status,premium_until,raw_profile) VALUES($1,'Synthetic cycle user','active',$2,'{}')",[uid,new Date(runAt+90*DAY)]);
 await pool.query("INSERT INTO sb78.user_identities(user_id,provider,provider_user_id,email_normalized) VALUES($1,'supabase',$2,$3)",[uid,providerUserId,email]);
 accounts.set(token,{provider:'supabase',providerUserId,email});
 return {uid,email,token};
}
async function listen(app){
 const server=app.listen(0,'127.0.0.1');
 servers.push(server);
 await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
 return 'http://127.0.0.1:'+server.address().port;
}
// Only the fixed, production stage loopback origin is remapped to the disposable
// ephemeral port. The gateway still controls methods, origin, bearer and key.
function loopbackAdapter(expected,actual){
 return async(url,init)=>{const u=new URL(url);assert.equal(u.origin,expected);return fetch(actual+u.pathname+u.search,init);};
}
function http(base,host,marker,path,{token,body,headers={},method}={}){
 const payload=body===undefined?undefined:JSON.stringify(body);
 return new Promise((resolve,reject)=>{
  const req=request(base+path,{method:method??(payload===undefined?'GET':'POST'),headers:{Host:host,Origin:'http://'+host,[marker]:'1',...(token?{Authorization:'Bearer '+token}:{}),...(payload===undefined?{}:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload)}),...headers}},res=>{
   const chunks=[];res.on('data',v=>chunks.push(v));res.on('end',()=>{try{resolve({status:res.statusCode,data:JSON.parse(Buffer.concat(chunks).toString('utf8')),headers:res.headers});}catch(e){reject(e);}});
  });req.on('error',reject);req.setTimeout(15000,()=>req.destroy(Error('TEST_HTTP_TIMEOUT')));req.end(payload);
 });
}
async function ok(p){
 const r=await p;assert.equal(r.status,200,JSON.stringify(r.data));assert.match(r.headers['cache-control']??'',/no-store/);return r.data;
}
async function rejected(p,status,code){
 const r=await p;assert.equal(r.status,status,JSON.stringify(r.data));if(code)assert.equal(r.data.error,code);return r;
}
const verifyUserToken=async token=>{
 const v=accounts.get(token);if(!v)throw Object.assign(Error('Synthetic unverified token'),{code:'LOCAL_AUTH_DENIED',status:401});return v;
};
async function userSession(actor){
 // Separate allowlisted mailboxes emulate three isolated stage accounts:
 // the identity-provider token verification alone is synthetic; linking is real DB.
 const base=await listen(createRussianStageApp({pool,auth:{verifyUserToken},registration:{},rewards,stageKey:userKey,allowedEmail:actor.email,now}));
 const gateway=await listen(createRussianUiGateway({stageKey:userKey,fetchImpl:loopbackAdapter('http://127.0.0.1:3011',base)}));
 return (path,body,options={})=>http(gateway,'127.0.0.1:3013','X-SB78-UI','/stage-api'+path,{token:actor.token,body,...options});
}
const findCost=async(admin,id,filter='all')=>{
 for(let cursor=null;;){
  const page=await ok(admin('/finance/costs',{cursor,filter})),item=page.items.find(x=>x.id===id);
  if(item)return item;if(!page.nextCursor)return null;cursor=page.nextCursor;
 }
};
const group=(report,category)=>report.groups.find(x=>x.category===category);
const sameBoxCost=(a,b)=>{assert.equal(a.box.knownCostCount,b.box.knownCostCount);assert.equal(a.box.knownCostKopecks,b.box.knownCostKopecks);assert.equal(a.box.unknownCostCount,b.box.unknownCostCount);};
let admin=null,adminToken=null;
try{
 const athlete=await account(),partner=await account(),other=await account();
 // A general premium_until alone must never qualify the athlete for stock.
 await pool.query(`INSERT INTO sb78.premium_payment_intents
   (id,owner_user_id,plan,days,amount_rub,currency,pricing_revision,provider_payment_id,state,created_at,processed_at,premium_until)
   VALUES($1,$2,'monthly',30,790,'RUB',1,$3,'fulfilled',$4,$4,$5)`,
   [randomToken(),athlete.uid,randomUUID(),new Date(runAt-10*DAY),new Date(runAt+20*DAY)]);
 // Earn progress using the actual training lifecycle, not imported profile counters.
 for(let i=0;i<7;i++){
  clock=runAt-(8-i)*DAY-2*3600000;
  const training={title:'Synthetic partner cycle training',sport:'football',participantsMax:2,lat:59.9386,lng:30.3141,dateKey:new Date(clock+3*3600000).toISOString().slice(0,10),time:'14:00'};
  const {training:{id:trainingId}}=await trainings.create(athlete.uid,{training,requestId:randomUUID()});
  clock+=61*60000;
  const challenge=(await trainings.checkinChallenge(athlete.uid,{trainingId},'c'.repeat(64))).challenge;
  await trainings.checkin(athlete.uid,{trainingId,lat:training.lat,lng:training.lng,challenge},'c'.repeat(64));
  clock+=15*60000;
  await trainings.complete(athlete.uid,{trainingId});
  await trainings.credit(athlete.uid,{trainingId,source:'organizer-completion'});
 }
 clock=runAt;
 const user=await userSession(athlete),business=await userSession(partner),stranger=await userSession(other);
 const api=await listen(createRussianAdminStageApp({auth:adminAuth,verification:{},rewards:rewardsAdmin,finance,stageKey:adminKey,now}));
 const gateway=await listen(createRussianAdminUiGateway({stageKey:adminKey,fetchImpl:loopbackAdapter('http://127.0.0.1:3012',api)}));
 admin=(path,body,options={})=>http(gateway,'127.0.0.1:3014','X-SB78-Admin-UI','/admin-stage-api'+path,{token:adminToken,body,...options});
 await rejected(admin('/finance/dashboard',{days:30},{token:athlete.token}),401,'ADMIN_ACCESS_DENIED');
 await rejected(user('/finance/dashboard',{days:30}),404);
 await rejected(user('/rewards/state',undefined,{token:partner.token}),403,'STAGE_EMAIL_NOT_ALLOWED');
 const requested=await ok(admin('/auth/request-otp',{email:adminEmail,password}));
 assert.deepEqual(Object.keys(requested).sort(),['expiresAt','retryAfterSeconds']);
 assert.match(otp,/^\d{4}$/);
 const session=await ok(admin('/auth/verify-otp',{email:adminEmail,code:otp}));otp=null;
 adminToken=session.sessionId;
 assert.match(adminToken,/^[a-f0-9]{64}$/);
 assert.equal((await ok(admin('/auth/session'))).authorized,true);
 const edit={slot:'tour.activity',revision:0,tag:'Активность',title:'Пульт RUN',body:'Откройте пульт.',confirmed:true};
 await rejected(admin('/presentation',edit,{token:athlete.token}),401);
 await rejected(user('/presentation',edit),404);
 await rejected(admin('/presentation',{...edit,slot:'unknown'}),400);
 await rejected(admin('/presentation',{...edit,title:'<script>'}),400);
 await rejected(admin('/presentation',{...edit,photoId:'https://example.test/a.jpg'}),400);
 await rejected(admin('/presentation',{...edit,photoId:'0'.repeat(64)}),400);
 const photos=createRussianCatalogPhotos({pool,now,requireAdmin:adminAuth.requireAdmin});
 const png=await sharp({create:{width:720,height:405,channels:3,background:'#223347'}}).png().toBuffer();
 const cover=await photos.upload(adminToken,png,'image/png');
 await assert.rejects(photos.publicRead(cover.id),{code:'MEDIA_NOT_FOUND'});
 const saved=await ok(admin('/presentation',{...edit,photoId:cover.id}));
 assert.equal((await photos.publicRead(cover.id)).length,cover.bytes);
 assert.equal(saved.item.revision,1);
 await rejected(admin('/presentation',edit),409,'ADMIN_PRESENTATION_CONFLICT');
 const published=await ok(user('/presentation',undefined,{token:null}));
 assert.equal(published.items.find(x=>x.slot===edit.slot).title,edit.title);
 assert.ok(!JSON.stringify(published).includes(adminEmail));
 await ok(admin('/presentation',{slot:edit.slot,revision:1,reset:true,confirmed:true}));
 assert.equal((await ok(admin('/presentation'))).items.find(x=>x.slot===edit.slot).title,null);
 await assert.rejects(photos.publicRead(cover.id),{code:'MEDIA_NOT_FOUND'});
 console.log('Presentation publication, admin boundary, stale change and restore passed');
 const initial=await ok(admin('/finance/dashboard',{days:30}));
 assert.equal(initial.realRevenueKopecks,null);
 assert.equal((await ok(user('/rewards/state'))).totalWorkouts,7);
 const id=randomUUID(),review={benefitSummary:'Synthetic reserved sports lesson: fixed 50 percent discount for existing clients',evidenceReference:'Internal fixture agreement 018',discountKind:'percent',discountValue:50};
 const stock={id,tier:7,category:'coupon',title:'Synthetic partner cycle discount',description:'Reserved reward for one recipient, no first-order requirement',location:'Fixture venue',provider:'Synthetic cycle partner',redemptionInstructions:'Present internal BOX code to fixture office',validUntil:new Date(clock+10*DAY).toISOString(),partnerOwnerId:partner.uid,confirmedPartnerOwner:true,confirmedAvailable:true,confirmedExistingCustomers:true,confirmedTerms:true,review};
 await rejected(admin('/rewards/stock',{...stock,confirmedExistingCustomers:false}),400,'ADMIN_INVALID_INPUT');
 await rejected(admin('/rewards/stock',{...stock,review:undefined}),400,'ADMIN_INVALID_INPUT');
 assert.equal((await ok(admin('/rewards/stock',stock))).created,true);
 assert.equal((await ok(admin('/rewards/stock',stock))).created,false);
 const available=await ok(admin('/rewards/stock/list',{tier:7,status:'available'}));
 assert.ok(available.items.some(x=>x.id===id&&x.review.revision===1&&x.review.evidenceReference===review.evidenceReference));
 const beforePartner=await ok(business('/rewards/partner-analytics',{days:30,partnerOwnerId:other.uid}));
 assert.equal(group(beforePartner,'coupon').available,1);
 assert.equal(group(beforePartner,'coupon').issued,0);
 assert.equal(group(await ok(stranger('/rewards/partner-analytics',{days:30,partnerOwnerId:partner.uid})),'coupon').available,0);
 assert.equal((await findCost(admin,id,'unknown')).costKopecks,null);
 const cost={id,revision:0,funding:'platform',costKopecks:45000,reason:'Internal fixture cost 029',confirmed:true};
 await rejected(admin('/finance/costs/record',cost,{token:partner.token}),401,'ADMIN_ACCESS_DENIED');
 assert.equal((await ok(admin('/finance/costs/record',cost))).changed,true);
 const beforeIssue=await ok(admin('/finance/dashboard',{days:30}));
 // Confirmed stock costs only enter issued-prize totals after allocation.
 sameBoxCost(initial,beforeIssue);
 assert.equal(beforeIssue.box.externalIssued,initial.box.externalIssued);
 await ok(admin('/rewards/settings',{enabled:true}));
 assert.ok(!(await ok(user('/rewards/state'))).availableBoxTiers.includes(7));
 const currentPolicy=(await ok(admin('/rewards/state'))).policy;
 await ok(admin('/rewards/policy',{revision:currentPolicy.revision,trialDays:30,goals:[7,14,28],monthlyKopecks:45000,confirmed:true}));
 assert.ok((await ok(user('/rewards/state'))).availableBoxTiers.includes(7));
 const attempts=await Promise.all([user('/rewards/box',{tierIndex:0,uid:other.uid}),user('/rewards/box',{tierIndex:0})]);
 assert.equal(attempts.filter(x=>x.status===200).length,1);
 assert.equal(attempts.find(x=>x.status!==200).data.error,'SOCIAL_BOX_ALREADY_CLAIMED');
 const award=attempts.find(x=>x.status===200).data,won=award.reward;
 assert.equal(won.id,id);assert.deepEqual(won.benefit,{summary:review.benefitSummary,discountKind:'percent',discountValue:50});
 assert.equal(won.fulfillment.status,'awaiting');assert.equal(won.usage.confirmed,false);
 assert.equal((await ok(user('/rewards/state'))).rewardItems.filter(x=>x.id===id).length,1);
 assert.equal((await ok(stranger('/rewards/state'))).rewardItems.length,0);
 for(const secret of [review.evidenceReference,cost.reason,partner.uid])assert.ok(!JSON.stringify(award).includes(secret));
 const issuedFinance=await ok(admin('/finance/dashboard',{days:30}));
 assert.equal(issuedFinance.box.externalIssued,initial.box.externalIssued+1);
 assert.equal(issuedFinance.box.knownCostCount,initial.box.knownCostCount+1);
 assert.equal(issuedFinance.box.knownCostKopecks,initial.box.knownCostKopecks+45000);
 assert.equal(issuedFinance.box.outstanding,initial.box.outstanding+1);
 assert.equal(issuedFinance.box.partnerOutstanding,initial.box.partnerOutstanding+1);
 assert.equal((await findCost(admin,id,'issued')).issuedAt,new Date(clock).toISOString());
 const reviewRequest={id,revision:1,review,confirmedAvailable:true,confirmedExistingCustomers:true,confirmedTerms:true};
 await rejected(admin('/rewards/stock/review',reviewRequest),409,'ADMIN_REWARD_CONFLICT');
 const report={id,revision:0,action:'reported',reason:'terms_mismatch'};
 await rejected(business('/rewards/fulfillment',{...report,uid:athlete.uid}),404,'SOCIAL_REWARD_NOT_FOUND');
 await rejected(stranger('/rewards/usage',{id,fulfillmentRevision:1,revision:0,confirmed:true}),404,'SOCIAL_REWARD_NOT_FOUND');
 await ok(user('/rewards/fulfillment',report));
 const problemFinance=await ok(admin('/finance/dashboard',{days:30}));
 sameBoxCost(issuedFinance,problemFinance);assert.equal(problemFinance.box.openReports,initial.box.openReports+1);
 const queue=await ok(admin('/rewards/fulfillment/list',{status:'needs_help',searchCode:won.code,partnerOwnerId:partner.uid}));
 assert.equal(queue.items.length,1);assert.equal(queue.items[0].id,id);assert.equal(queue.items[0].userId,athlete.uid);
 await ok(admin('/rewards/fulfillment/update',{id,revision:1,action:'resolved',message:'Synthetic terms checked; pickup restored'}));
 const restored=await ok(user('/rewards/state'));assert.equal(restored.rewardItems.find(x=>x.id===id).fulfillment.status,'awaiting');
 await ok(user('/rewards/fulfillment',{id,revision:2,action:'received'}));
 const receivedFinance=await ok(admin('/finance/dashboard',{days:30}));
 sameBoxCost(issuedFinance,receivedFinance);
 assert.equal(receivedFinance.box.outstanding,initial.box.outstanding);
 assert.equal(receivedFinance.box.partnerOutstanding,initial.box.partnerOutstanding);
 assert.equal(receivedFinance.box.openReports,initial.box.openReports);
 const use={id,fulfillmentRevision:3,revision:0,confirmed:true};
 const uses=await Promise.all([user('/rewards/usage',use),user('/rewards/usage',use)]);
 assert.equal(uses.filter(x=>x.status===200&&x.data.changed===true).length,1);
 assert.equal(uses.filter(x=>x.status===200&&x.data.changed===false).length,1);
 const partnerSummary=await ok(business('/rewards/partner-analytics',{days:30}));
 const partnerCoupon=group(partnerSummary,'coupon');
 assert.equal(partnerCoupon.available,0);assert.equal(partnerCoupon.issued,1);assert.equal(partnerCoupon.received,1);
 assert.equal(partnerSummary.usageConfirmed,null);assert.equal(partnerSummary.audience,null);
 const adminSummary=await ok(admin('/rewards/analytics',{days:30,partnerOwnerId:partner.uid}));
 assert.equal(group(adminSummary,'coupon').usageConfirmed,1);
 assert.deepEqual(adminSummary.audience,{recipients:1,trainedAfterClaim:0});
 for(const secret of [id,athlete.uid,won.code,review.evidenceReference,cost.reason])assert.ok(!JSON.stringify(partnerSummary).includes(secret));
 const finalBeforeCost=await ok(admin('/finance/dashboard',{days:30}));sameBoxCost(receivedFinance,finalBeforeCost);
 const update={...cost,revision:1,costKopecks:42000,reason:'Internal fixture corrected cost 030'};
 assert.equal((await ok(admin('/finance/costs/record',update))).changed,true);
 assert.equal((await ok(admin('/finance/costs/record',update))).changed,false);
 const final=await ok(admin('/finance/dashboard',{days:30}));
 assert.equal(final.realRevenueKopecks,null);assert.equal(final.box.knownCostKopecks,initial.box.knownCostKopecks+42000);
 assert.equal(final.payments.testCapturedKopecks,initial.payments.testCapturedKopecks);
 assert.equal(final.box.externalIssued,initial.box.externalIssued+1);
 const retained=(await ok(user('/rewards/state'))).rewardItems.find(x=>x.id===id);
 assert.deepEqual(retained.benefit,won.benefit);assert.equal(retained.usage.confirmed,true);
 assert.equal(retained.fulfillment.status,'received');assert.equal(retained.code,won.code);
 assert.ok(!JSON.stringify(retained).includes(update.reason));
 const {rows}=await pool.query("SELECT action,count(*)::int AS n FROM sb78.admin_audit WHERE entity_id=$1 GROUP BY action",[id]);
 const actions=Object.fromEntries(rows.map(r=>[r.action,r.n]));
 assert.equal(actions['box.stock.add'],1);assert.equal(actions['box.cost.record'],2);
 assert.equal(actions['box.fulfillment.resolved'],1);
 await ok(admin('/rewards/settings',{enabled:false}));
 await ok(admin('/auth/revoke',{}));
 await rejected(admin('/finance/dashboard',{days:30}),401,'ADMIN_ACCESS_DENIED');
 adminToken=null;
 console.log('BOX partner cycle passed: actual local gateways, OTP session, mapped account, training eligibility, benefit review, single allocation, support and receipt, usage privacy, finance cost reconciliation, revocation');
}finally{
 // Failures must not leave the disposable fixture globally enabled for later tests.
 if(adminToken&&admin){try{await ok(admin('/rewards/settings',{enabled:false}));await ok(admin('/auth/revoke',{}));}catch{/* CI will fail; disposable only */}}
 for(const server of servers.reverse())await new Promise(resolve=>{server.close(resolve);server.closeAllConnections?.();});
 await pool.end();
}
