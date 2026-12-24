import {ascentLevel} from '../shared/ascent-policy.js';
import {defaultSportsCatalog} from '../shared/app-sports-catalog.js';
import {defaultAppHome} from '../shared/app-home.js';
import {defaultUiControls} from '../shared/app-ui-controls.js';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {normalizeCityDirectoryCard} from '../shared/city-directory-policy.js';
const recovery=JSON.parse(readFileSync(new URL('../data/sb78-curated-recovery-2026-12-22.json',import.meta.url),'utf8'));
const curated=JSON.parse(readFileSync(new URL('../data/sb78-curated-city-2026-12.json',import.meta.url),'utf8'));
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import sharp from 'sharp';
import {FEED_PUBLICATION_CONSENT_VERSION as feedVersion} from '../shared/feed-publication.js';
import {PUBLIC_DISSEMINATION_VERSION as version} from '../shared/public-consent-policy.js';
const {chromium}=await import(pathToFileURL(join(process.env.SB78_PLAYWRIGHT_DIR,'node_modules/playwright/index.mjs')).href);
const origin='http://127.0.0.1:4173',out='mobile-browser-results';
await mkdir(out,{recursive:true});
const uid='12345678-1234-1234-1234-123456789012',asset='12345678-1234-1234-1234-123456789013',portfolioAsset='12345678-1234-1234-1234-123456789014',portfolioAsset2='12345678-1234-1234-1234-123456789016';
const jpeg=await sharp({create:{width:64,height:64,channels:3,background:'#537a33'}}).jpeg().toBuffer();
const png=await sharp({create:{width:64,height:64,channels:3,background:'#537a33'}}).png().toBuffer();
const launch='2026-12-31T21:00:00.000Z',until='2027-02-01T21:00:00.000Z';
const premium={active:true,betaFree:false,subscriptionPlan:'premium',premiumUntil:until,effectiveUntil:until,betaEndsAt:launch,checkoutAvailable:false,pricingRevision:1,plans:[{plan:'monthly',days:30,rubles:790,amount:'790.00',currency:'RUB'},{plan:'yearly',days:365,rubles:5900,amount:'5900.00',currency:'RUB'}]};
const sport={profile:{mainSport:'',level:'beginner',rankTitle:'',yearsExperience:0,declaredAchievements:[],rankVerification:'declared',levelLabel:'Начинающий',publicEnabled:false,publicSlug:''},progress:{tier:'gold',cycleDays:18,cycleWorkouts:10,totals:{bronze:7,silver:7,gold:18},cyclesCompleted:{bronze:1,silver:1,gold:0},lastClaimDayKey:null,hasWorkoutEver:true},medals:32,totalWorkouts:14,premiumUntil:null};
const browser=await chromium.launch({headless:true,executablePath:process.env.SB78_BROWSER_PATH||undefined});
let failures=0;
try{
 for(const width of [320,360,412,768,1024,1200,1440]){
  const desktop=width>=768;
  const context=await browser.newContext({viewport:{width,height:desktop?900:800},isMobile:!desktop,hasTouch:!desktop,deviceScaleFactor:1,reducedMotion:width===412?'reduce':'no-preference'});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  await page.addInitScript(()=>{const Native=window.AudioContext;window.__sb78AudioContexts=[];
   if(Native)window.AudioContext=class extends Native{constructor(...args){super(...args);window.__sb78AudioContexts.push(this);}};
  });
  const sportState=structuredClone(sport);let medalRequests=0,ascentWorkoutsOverride=null,ascentEnabled=false,ascentReward=null,ascentClaims=0;
  const ascentState=()=>{const workouts=ascentWorkoutsOverride??sportState.totalWorkouts,level=ascentLevel(sportState.medals,workouts);return {medals:sportState.medals,workouts,level,eligible:level===30,rewardEnabled:ascentEnabled,reward:ascentReward};};
  let premiumState=structuredClone(premium);
  const errors=[],unknown=[];let grants=0,uploads=0,portfolioUploads=0,photoWrites=0,feedUploads=0,feedReads=0;
  const feedAsset='12345678-1234-1234-1234-123456789015';
  let curatedEnabled=false,referralEnabled=false,recoveryEnabled=false;
  let referralFailure=false,referralCode='SB78R-0123456789ABCDEFABCD',referralCodeWrites=0;
  const referralTerms={revision:2,bonusDays:7,inviterCapDays:28,qualificationDays:4,windowDays:14,minPortfolio:3,milestoneCount:10,milestoneDays:365,b2cBps:2500,b2bBps:3000,commissionMonths:12};
  const referralState=()=>referralEnabled?{enabled:true,code:referralCode,total:11,qualified:9,pending:1,expired:1,yearGrant:null,earnedDays:28,yearGranted:false,canApply:false,applicationStatus:null,incomingStatus:'pending',incoming:{revision:1,bonusDays:7,minPortfolio:2,qualificationDays:3,expiresAt:'2027-01-05T10:00:00.000Z'},terms:referralTerms,linkMode:'private',payoutsAvailable:false}:{enabled:false,terms:referralTerms};
  let partnerApplications=[],partnerCabinet=false,partnerCard={subjectType:'venue',subjectId:'partner-fixture',city:'khb',requiredComplete:false,revision:1,published:true,editable:true,mayPublish:true,visibility:'visible',card:{name:'Синтетический клуб',description:'Спортивный клуб для тестирования.',priceText:'900 ₽',sports:['Баскетбол'],amenities:[],phone:'+7 900 000 00 00',address:'Тестовый адрес 12',photos:[]}};
  const khbDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Vladivostok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()+2*86400000));
  const khbEvent={id:'fixture-khb-event',title:'Тестовая афиша Хабаровска',description:'Синтетическое событие',category:'spectator',audienceMode:'spectator',sport:'Хоккей',locationName:'Тестовая арена',address:'Хабаровск, тестовый адрес',officialSourceUrl:'https://example.test/fixture',dateKey:khbDate,time:'19:00',startsAt:Date.parse(khbDate+'T19:00:00+10:00'),status:'published'};
  let pulses=0;let contentLive=false;let uiControls=structuredClone(defaultUiControls);let appHome=structuredClone(defaultAppHome);let sportsCatalog=structuredClone(defaultSportsCatalog);let posts=[],comments=[],created=0,boxReady=false,boxClaimed=false,boxRequests=0,trialTransition=false,trialReads=0;
  const oldGift={usage:{confirmed:false,revision:0,updatedAt:null},benefit:{summary:'Билет на согласованное спортивное событие',discountKind:null,discountValue:null},id:'12345678-1234-1234-1234-123456789071',fulfillment:{status:'awaiting',revision:0,actor:null,reason:null,message:null,updatedAt:launch},category:'ticket',title:'Контрольный подарок',description:'Условия синтетического теста',location:'Тестовая площадка',provider:'Тестовый организатор',redemptionInstructions:'Получите у тестового организатора',validUntil:until,code:'CLAIM-FIXTURE',dateEarned:launch};
  const newGift={...oldGift,category:'coupon',benefit:{summary:'Скидка на согласованное занятие для действующих клиентов',discountKind:'percent',discountValue:50},id:'12345678-1234-1234-1234-123456789072',title:'Тестовая награда за 7 тренировок',code:'CLAIM-TEST-7'};
  const otherId='12345678-1234-1234-1234-123456789021',otherPhoto='12345678-1234-1234-1234-123456789022';
  let otherProfiles=[],otherReads=0,likedIds=[],matchIds=[],matchAttempts=0,limitMatch=true,invite=null,matchCatalogLoads=[];
  let meetingPolicy={count:1,blockedUntil:null};
  const inviteVersion='12345678-1234-1234-1234-123456789025';
  let graph={friendIds:[],friendRequestsSent:[],friendRequestsReceived:[]};
  const directId='direct_'+'a'.repeat(64);let directMessages=[],sendRequests=new Set(),sendAttempts=[],loseSendResponse=true;
  let profile={id:uid,name:'Тестовый Атлет',cityId:'khb',bio:'',sports:[],isVerified:false,publicationEligible:false,rating:0,gender:'male'};
  let photos={avatarAssetId:null,portfolioAssetIds:[],revision:0};let savedTraining=null;let trainingRows=[];
  let consent={active:false,version,groups:[],grantedAt:'',revokedAt:''};
  page.on('pageerror',e=>errors.push(e.stack||e.message));
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin!==origin){await route.abort();return;}
   if(!u.pathname.startsWith('/stage-api/')){await route.continue();return;}
   const path=u.pathname.slice('/stage-api'.length);
   const body=()=>req.postDataJSON();
   let data;
   switch(path){
    case '/business/state':data={enabled:false,commercialOpen:false,commercialLaunchAt:'2027-03-30T21:00:00Z',checkoutAvailable:false,tariffCategory:partnerCabinet?'npd':'business',plans:['trainer','venue','massage'].map(subjectType=>({subjectType,label:subjectType,monthlyRub:partnerCabinet?490:990,yearlyRub:partnerCabinet?4900:9900,standardMonthlyRub:990,standardYearlyRub:9900,npdMonthlyRub:490,npdYearlyRub:4900,promotionRub:299,promotionDays:7,revision:1})),subscriptions:[]};break;
    case '/sport-id/trainers':{
     const trainers=Array.from({length:5},(_,i)=>({id:'trainer-fixture-'+i,name:i===0?'Александр Александрович Петров':'Тренер '+(i+1),locationName:'Санкт-Петербург, Приморский район',...(i===0?{avatarAssetId:asset}:{}),publicConsentVersion:version,personalTrainer:{enabled:true,status:'verified',trainerLevel:i%2?'start':'pro',sports:['Бег','Футбол'],verifiedAt:launch,hourlyRate:2500+i*100,serviceDescription:'Индивидуальные тренировки, техника бега и общая физическая подготовка.',isPromoted:i===0}}));
     data={trainers:trainers.filter(t=>body().trainerLevel==='all'||t.personalTrainer.trainerLevel===body().trainerLevel),nextCursor:null};break;
    }
    case '/business/applications':{
     if(req.method()==='POST'){const {requestId,subjectType,city,confirmed,...details}=body();assert.equal(confirmed,true);const row={id:requestId,subjectType,city,details,status:'pending',revision:1,subjectId:null,response:'',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};partnerApplications=[row];data=row;}
     else data={cabinet:partnerCabinet,items:partnerApplications};break;
    }
    case '/business/cards':assert.ok(partnerCabinet);if(req.method()==='GET'){data={items:[partnerCard],selfService:true,pilotFrom:'2027-01-01T00:00:00+03:00',pilotUntil:'2027-03-31T00:00:00+03:00',pilotActive:false,videoPublicationEnabled:false};break;}throw Error('wrong method');
    case '/business/cards/save':{const input=body();assert.equal(input.subjectId,partnerCard.subjectId);assert.equal(input.revision,partnerCard.revision);assert.equal(input.changes.priceText,'1500 ₽ / час');assert.deepEqual(input.changes.coordinates,{lat:48.48,lng:135.07});partnerCard={...partnerCard,revision:partnerCard.revision+1,card:{...partnerCard.card,...input.changes},published:input.published};data=partnerCard;break;}
    case '/business/dashboard':assert.ok(partnerCabinet);data={entries:[],nextCursor:null,generatedAt:new Date().toISOString(),metricsMeaning:'deduplicated_interactions_not_confirmed_sales'};break;
    case '/presentation':data={items:contentLive?[{slot:'tour.activity',revision:1,tag:'Активность',title:'Новый пульт на старте',body:'Начни с выбора активности.'},{slot:'banner.home',revision:1,title:'СПОРТ В ГОРОДЕ\nВЫБИРАЙ РИТМ',body:'Находи свою команду и выбирай занятия рядом.'}]:[],uiControls,appHome,sportsCatalog};break;
    case '/analytics/pulse':{
     const b=body();
     assert.deepEqual(Object.keys(b).sort(),['activeSeconds','seq','sessionId']);
     assert.equal(b.seq,pulses++);
     assert.equal(b.activeSeconds,0);
     data={ok:true};break;
    }
    case '/auth/offer':data={goals:[7,14,28],trialDays:30};break;
    case '/auth/register':{const b=body();assert.equal(b.referralCode,'SB78R-0123456789ABCDEFABCD');assert.equal(b.email,'fixture@example.test');data={status:'confirmation_required',intentId:'12345678-1234-1234-1234-123456789012'};break;}
    case '/auth/confirm':{const b=body();assert.equal(b.intentId,'12345678-1234-1234-1234-123456789012');assert.equal(b.otp,'123456');data={uid,accessToken:'fixture-access',refreshToken:'fixture-refresh',expiresIn:3600};break;}
    case '/auth/login':assert.equal(body().referralCode,undefined);data={uid,accessToken:'fixture-access',refreshToken:'fixture-refresh',expiresIn:3600};break;
    case '/auth/me':data={uid,name:profile.name,city:profile.cityId==='khb'?'Хабаровск':'Санкт-Петербург'};break;
    case '/profile/me':data={profile};break;
    case '/profile/update':profile={...profile,...body().updates};data={profile};break;
    case '/profile/consent':{
     const input=body();
     if(input.operation==='grant'){assert.equal(input.confirmed,true);assert.equal(input.version,version);grants++;consent={active:true,version,groups:input.groups,grantedAt:launch,revokedAt:''};}
     if(input.operation==='revoke')consent={active:false,version,groups:[],grantedAt:launch,revokedAt:until};
     data={ok:true,version,consent};break;
    }
    case '/images/profile':if(req.method()==='POST'){assert.equal(body().revision,photos.revision);photoWrites++;photos={...body(),revision:photos.revision+1};}data=photos;break;
    case '/images/upload/avatar':assert.equal(req.headers()['content-type'],'image/png');assert.ok(req.postDataBuffer()?.length);uploads++;data={id:asset,purpose:'avatar',mediaType:'image',mimeType:'image/jpeg',bytes:jpeg.length};break;
    case '/images/upload/portfolio':assert.equal(req.headers()['content-type'],'image/png');assert.ok(req.postDataBuffer()?.length);portfolioUploads++;data={id:portfolioUploads===1?portfolioAsset:portfolioAsset2,purpose:'portfolio',mediaType:'image',mimeType:'image/jpeg',bytes:jpeg.length};break;
    case '/images/read/'+portfolioAsset2:
    case '/images/read/'+portfolioAsset:
    case '/images/read/'+asset:await route.fulfill({status:200,contentType:'image/jpeg',body:jpeg});return;
    case '/referrals/state':if(referralFailure){await route.fulfill({status:503,json:{error:'REFERRAL_UNAVAILABLE'}});return;}data=referralState();break;
    case '/referrals/code':assert.equal(req.method(),'POST');assert.deepEqual(body(),{});assert.equal(referralEnabled,true);referralCodeWrites++;referralCode='SB78R-0123456789ABCDEFABCD';data=referralState();break;
    case '/sport-id/state':data={...sportState,ascent:ascentState()};break;
    case '/sport-id/ascent/claim':assert.deepEqual(req.postDataJSON(),{});assert.equal(ascentState().eligible,true);assert.equal(ascentEnabled,true);ascentClaims++;ascentReward??={grantedAt:'2027-01-02T00:00:00Z',premiumUntil:'2027-04-12T00:00:00Z',merchStatus:'pending'};data={ascent:ascentState(),premiumUntil:ascentReward.premiumUntil};break;
    case '/sport-id/claim':{
     assert.equal(req.method(),'POST');assert.deepEqual(body(),{});medalRequests++;
     const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
     const rewardGiven=sportState.progress.lastClaimDayKey!==day;
     if(rewardGiven){sportState.progress.lastClaimDayKey=day;sportState.progress.cycleDays++;sportState.progress.totals.gold++;sportState.medals++;}
     data={progress:sportState.progress,medals:sportState.medals,streak:sportState.progress.cycleDays,rewardGiven,promoted:false,newTier:'gold',promo:null};break;
    }
    case '/premium/state':data=premiumState;break;
    case '/checkout/start':{const q=body();assert.equal(premiumState.checkoutAvailable,true);assert.equal(q.product,'premium');assert.equal(q.plan,'monthly');assert.equal(q.amountRub,850);assert.equal(q.pricingRevision,2);data={requestId:q.requestId,amountRub:q.amountRub,currency:'RUB',url:'https://sportbuddy78.pro/pay/'+'a'.repeat(64),expiresAt:new Date(Date.now()+60000).toISOString()};break;}
    case '/rewards/state':data={...(width===320?{boxTrialDays:35,boxGoals:[5,16,31]}:{}),boxAsOf:trialTransition&&trialReads++>0?'2027-01-15T00:00:02.000Z':'2027-01-15T00:00:00.000Z',boxEligibleUntil:until,boxWelcomeUntil:trialTransition&&trialReads===1?'2027-01-15T00:00:01.500Z':null,claimedBoxTiers:boxClaimed?[7,14]:[14],rewardItems:boxClaimed?[newGift,oldGift]:[oldGift],totalWorkouts:14,boxEnabled:true,premium:true,boxPaidUntil:until,launchAt:launch,availableBoxTiers:boxReady&&!boxClaimed?[7]:[]};break;
    case '/rewards/fulfillment':{
     const input=body();assert.equal(input.id,oldGift.id);assert.equal(input.revision,oldGift.fulfillment.revision);
     assert.ok(['received','reported'].includes(input.action));if(input.action==='reported')assert.equal(input.reason,'terms_mismatch');
     oldGift.fulfillment={status:input.action==='reported'?'needs_help':'received',revision:input.revision+1,actor:'owner',reason:input.reason??null,message:null,updatedAt:launch};
     oldGift.usage={confirmed:false,revision:0,updatedAt:null};
     data={id:oldGift.id,fulfillment:oldGift.fulfillment,changed:true};break;
    }
    case '/rewards/usage':{
     const input=body();assert.equal(input.id,oldGift.id);assert.equal(input.fulfillmentRevision,oldGift.fulfillment.revision);assert.equal(input.revision,oldGift.usage.revision);assert.equal(typeof input.confirmed,'boolean');
     oldGift.usage={confirmed:input.confirmed,revision:input.revision+1,updatedAt:launch};data={id:oldGift.id,fulfillmentRevision:input.fulfillmentRevision,usage:oldGift.usage,changed:true};break;
    }
    case '/rewards/box':assert.equal(boxReady,true);assert.equal(boxClaimed,false);boxRequests++;boxClaimed=true;data={claimedBoxTiers:[7,14],rewardItems:[newGift,oldGift],reward:newGift,promo:null,alreadyClaimed:false};break;
    case '/rewards/promos':data={promos:[]};break;
    case '/images/upload/feed-image':assert.equal(req.headers()['content-type'],'image/png');assert.ok(req.postDataBuffer()?.length);feedUploads++;data={id:feedAsset,purpose:'feed-image',mediaType:'image',mimeType:'image/jpeg',bytes:jpeg.length};break;
    case '/images/read/'+feedAsset:feedReads++;await route.fulfill({status:200,contentType:'image/jpeg',body:jpeg});return;
    case '/feed/list':data={posts,nextCursor:null,retentionDays:30};break;
    case '/feed/create':{
     const input=body();assert.equal(profile.isVerified,false);assert.equal(profile.publicationEligible,true);assert.equal(premiumState.active,false);assert.equal(input.publicConsentConfirmed,true);assert.equal(input.publicConsentVersion,feedVersion);assert.equal(input.summary,true);
     const post={id:'post_12345678-1234-1234-1234-'+String(++created).padStart(12,'0'),authorId:uid,authorName:profile.name,authorAvatar:'',authorPlan:premiumState.subscriptionPlan,sportTag:input.sportTag,content:input.content,createdAt:new Date().toISOString(),format:'summary',commentsCount:0,likesCount:0,likedByViewer:false,...(input.mediaAssetId?{mediaAssetId:input.mediaAssetId,mediaType:'image'}:{})};
     if(input.mediaAssetId)assert.equal(input.mediaAssetId,feedAsset);
     posts.unshift(post);data={ok:true,post};break;
    }
    case '/feed/comments':{const input=body();data={postId:input.postId,comments:comments.filter(c=>c.postId===input.postId),nextCursor:null};break;}
    case '/feed/mutate':{
     const input=body(),post=posts.find(p=>p.id===input.postId);assert.ok(post);
     if(input.operation==='like'){post.likedByViewer=!post.likedByViewer;post.likesCount=post.likedByViewer?1:0;data={post,liked:post.likedByViewer};}
     else if(input.operation==='comment'){assert.equal(input.publicConsentConfirmed,true);assert.equal(input.publicConsentVersion,feedVersion);const comment={id:'comment-fixture',postId:post.id,authorId:uid,authorName:profile.name,authorAvatar:'',content:input.content,createdAt:new Date().toISOString()};comments.unshift(comment);post.commentsCount++;data={post,comment};}
     else if(input.operation==='remove'){posts=posts.filter(p=>p.id!==post.id);comments=comments.filter(c=>c.postId!==post.id);data={ok:true};}
     else throw Error('Unexpected feed operation');
     break;
    }
    case '/friends/list':data=graph;break;
    case '/friends/mutate':{assert.equal(premiumState.active,false);
     const input=body();assert.equal(input.targetUserId,otherId);
     if(input.operation==='send')graph={...graph,friendRequestsSent:[otherId]};
     else if(input.operation==='cancel')graph={...graph,friendRequestsSent:[]};
     else throw Error('Unexpected friend operation');
     data=graph;break;
    }
    case '/matches/state':data={likedUserIds:likedIds,matchIds};break;
    case '/matches/meetings':data={meetings:[],reliability:meetingPolicy};break;
    case '/matches/invitations':if(req.method()==='POST'){const input=body();assert.equal(input.targetUserId,otherId);assert.equal(input.version,inviteVersion);assert.ok(invite);if(input.operation==='leisure'){assert.equal(invite.status,'choice');invite={...invite,status:'pending',kind:'leisure',inviterId:uid};}else throw Error('Unexpected invitation action');data={invitation:invite};}else data={invitations:invite?[invite]:[]};break;
    case '/matches/mutate':{
     const input=body();assert.equal(input.targetUserId,otherId);assert.equal(input.operation,'like');matchAttempts++;
     if(limitMatch){await route.fulfill({status:409,json:{error:'SOCIAL_MATCH_LIMIT'}});return;}
     const isNewMatch=!matchIds.includes(otherId);likedIds=[otherId];matchIds=[otherId];if(isNewMatch)invite={targetUserId:otherId,version:inviteVersion,status:'choice',kind:null,inviterId:null,place:null};data={likedUserIds:likedIds,matchIds,isLiked:true,isMatch:true,isNewMatch};break;
    }
    case '/profiles/discover':assert.equal(body().city,'khb');data={profiles:otherProfiles};break;
    case '/profiles/related':data={profiles:otherProfiles.filter(p=>body().ids.includes(p.id))};break;
    case '/images/read/'+otherPhoto:otherReads++;if(!otherProfiles.some(p=>p.portfolioAssetIds?.includes(otherPhoto))){await route.fulfill({status:404,json:{error:'MEDIA_NOT_FOUND'}});return;}await route.fulfill({status:200,contentType:'image/jpeg',body:jpeg});return;
    case '/chats/direct/list':data={chats:directMessages.length?[{chatId:directId,targetUserId:otherId,updatedAt:directMessages[0].createdAt,unreadCount:0,isFriend:false,isMatch:true,isTrainer:false,lastMessage:directMessages[0]}]:[]};break;
    case '/chats/direct/history':assert.equal(body().targetUserId,otherId);assert.ok(matchIds.includes(otherId)&&invite.status==='accepted');data={chatId:directId,messages:directMessages,nextCursor:null};break;
    case '/chats/direct/typing-status':assert.equal(body().targetUserId,otherId);data={chatId:directId,typing:false};break;
    case '/chats/direct/typing':assert.equal(body().targetUserId,otherId);data={chatId:directId,typing:body().typing};break;
    case '/chats/direct/send':{assert.equal(premiumState.active,false);
     const input=body();assert.equal(input.targetUserId,otherId);assert.ok(matchIds.includes(otherId));assert.ok(input.requestId);assert.equal(input.text,'Контрольное личное сообщение');
     sendAttempts.push(input.requestId);
     if(!sendRequests.has(input.requestId)){sendRequests.add(input.requestId);directMessages.unshift({id:'dm_'+'b'.repeat(64),senderId:uid,text:input.text,createdAt:new Date().toISOString(),deletedAt:null,readAt:null,replyToId:null});}
     if(loseSendResponse){loseSendResponse=false;await route.abort('failed');return;}
     data={chatId:directId,message:directMessages[0]};break;
    }
    case '/notifications/list':data={notifications:[]};break;
    case '/trainings/home':data={trainings:[]};break;
    case '/trainings/list':{const {cityId,history,trainingId}=body();data={trainings:trainingRows.filter(t=>t.cityId===cityId&&(trainingId?t.id===trainingId:history?t.status!=='active'&&t.participantIds.includes(uid):t.status==='active'))};break;}
    case '/trainings/create':{const t=body().training;if(curatedEnabled){const venue=curated.venues.find(x=>x.id==='sb78-khb-iskra');assert.equal(t.venueId,venue.id);assert.equal(t.venueName,venue.card.name);assert.equal(t.address,venue.card.address);assert.equal(t.sport,'Футбол');assert.equal(t.venueRentalConfirmed,true);assert.equal(t.lat,venue.card.coordinates.lat);assert.equal(t.lng,venue.card.coordinates.lng);savedTraining={...t,id:'training_fixture_2',createdBy:uid,cityId:'khb',status:'active',participantIds:[uid],isCompleted:false,isOfficial:false,locationName:'Хабаровск'};trainingRows.push(savedTraining);data={training:savedTraining};break;}assert.equal(t.venueId,'test_venue');assert.equal(t.venueName,'Тестовый стадион');assert.equal(t.address,'Тестовый адрес');assert.equal(t.sport,'Футбол');assert.equal(t.venueRentalConfirmed,true);assert.equal(t.lat,59.94);assert.equal(t.lng,30.31);assert.equal(t.title,'Контрольная тренировка');savedTraining={...t,id:'training_fixture_1',createdBy:uid,cityId:'spb',status:'active',participantIds:[uid],isCompleted:false,isOfficial:false,locationName:'Санкт-Петербург'};trainingRows.push(savedTraining);data={training:savedTraining};break;}
    case '/trainings/weekly-credits':data={complete:true,knownCompleted:0,completed:0,since:'2026-12-10T00:00:00Z',asOf:'2026-12-17T00:00:00Z'};break;
    case '/trainings/inbox':data={groups:[],hasMore:false};break;
    case '/city/meetings/inbox':case '/city/meetings/archive':data={meetings:[],hasMore:false};break;
    case '/city/meetings/list':data={meetings:[],canAttend:false};break;
    case '/business/event':data={ok:true};break;
    case '/places/list':data={authoritative:true,items:recoveryEnabled&&body().subjectType==='massage'?recovery.places.filter(x=>x.city===body().city&&x.card.isPublished).map(x=>({...x.card,id:x.id,isPromoted:false})):curatedEnabled&&body().subjectType==='venue'?curated.venues.filter(x=>x.city===body().city).map(x=>({...x.card,id:x.id,isPromoted:false})):body().city==='spb'&&body().subjectType==='venue'?[{id:'test_venue',name:'Тестовый стадион',address:'Тестовый адрес',sports:['Футбол'],isPublished:true,isPromoted:false,status:'curated',coordinates:{lat:59.94,lng:30.31}}]:[],nextCursor:null};break;
    case '/city/catalog':{const input=body();matchCatalogLoads.push(input.kind);data={authoritative:true,kind:input.kind,city:input.city,items:curatedEnabled?[...curated.directory,...(input.city==='khb'&&input.kind==='event'?[{city:'khb',kind:'event',card:khbEvent}]:[])].filter(x=>x.city===input.city&&x.kind===input.kind&&(!input.eventId||x.card.id===input.eventId)).map(x=>normalizeCityDirectoryCard(x.kind,x.card,{city:x.city})):[],nextCursor:null};break;}
    case '/partners/feed':data={visible:false,partners:[]};break;
    case '/stories/list':data={videoEnabled:true,stories:Array.from({length:5},(_,i)=>({id:String(i+1).repeat(64),authorId:'12345678-1234-1234-1234-1234567890'+String(31+i),authorName:['Александр Александрович','Мария','Иван','Софья','Дмитрий'][i],avatarAssetId:null,mediaAssetId:asset,mediaType:'image',caption:'',createdAt:Date.now()-60000,expiresAt:Date.now()-60000+86400000})).map(x=>({...x,expiresAt:x.createdAt+86400000}))};break;
    default:unknown.push(path);await route.fulfill({status:404,json:{error:'NOT_FOUND'}});return;
   }
   await route.fulfill({status:path.startsWith('/images/upload/')?201:200,json:data});
  });
  const nav=page.getByRole('navigation',{name:'Основная навигация'});
  const check=async label=>{
   await page.evaluate(async()=>{await document.fonts.ready;});
   const geometry=await page.evaluate(()=>{
    const vw=document.documentElement.clientWidth;
    const selectors='.stage-content,.stage-profile-editor,.stage-profile-photos,.stage-portfolio,.stage-consent,.stage-consent-option,.sb-chat-search,.sb-chat-empty,.stage-profile .sb-profile-nav,.stage-guide,.stage-guide-copy,.sb-box-tiers,.sb-box-examples,.sb-box-victory,.sb-victory-result,.sb-venue-detail,.sb-venue-detail-stack,.sb-catalog-identity,.sb-catalog-contact-grid,.sb-directory-detail,.sb-directory-grid,.stage-activity-actions,.stage-training-wizard,.stage-wizard-fields,.stage-wizard-footer,.stage-wizard-preview,.stage-city-meetings,.stage-training-list,.stage-training-card,.stage-training-card-button,.stage-training-sport-head,.stage-training-detail,.stage-training-facts,.stage-training-capacity,.stage-training-actions,.stage-home-stories,.sb-elite-shortcuts,.stage-home-events,.stage-home-events-toggle,.stage-home-events-panel:not([hidden]),.stage-home-events-period,.stage-home-events-sports,.stage-activity-dock,.stage-ascent,.stage-ascent-map,.stage-ascent-next,.stage-ascent-road,.stage-ascent-road-level,.stage-ascent-cycle,.stage-profile-utilities,.stage-profile-feature,.stage-premium-root,.stage-premium-hero,.stage-premium-perks,.stage-premium-plans,.stage-reward-grid,.stage-legal,.stage-legal-group,.stage-city-map,.stage-map-filters';
    const overflow=[...document.querySelectorAll(selectors)].filter(el=>el.getBoundingClientRect().right>vw+2||el.getBoundingClientRect().left< -2||el.scrollWidth>el.clientWidth+3).map(el=>({
     cls:el.className,client:el.clientWidth,scroll:el.scrollWidth,
     children:[...el.querySelectorAll('*')].filter(n=>{
      const r=n.getBoundingClientRect(),p=el.getBoundingClientRect();
      if(!r.width||n.closest('.stage-portfolio-rail,.sb-chat-filters,.sb-people-filters,.sb-activity-chips,.sb-story-row,[hidden]'))return false;
      return r.right>p.right+2||r.left<p.left-2||n.scrollWidth>n.clientWidth+3&&n instanceof HTMLElement&&getComputedStyle(n).overflowX==='visible';
     }).slice(0,16).map(n=>({tag:n.tagName,cls:typeof n.className==='string'?n.className:'svg',text:n.textContent?.trim().slice(0,70),width:Math.round(n.getBoundingClientRect().width),client:n.clientWidth,scroll:n.scrollWidth,wrap:getComputedStyle(n).flexWrap,display:getComputedStyle(n).display}))
    }));
    const rail=document.querySelector('.stage-bottom-nav')?.getBoundingClientRect();
    const main=document.querySelector('.stage-content')?.getBoundingClientRect();
    if(vw>=1200&&main&&rail&&(rail.right>main.left-4||rail.left<0||rail.bottom>innerHeight+1)){
     throw Error('Navigation overlaps content or viewport '+JSON.stringify({rail,main}));
    }
    return {viewport:vw,scroll:document.documentElement.scrollWidth,body:document.body.scrollWidth,overflow};
   });
   if(await page.locator('[role="dialog"]:visible,dialog[open]').count()){
    await page.waitForTimeout(380);
    await page.screenshot({path:join(out,width+'-'+label+'-visible.png')});
   }
   await page.screenshot({path:join(out,width+'-'+label+'.png'),fullPage:true});
   assert.ok(geometry.scroll<=geometry.viewport+2&&geometry.body<=geometry.viewport+2&&!geometry.overflow.length,label+' overflow: '+JSON.stringify(geometry));
  };
  const confirmExit=page.getByRole('dialog',{name:'Выйти из аккаунта?'});
  const exitToLogin=async()=>{
   await nav.getByRole('button',{name:'Профиль',exact:true}).click();
   await page.locator('.stage-profile-logout').click();
   await confirmExit.waitFor();
   await check('exit-confirm');
   await confirmExit.getByRole('button',{name:'Выйти',exact:true}).click();
   await page.getByRole('button',{name:'Войти по e-mail',exact:true}).waitFor();
   assert.equal(await nav.count(),0);
   assert.equal(await page.locator('input[type=email]').inputValue(),'');
   assert.equal(await page.locator('input[type=password]').inputValue(),'');
   await page.waitForFunction(()=>window.scrollY===0);
   await check('signed-out');
  };
  try{
   const viaInvite=width===320||width===768;
   await page.goto(viaInvite?origin+'/invite?ref=SB78R-0123456789ABCDEFABCD':origin);
   if(viaInvite){
    await page.getByLabel('Код приглашения (необязательно)').waitFor();
    assert.equal(await page.getByLabel('Код приглашения (необязательно)').inputValue(),'SB78R-0123456789ABCDEFABCD');assert.equal(new URL(page.url()).search,'');await check('invite-registration-prefill');
    if(width===768)await page.getByRole('button',{name:'Войти',exact:true}).click();
   }
   await page.locator('input[type=email]').waitFor();
   if(width===360){
    assert.equal(await page.evaluate(async()=>{
     const img=new Image();img.src=document.querySelector('link[rel=icon][type="image/png"]').href;
     await img.decode();return img.naturalWidth;
    }),120);
    const ico=await page.request.get(origin+'/favicon.ico');
    assert.equal((await ico.body()).subarray(0,6).toString('hex'),'000001000300');
   }
   {
    await page.getByRole('button',{name:'Без аккаунта'}).click();
    assert.ok(await page.locator('.sb-guest-categories button span').evaluateAll(nodes=>nodes.length===3&&nodes.every(n=>n.getBoundingClientRect().height<=parseFloat(getComputedStyle(n).lineHeight)+1&&n.scrollWidth<=n.parentElement.clientWidth)));
    await page.getByRole('button',{name:'Восстановление',exact:true}).click();
    await page.getByRole('heading',{name:'Восстановление',exact:true}).waitFor();
    await page.getByRole('button',{name:'Афиша'}).click();
    await page.getByRole('button',{name:'Места города'}).click();
    await page.getByRole('heading',{name:'Места города'}).waitFor();
    await check('guest-city');
    await page.getByRole('button',{name:'К форме'}).click();
    await page.getByRole('button',{name:'Показать пароль'}).click();
    await page.getByRole('button',{name:'Скрыть пароль'}).click();
   }
   await page.locator('input[type=email]').fill('fixture@example.test');
   await page.locator('input[type=password]').fill('Fixture123456');
   await check('login');
   const automaticMedal=page.waitForResponse(r=>new URL(r.url()).pathname==='/stage-api/sport-id/claim'&&r.ok());
   if(width===320){
    await page.getByLabel('Имя',{exact:true}).fill('Иван Спортсмен');
    await page.getByLabel('Мне исполнилось 18 лет').check();await page.getByLabel('Принимаю условия использования').check();await page.getByLabel('Согласен на обработку персональных данных').check();
    await page.getByRole('button',{name:'Получить код',exact:true}).click();
    await page.getByLabel(/Код из письма на/).waitFor();await check('email-confirmation');await page.getByLabel(/Код из письма на/).fill('123456');await page.getByRole('button',{name:'Подтвердить',exact:true}).click();
   }else await page.getByRole('button',{name:'Войти по e-mail',exact:true}).click();
   await page.getByText('Твой момент — первый',{exact:true}).waitFor();
   await automaticMedal;assert.equal(medalRequests,1);
   const tourDialog=page.getByRole('dialog',{name:'Обзор SportBuddy78'});
   await tourDialog.getByText('Твой пульт на старте').waitFor();
   if(width===320){contentLive=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await tourDialog.getByText('Новый пульт на старте').waitFor();}
   await tourDialog.locator('img').evaluate(img=>img.decode());
   assert.ok((await tourDialog.locator('img').getAttribute('src')).includes('/elite/cities/khb-activity.webp'));
   await tourDialog.getByText('Хабаровск',{exact:true}).waitFor();
   assert.ok(await tourDialog.locator('.sb-tour-controls').getByText('1 / 8',{exact:true}).isVisible());
   assert.ok(await tourDialog.evaluate(el=>{const close=el.querySelector('[aria-label="Закрыть"]').getBoundingClientRect(),next=el.querySelector('.sb-tour-controls button:last-child').getBoundingClientRect();return close.top>=0&&close.bottom<=innerHeight&&next.top>=0&&next.bottom<=innerHeight;}),'Tour controls remain on-screen');
   await check('welcome-dock');
   if(width===320||width===1440){
    for(let i=1;i<=5;i++){
     await tourDialog.getByRole('button',{name:'Далее',exact:true}).click();
     await tourDialog.locator('img').evaluate(img=>img.decode());
    }
    await tourDialog.getByText('Три цели для старта').waitFor();
    await check('welcome-box');
    await tourDialog.getByRole('button',{name:'Далее',exact:true}).click();
    await tourDialog.getByText('Одна медаль за вход в день по московскому времени.').waitFor();
    for(const tier of ['Бронза','Серебро','Золото'])await tourDialog.getByText(tier,{exact:true}).waitFor();
    await tourDialog.getByText('25 из 30 дней + 14 подтверждённых тренировок',{exact:true}).waitFor();
    await tourDialog.getByText(/Подарочные дни не засчитываются для BOX/).waitFor();
    await check('welcome-medals');
    await tourDialog.getByRole('button',{name:'Далее',exact:true}).click();
    await tourDialog.getByText('Твоя вершина · уровень 30').waitFor();
    await tourDialog.getByText('203',{exact:true}).waitFor();
    await tourDialog.getByText('100',{exact:true}).waitFor();
    await tourDialog.getByText(/100 дней Premium и мерч SB78/).waitFor();
    await check('welcome-summit');
    await tourDialog.getByRole('button',{name:'Готово'}).click();
   }else await tourDialog.getByRole('button',{name:'Закрыть'}).click();
   await tourDialog.waitFor({state:'hidden'});
   if(width===360||width===412||width===768){
    await page.getByRole('button',{name:'Обзор SportBuddy78'}).click();
    const tool=width===360?'RUN':width===412?'Создать тренировку':'Моя история';
    await tourDialog.getByRole('button',{name:tool,exact:true}).click();
    const opened=page.getByRole('dialog',{name:tool==='RUN'?'SB78 RUN / BIKE':tool,exact:true});
    await opened.waitFor();
    if(width===412)page.once('dialog',d=>void d.accept());
    if(width===360)await page.keyboard.press('Escape');else await opened.getByRole('button',{name:'Закрыть',exact:true}).click();
    await opened.waitFor({state:'hidden'});
    await nav.getByRole('button',{name:'Главная',exact:true}).click();
    await page.getByText('Твой момент — первый',{exact:true}).waitFor();
    assert.equal(await tourDialog.count(),0);
   }
   if(desktop){
    // Separate responsive web smoke, using the same actual built app and API fixtures.
    await check('web-home');
    await nav.getByRole('button',{name:'Люди',exact:true}).click();
    await page.getByText('Нет доступных анкет',{exact:true}).waitFor();await check('web-people');
    await nav.getByRole('button',{name:'Активность',exact:true}).click();
    await page.getByText('Нет тренировок',{exact:true}).waitFor();await check('web-activity');
    await nav.getByRole('button',{name:'Профиль',exact:true}).click();
    await page.getByText('СПОРТИВНЫЙ ID',{exact:true}).waitFor();await check('web-profile');
    referralEnabled=true;trialTransition=width===360;
    await page.getByRole('navigation',{name:'Раздел Профиль'}).getByRole('button',{name:'Premium',exact:true}).click();
    const webReferral=page.getByRole('region',{name:'Приглашения и амбассадоры'});await webReferral.getByText('9 / 10',{exact:true}).waitFor();await webReferral.getByText(/По вашим условиям: минимум 2 разных фото, 3 дня/).waitFor();await webReferral.getByText('3+ уникальных фото',{exact:true}).waitFor();await webReferral.getByText('4 дня с медалью',{exact:true}).waitFor();assert.equal(await webReferral.getByRole('button',{name:'Подать заявку'}).isEnabled(),false);assert.equal(await webReferral.getByLabel('Тестовая ссылка',{exact:true}).inputValue(),origin+'/invite?ref=SB78R-0123456789ABCDEFABCD');await webReferral.getByRole('button',{name:'Показать QR-код'}).click();await webReferral.getByRole('img',{name:'QR-код приглашения'}).waitFor();await check('web-referral-qr');await webReferral.getByRole('button',{name:'Скрыть QR-код'}).click();await check('web-referral-progress');
    const plans=page.locator('.stage-premium-plans');
    await plans.getByText('790 ₽',{exact:true}).waitFor();
    // Simulate an administrator changing tariffs on the server, no rebuilt web or APK assets.
    premiumState={...premiumState,pricingRevision:2,plans:[{...premiumState.plans[0],rubles:850,amount:'850.00'},{...premiumState.plans[1],rubles:6400,amount:'6400.00'}]};
    await page.getByRole('button',{name:'Обновить',exact:true}).click();
    await plans.getByText('850 ₽',{exact:true}).waitFor();
    await plans.getByText(new Intl.NumberFormat('ru-RU').format(6400)+' ₽',{exact:true}).waitFor();
    assert.equal(await plans.getByText('790 ₽',{exact:true}).count(),0);
    assert.equal(await plans.getByRole('button',{name:'Оплата недоступна'}).first().isEnabled(),false);
    premiumState={...premiumState,checkoutAvailable:true};await page.getByRole('button',{name:'Обновить',exact:true}).click();
    await plans.getByRole('button',{name:'Оформить Premium'}).first().click();
    await plans.getByRole('button',{name:'Открыть страницу оплаты'}).waitFor();
    await plans.getByText('К оплате: 850 ₽.',{exact:false}).waitFor();await check('web-premium-checkout');
    // No browser transition or real payment is performed by this fixture.
    premiumState={...premiumState,checkoutAvailable:false};await page.getByRole('button',{name:'Обновить',exact:true}).click();
    await plans.getByRole('button',{name:'Оплата недоступна'}).first().waitFor();
    await check('web-premium');
    curatedEnabled=true;
    // The renderer is shared with production. Exercise its production-only
    // automatic street map policy, while intercepting all tile requests.
    await page.evaluate(()=>{let marker=document.querySelector('meta[name="sb78-build-scope"]');if(!marker){marker=document.createElement('meta');marker.name='sb78-build-scope';document.head.append(marker);}marker.content='migrated-production';});
    let visibleTileRequests=0;
    await page.route('https://tile.openstreetmap.org/**',async route=>{assert.match(new URL(route.request().url()).pathname,/^\/\d+\/\d+\/\d+\.png$/);visibleTileRequests++;await route.fulfill({status:200,contentType:'image/png',body:png});});
    await nav.getByRole('button',{name:'Город',exact:true}).click();
    await page.getByRole('button',{name:'Карта',exact:true}).click();
    const webMap=page.locator('.stage-city-map');
    await webMap.locator('img.leaflet-tile-loaded').first().waitFor();
    assert.ok(visibleTileRequests>0,'Street tiles must load on opening the production map without a second click');
    assert.ok(await webMap.locator('.leaflet-control-attribution').getByText('OpenStreetMap contributors').isVisible());
    await webMap.getByRole('button',{name:'Отключить внешнюю карту',exact:true}).click();
    await webMap.locator('img.leaflet-tile').first().waitFor({state:'detached'});
    await webMap.getByRole('button',{name:'Загрузить карту улиц',exact:true}).click();
    await webMap.locator('img.leaflet-tile-loaded').first().waitFor();
    await webMap.getByRole('button',{name:/Катки 1/}).click();
    await webMap.getByText('На карте: 1 из 1',{exact:true}).waitFor();
    await webMap.locator('.stage-map-pin').first().waitFor();await check('web-city-map');
    await page.getByRole('button',{name:'Каталог',exact:true}).click();
    await page.locator('.sb-city-banner[data-category=trainers]').click();
    const webTrainerTrack=page.getByRole('region',{name:'Карусель тренеров'});
    await webTrainerTrack.waitFor();await webTrainerTrack.scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('.sb-trainer-portrait img')?.naturalWidth>0);
    assert.equal(await webTrainerTrack.locator('.sb-trainer-portrait').count(),5);
    assert.ok(await webTrainerTrack.evaluate(e=>[...e.querySelectorAll('.sb-trainer-portrait')].every(c=>{const r=c.getBoundingClientRect();return Math.abs(r.width/r.height-9/16)<.02;})));
    await check('web-trainer-carousel');
    await webTrainerTrack.getByRole('button',{name:'Карточка тренера'}).first().click();await page.getByRole('button',{name:'Отправить заявку',exact:true}).waitFor();await check('web-trainer-detail');

    await nav.getByRole('button',{name:'Главная',exact:true}).click();
    await page.getByText('Твой момент — первый',{exact:true}).waitFor();
    await exitToLogin();
    assert.deepEqual(errors,[]);assert.deepEqual([...new Set(unknown)],[]);
    console.log('PASS web viewport '+width+' — login, navigation, responsive sections, dynamic server pricing, city map lifecycle');
    continue;
   }
   const stories=page.getByRole('region',{name:'Истории сообщества'});
   await stories.getByRole('button',{name:'Твоя история',exact:true}).waitFor();
   await stories.getByRole('button',{name:'Истории: Александр Александрович'}).waitFor();
   assert.equal(await stories.count(),1);
   assert.ok(await stories.evaluate(el=>!!(el.compareDocumentPosition(document.querySelector('.sb-elite-hero'))&Node.DOCUMENT_POSITION_FOLLOWING)));
   const storyLayout=await stories.evaluate(el=>({height:el.getBoundingClientRect().height,background:getComputedStyle(el).backgroundColor,border:getComputedStyle(el).borderTopWidth,scroll:el.querySelector('.sb-story-row').scrollWidth,width:el.querySelector('.sb-story-row').clientWidth}));
   assert.ok(storyLayout.height<=135&&storyLayout.background==='rgba(0, 0, 0, 0)'&&storyLayout.border==='0px'&&storyLayout.scroll>storyLayout.width,'Stories rail: '+JSON.stringify(storyLayout));
   assert.ok(await stories.getByRole('button',{name:'Твоя история',exact:true}).evaluate(el=>{const a=el.getBoundingClientRect(),b=el.querySelector('.sb-story-ring').getBoundingClientRect(),label=el.querySelector(':scope>span');return b.left>=a.left&&b.right<=a.right&&label.scrollHeight<=label.clientHeight+1;}));
   await check('home-stories');
   await stories.getByRole('button',{name:'Твоя история',exact:true}).click();
   await page.getByRole('dialog',{name:'Публикации SportBuddy78'}).getByRole('button',{name:'Закрыть',exact:true}).click();
   await page.getByRole('button',{name:'Места города',exact:true}).click();
   await page.locator('.sb-city-banner[data-category=places]').waitFor();
   assert.equal(await page.locator('.stage-places').count(),0);
   await nav.getByRole('button',{name:'Главная',exact:true}).click();
   await check('feed');
   if(width===320){
    const hero=page.locator('.sb-elite-hero[data-custom-copy]');
    await hero.getByText('ВЫБИРАЙ РИТМ').waitFor();
    assert.ok(await hero.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1),'Edited banner is clipped');
    const upcoming=page.getByRole('heading',{name:'Ближайшие тренировки',exact:true});await upcoming.waitFor();
    uiControls={revision:1,cities:{...uiControls.cities,khb:{...uiControls.cities.khb,homeUpcoming:false,rinks:false}}};
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await upcoming.waitFor({state:'hidden'});
    await nav.getByRole('button',{name:'Город',exact:true}).click();
    await page.locator('.sb-city-banner[data-category=places]').waitFor();assert.equal(await page.locator('.sb-city-banner[data-category=rinks]').count(),0);
    uiControls={revision:2,cities:defaultUiControls.cities};
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await page.locator('.sb-city-banner[data-category=rinks]').waitFor();
    await nav.getByRole('button',{name:'Главная',exact:true}).click();await upcoming.waitFor();
    appHome={revision:1,layout:{...defaultAppHome.layout,khb:['upcoming','actions','activity','shortcuts']},notices:{spb:null,khb:{title:'Контрольное объявление',body:'Тест расписания',kind:'important',startsAt:Date.now()-60000,endsAt:Date.now()+60000}}};
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await page.getByRole('complementary',{name:'Объявление SportBuddy78'}).getByText('Контрольное объявление').waitFor();
    assert.ok(await page.locator('.sb-elite-upcoming').evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector('.sb-elite-activity'))&Node.DOCUMENT_POSITION_FOLLOWING)));
    appHome={...defaultAppHome,revision:2};
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await page.getByRole('complementary',{name:'Объявление SportBuddy78'}).waitFor({state:'hidden'});
    sportsCatalog={revision:1,entries:[{name:'Бадминтон',active:true},...defaultSportsCatalog.entries]};
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));



   }
   const homeGuide=page.locator('[data-guide="home"]');
   const homeDismiss=homeGuide.getByRole('button',{name:'Понятно: Спорт. Люди. Город.',exact:true});
   const homeHelp=homeGuide.getByRole('button',{name:'Как это работает: Спорт. Люди. Город.',exact:true});
   await homeDismiss.waitFor();
   assert.equal(await homeDismiss.getAttribute('aria-expanded'),'true');
   await homeDismiss.click();
   assert.equal(await homeHelp.getAttribute('aria-expanded'),'false');
   assert.equal(await homeGuide.locator('.stage-guide-copy').isVisible(),false);
   await page.waitForFunction(uid=>JSON.parse(localStorage.getItem('sb78_stage_guides_v1:'+uid)||'[]').includes('home'),uid);
   await homeHelp.click();
   assert.equal(await homeGuide.locator('.stage-guide-copy').isVisible(),true);
   await homeDismiss.click();
   assert.equal(await homeHelp.getAttribute('aria-expanded'),'false');
   await check('guide-collapsed');
   await page.locator('.sb-feed-composer-main').click();
   const gate=page.getByRole('dialog',{name:'Публикации SportBuddy78'});
   await gate.waitFor();assert.equal(created,0);
   await page.waitForFunction(()=>{const el=document.querySelector('[role=dialog]');if(!el)return false;const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&r.width>innerWidth*.8&&el.contains(document.elementFromPoint(innerWidth/2,innerHeight/2));});
   await check('feed-access');
   await gate.getByRole('button',{name:'Закрыть',exact:true}).click();
   await gate.waitFor({state:'hidden'});
   await nav.getByRole('button',{name:'Профиль',exact:true}).click();
   await page.getByText('СПОРТИВНЫЙ ID',{exact:true}).waitFor();
   if(width===360){
    // Global Back restores a profile subpage before leaving the profile itself.
    const back=page.getByRole('button',{name:'Назад на предыдущий экран'});
    await page.getByRole('button',{name:'Редактировать профиль'}).click();await page.getByText('Информация о себе',{exact:true}).waitFor();
    await back.click();await page.getByRole('button',{name:'Редактировать профиль'}).waitFor();
    await page.waitForTimeout(380);await back.click();await page.getByText('Твой момент — первый',{exact:true}).waitFor();
    await nav.getByRole('button',{name:'Профиль',exact:true}).click();await page.getByText('СПОРТИВНЫЙ ID',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:/Кабинет партнёра/}).count(),0);
    await page.getByRole('button',{name:/Для бизнеса/}).click();
    await page.getByRole('heading',{name:'Как стать партнёром'}).waitFor();
    assert.equal(await page.getByRole('navigation',{name:'Разделы кабинета'}).count(),0);
    await page.getByRole('button',{name:'Подать заявку'}).click();
    await page.getByLabel('Статус бизнеса').selectOption('self_employed');
    await page.getByLabel('ФИО по данным ФНС').fill('Синтетический владелец');
    await page.getByLabel('ИНН (12 цифр)').fill('123456789012');
    assert.equal(await page.getByLabel(/ОГРНИП/).count(),0);
    await page.getByLabel('Статус бизнеса').selectOption('legal_entity');
    await page.getByLabel('ИНН (10 цифр)').waitFor();
    await page.getByLabel('ОГРН (13 цифр)').waitFor();
    await page.getByLabel('Статус бизнеса').selectOption('ip');
    await page.getByLabel('ОГРНИП (15 цифр)').waitFor();
    await page.getByLabel('Статус бизнеса').selectOption('self_employed');
    await page.getByLabel('ФИО по данным ФНС').fill('Синтетический владелец');
    await page.getByLabel('ИНН (12 цифр)').fill('123456789012');
    await page.getByLabel('Название бизнеса').fill('Синтетический клуб');
    await page.getByLabel('Адрес',{exact:true}).fill('Тестовый адрес 12');
    await page.getByLabel('Виды спорта (через запятую)').fill('Баскетбол');
    await page.getByLabel('Краткое описание').fill('Спортивный клуб для тестирования.');
    await page.getByLabel('Телефон или e-mail для связи с вами').fill('fixture@example.test');
    await page.getByRole('checkbox').check();
    await page.getByRole('button',{name:'Отправить заявку'}).click();
    await page.getByText('На проверке',{exact:true}).waitFor();
    assert.equal(await page.getByRole('navigation',{name:'Разделы кабинета'}).count(),0);
    await check('partner-application-pending');
    partnerCabinet=true;partnerApplications=partnerApplications.map(x=>({...x,status:'approved',subjectId:'partner-'+x.id,revision:2,response:'Проверено'}));
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await page.getByRole('heading',{name:'Кабинет партнёра'}).waitFor();
    await page.getByRole('navigation',{name:'Разделы кабинета'}).waitFor();
    const partnerGuide=page.getByRole('dialog',{name:'SPORTBUDDY78 BUSINESS'});await partnerGuide.waitFor();await partnerGuide.getByRole('button',{name:'Цены',exact:true}).click();
    await partnerGuide.getByText('Ваши цены — в ваших руках',{exact:true}).waitFor();await check('partner-guide-prices');await partnerGuide.getByRole('button',{name:'Закрыть подсказку'}).click();await partnerGuide.waitFor({state:'hidden'});
    await check('partner-application-approved');
    await page.getByRole('navigation',{name:'Разделы кабинета'}).getByRole('button',{name:'Карточки',exact:true}).click();
    await page.getByRole('button',{name:'Редактировать →'}).click();
    await page.getByLabel('Стоимость услуг',{exact:false}).fill('1500 ₽ / час');
    await page.getByLabel('Широта',{exact:true}).fill('48.48');await page.getByLabel('Долгота',{exact:true}).fill('135.07');
    await page.getByRole('button',{name:'Выбрать точку на карте'}).click();await page.locator('.sb-business .leaflet-marker-icon').waitFor();
    await check('partner-location-marker');
    await page.getByRole('button',{name:'Свернуть карту'}).click();
    await page.getByRole('button',{name:'Сохранить изменения',exact:true}).click();
    await page.getByText('Изменения сохранены в карточке городского каталога.',{exact:true}).waitFor();
    assert.equal(partnerCard.card.priceText,'1500 ₽ / час');assert.deepEqual(partnerCard.card.coordinates,{lat:48.48,lng:135.07});
    await check('partner-price-saved');
    await page.getByRole('button',{name:'К профилю',exact:true}).click();
    await page.getByRole('button',{name:/Кабинет партнёра/}).waitFor();
    await page.getByRole('button',{name:/Пригласить друзей/}).waitFor();
   }
   const gold=page.getByRole('region',{name:'Золотой цикл'});
   await gold.getByText('Дни входа: 19 / 25',{exact:true}).waitFor();
   await gold.getByText('Подтверждённые тренировки: 10 / 14',{exact:true}).waitFor();
   await page.locator('.stage-ascent-map').scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>{const img=document.querySelector('.stage-ascent-map img');return img?.complete&&img.naturalWidth>0;});
   assert.equal(await page.locator('.stage-ascent-marker').getAttribute('data-level'),'5');
   assert.equal(await page.getByRole('progressbar',{name:'Медали до следующего уровня'}).getAttribute('value'),'5');
   assert.equal(await page.getByRole('progressbar',{name:'Медали до следующего уровня'}).getAttribute('max'),'7');
   await page.locator('.stage-ascent-map').screenshot({path:join(out,width+'-profile-ascent-map.png')});
   await page.getByRole('button',{name:'Все 30 уровней',exact:true}).click();
   assert.equal(await page.locator('.stage-ascent-road-level').count(),30);
   await page.locator('.stage-ascent-road-level').filter({has:page.getByText('Уровень 6',{exact:true})}).click();
   const goal=page.getByRole('dialog',{name:'Любитель · Уровень 6'});
   await goal.getByText('33 / 35 · Осталось 2 мед.',{exact:true}).waitFor();await goal.getByText('Подтверждённых тренировок · 7',{exact:true}).waitFor();await goal.getByText('14 / 7 · Выполнено',{exact:true}).waitFor();
   await goal.getByRole('button',{name:'Закрыть'}).click();
   await page.getByRole('button',{name:'Вершина, уровень 30'}).click();
   await page.getByText('Медалей за вход для уровня · 203').waitFor();await page.getByText('Подтверждённых тренировок · 100',{exact:true}).waitFor();
   await check('profile-level-goal');
   await page.getByRole('dialog').getByRole('button',{name:'Закрыть'}).click();
   await check('profile-ascent-road');
   await page.getByRole('button',{name:'Свернуть маршрут',exact:true}).click();
   if(width===360){
    const prior=structuredClone(sportState);sportState.medals=203;sportState.progress.totals.gold=203-sportState.progress.totals.bronze-sportState.progress.totals.silver;ascentEnabled=true;ascentWorkoutsOverride=99;
    await nav.getByRole('button',{name:'Главная',exact:true}).click();await nav.getByRole('button',{name:'Профиль',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.stage-ascent-marker')?.getAttribute('data-level')==='29');
    assert.equal(await page.getByRole('button',{name:'Получить награду вершины'}).count(),0);await page.getByText('Ещё 1 трен.',{exact:true}).waitFor();
    ascentWorkoutsOverride=100;await nav.getByRole('button',{name:'Главная',exact:true}).click();await nav.getByRole('button',{name:'Профиль',exact:true}).click();await page.getByRole('button',{name:'Получить награду вершины'}).click();await page.getByText(/100 дней начислено/).waitFor();await page.getByText('Мерч: Ожидает подготовки.',{exact:true}).waitFor();assert.equal(ascentClaims,1);assert.equal(await page.getByRole('button',{name:'Получить награду вершины'}).count(),0);await check('profile-ascent-summit-award');
    Object.assign(sportState,prior);ascentWorkoutsOverride=null;ascentEnabled=false;ascentReward=null;await nav.getByRole('button',{name:'Главная',exact:true}).click();await nav.getByRole('button',{name:'Профиль',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.stage-ascent-marker')?.getAttribute('data-level')==='5');
   }
   await page.locator('.stage-profile-partner').scrollIntoViewIfNeeded();
   assert.ok(await page.locator('.stage-profile-partner').isEnabled());
   assert.ok(await page.locator('.stage-profile-bookings').isEnabled());
   await check('profile');
   // The direct profile entry must never open an empty page, even while the
   // administrator has disabled rewards, the API fails, or a code is not issued yet.
   referralFailure=true;
   await page.getByRole('button',{name:/Пригласить друзей/}).click();
   const invitePanel=page.getByRole('region',{name:'Приглашения и амбассадоры'});
   await invitePanel.getByText('Не удалось загрузить программу приглашений. Проверьте подключение и повторите.').waitFor();
   await check('invite-initial-error');
   referralFailure=false;
   await invitePanel.getByRole('button',{name:'Повторить загрузку'}).click();
   await invitePanel.getByText('Реферальная программа сейчас отключена. Персональные коды и бонусы пока недоступны.').waitFor();
   await invitePanel.getByText('ПРЕДВАРИТЕЛЬНЫЕ УСЛОВИЯ · НЕ АКТИВНЫ',{exact:true}).waitFor();
   await invitePanel.getByRole('region',{name:'Бонус за приглашение'}).waitFor();
   await invitePanel.getByRole('region',{name:'Условия подтверждения'}).waitFor();
   await invitePanel.getByRole('region',{name:'Амбассадорская программа'}).waitFor();
   assert.equal(await invitePanel.locator('.stage-referral-hero[data-preview=true]').count(),1);
   assert.equal(await invitePanel.locator('.stage-referral-hero-number strong').textContent(),'365');
   assert.equal(await invitePanel.locator('.stage-referral-benefit-grid>div').count(),2);
   assert.equal(await invitePanel.locator('.stage-referral-visual-steps li').count(),3);
   assert.equal(await invitePanel.getByRole('progressbar').count(),0);
   assert.equal(await invitePanel.getByRole('button',{name:'Подать заявку'}).count(),0);
   assert.ok(await invitePanel.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'disabled referral horizontal overflow');

   assert.equal(await invitePanel.getByText('Всего начислено Premium',{exact:true}).count(),0);
   assert.equal(await invitePanel.getByRole('button',{name:'Получить код приглашения'}).count(),0);
   assert.equal(referralCodeWrites,0);
   await check('invite-disabled');
   referralFailure=true;
   await invitePanel.getByRole('button',{name:'Проверить доступность'}).click();
   await invitePanel.getByRole('alert').waitFor();
   await check('invite-error');
   referralFailure=false;referralEnabled=true;referralCode=null;
   await invitePanel.getByRole('button',{name:'Проверить доступность'}).click();
   await invitePanel.getByRole('button',{name:'Получить код приглашения'}).click();
   assert.equal(await invitePanel.getByLabel('Ваш код').inputValue(),'SB78R-0123456789ABCDEFABCD');
   assert.equal(referralCodeWrites,1);
   assert.equal(await invitePanel.getByLabel('Тестовая ссылка',{exact:true}).inputValue(),origin+'/invite?ref=SB78R-0123456789ABCDEFABCD');
   assert.ok(await invitePanel.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'invite panel horizontal overflow');
   await invitePanel.getByText('В сроке подтверждения',{exact:true}).waitFor();
   await invitePanel.getByText('Срок истёк',{exact:true}).waitFor();
   await invitePanel.getByText(/Подарочные дни не засчитываются для BOX/).waitFor();
   await check('invite-issued');
   await nav.getByRole('button',{name:'Профиль',exact:true}).click();
   referralEnabled=true;
   await page.getByRole('navigation',{name:'Раздел Профиль'}).getByRole('button',{name:'Premium',exact:true}).click();
   await page.getByText('Эксклюзивно для Premium: BOX за подтверждённые тренировки.',{exact:true}).waitFor();
   if(trialTransition){
    const hero=page.locator('.sb-box-hero');
    await hero.getByText('Стартовый Premium',{exact:true}).waitFor();
    await hero.getByText('Оплаченный Premium',{exact:true}).waitFor();
    await page.getByText('Тренировки для BOX · 14',{exact:true}).waitFor();
    assert.equal(trialReads,2);assert.equal(boxRequests,0);
    trialTransition=false;
   }
   const referral=page.getByRole('region',{name:'Приглашения и амбассадоры'});await referral.getByText('9 / 10',{exact:true}).waitFor();await referral.getByText(/По вашим условиям: минимум 2 разных фото, 3 дня/).waitFor();await referral.getByText('3+ уникальных фото',{exact:true}).waitFor();await referral.getByText('4 дня с медалью',{exact:true}).waitFor();assert.equal(await referral.getByRole('button',{name:'Подать заявку'}).isEnabled(),false);assert.equal(await referral.getByLabel('Ваш код').inputValue(),'SB78R-0123456789ABCDEFABCD');assert.equal(await referral.getByLabel('Тестовая ссылка',{exact:true}).inputValue(),origin+'/invite?ref=SB78R-0123456789ABCDEFABCD');assert.equal(await referral.getByRole('button',{name:'Поделиться приглашением'}).count(),0);await referral.getByRole('button',{name:'Показать QR-код'}).click();await referral.getByRole('img',{name:'QR-код приглашения'}).waitFor();await check('referral-qr');await referral.getByRole('button',{name:'Скрыть QR-код'}).click();await check('referral-progress');
   await page.locator('.stage-premium-hero').getByText('Подписка активна',{exact:true}).waitFor();
   await page.getByText('Публикации и истории',{exact:true}).waitFor();
   await page.getByText('Больше взаимных симпатий',{exact:true}).waitFor();
   await page.getByText('Создание тренировок, участие, дружба, чаты после взаимного согласия, поиск людей и карта города.',{exact:true}).waitFor();
   assert.equal(await page.locator('.stage-reward-grid article').count(),5);
   const rewardArtUrls=new Map();
   for(const kind of ['tickets','premium','gear','discount','certificate']){
    const artwork=page.locator('.stage-reward-grid .stage-reward-'+kind);
    const art=await artwork.evaluate(el=>({url:getComputedStyle(el).backgroundImage.match(/url\("?([^")]+)"?\)/)?.[1],size:getComputedStyle(el).backgroundSize}));
    assert.ok(art.url,kind+' artwork missing');assert.equal(art.size,'cover');
    const url=new URL(art.url,origin);
    assert.equal(url.origin,new URL(origin).origin,'Reward photo must be local');
    const response=await context.request.get(url.href);
    assert.equal(response.status(),200);
    assert.match(response.headers()['content-type']||'',/^image\/webp/);
    const dimensions=await artwork.evaluate(async(el,src)=>{const img=new Image();img.src=src;await img.decode();return [img.naturalWidth,img.naturalHeight];},url.href);
    assert.deepEqual(dimensions,[384,384]);
    rewardArtUrls.set(kind,url.href);
   }
   assert.equal(new Set(rewardArtUrls.values()).size,5,'Each category needs its own photo');
   await check('premium-performance');
   const emptyBox=page.locator('.sb-box-tiers article').filter({hasText:'BOX 01'});
   if(width===320){
    assert.deepEqual(await page.locator('.sb-box-tiers article strong').allTextContents(),['5','16','31']);
    assert.ok(await page.locator('.sb-box-tiers article').nth(1).getByText('Открыт',{exact:true}).count()>0);
    await page.locator('.sb-box-tiers').screenshot({path:join(out,'box-remote-goals-320.png')});
   }
   assert.equal(await emptyBox.getByRole('button',{name:'Нет наград',exact:true}).isEnabled(),false);
   await page.getByText('НАГРАДЫ С РЕАЛЬНОЙ ПОЛЬЗОЙ',{exact:true}).waitFor();
   await page.getByText('Контрольный подарок',{exact:true}).click();
   await page.getByText('Получите у тестового организатора',{exact:false}).waitFor();
   await page.getByText(oldGift.benefit.summary,{exact:true}).waitFor();
   await check('box-quality');
   const oldReward=page.locator('details').filter({hasText:'Контрольный подарок'});
   await oldReward.getByRole('button',{name:'Сообщить о проблеме'}).click();
   await oldReward.getByRole('combobox').selectOption('terms_mismatch');
   await oldReward.getByRole('button',{name:'Отправить обращение'}).click();
   await oldReward.getByText('Обращение в поддержку',{exact:true}).first().waitFor();
   await oldReward.getByText('Условия отличаются от обещанных.',{exact:false}).waitFor();
   await check('box-support');
   page.once('dialog',d=>d.accept());
   await oldReward.getByRole('button',{name:'Подтвердить получение'}).click();
   await oldReward.getByText('Подтверждено вами',{exact:false}).waitFor();
   await check('box-received');
   page.once('dialog',d=>d.accept());
   await oldReward.getByRole('button',{name:'Я воспользовался подарком',exact:true}).click();
   await oldReward.getByText('Использование отмечено',{exact:true}).waitFor();
   await check('box-usage');
   page.once('dialog',d=>d.accept());
   await oldReward.getByRole('button',{name:'Отменить отметку',exact:true}).click();
   await oldReward.getByRole('button',{name:'Я воспользовался подарком',exact:true}).waitFor();
   boxReady=true;
   if(width===412)await page.emulateMedia({reducedMotion:'reduce'});
   await page.getByRole('button',{name:'Обновить',exact:true}).click();
   const audioBefore=await page.evaluate(()=>window.__sb78AudioContexts.length);
   await emptyBox.getByRole('button',{name:'Открыть',exact:true}).click();
   const ceremony=page.getByRole('dialog',{name:'SPORTBUDDY78 BOX'});
   await ceremony.waitFor();
   assert.equal(await page.evaluate(()=>window.__sb78AudioContexts.length),audioBefore,'No unrequested sound');
   if(width!==412){
    const soundOn=ceremony.getByRole('button',{name:'Включить звук',exact:true});
    await soundOn.click();
    await ceremony.getByRole('button',{name:'Выключить звук',exact:true}).waitFor();
    await page.waitForFunction(n=>window.__sb78AudioContexts.length===n+1&&window.__sb78AudioContexts[n]?.state==='running',audioBefore);
    if(width===360){
     await ceremony.getByRole('button',{name:'Выключить звук',exact:true}).click();
     await page.waitForFunction(n=>window.__sb78AudioContexts[n]?.state==='closed',audioBefore);
     await ceremony.getByRole('button',{name:'Включить звук',exact:true}).click();
     await page.waitForFunction(n=>window.__sb78AudioContexts.length===n+2&&window.__sb78AudioContexts[n+1]?.state==='running',audioBefore);
     await ceremony.getByRole('button',{name:'Пропустить анимацию'}).click();
     await page.waitForFunction(n=>window.__sb78AudioContexts[n+1]?.state==='closed',audioBefore);
    }else{
     await ceremony.locator('[data-phase="podium"]').waitFor();
     await page.waitForTimeout(650);
     await page.screenshot({path:join(out,width+'-box-podium.png')});
     await ceremony.locator('[data-phase="opening"]').waitFor();
     await page.waitForTimeout(1200);
     await page.screenshot({path:join(out,width+'-box-opening.png')});
    }
   }else{
    assert.equal(await ceremony.getByRole('button',{name:'Пропустить анимацию'}).count(),0);
    assert.equal(await ceremony.getByRole('button',{name:'Включить звук',exact:true}).count(),0);
   }
   await ceremony.getByText(newGift.title,{exact:true}).waitFor();
   const revealPhoto=await ceremony.locator('.sb-reward-art-discount').evaluate(el=>getComputedStyle(el).backgroundImage.match(/url\("?([^")]+)"?\)/)?.[1]);
   assert.ok(revealPhoto);assert.equal(new URL(revealPhoto,origin).href,rewardArtUrls.get('discount'));
   await ceremony.getByText('Ваша выгода · 50% скидки',{exact:true}).waitFor();
   await ceremony.getByText(newGift.benefit.summary,{exact:true}).waitFor();
   assert.equal(boxRequests,1);
   await check('box-ceremony');
   await page.screenshot({path:join(out,width+'-box-result-viewport.png')});
   await ceremony.getByRole('button',{name:'Готово',exact:true}).click();
   await ceremony.waitFor({state:'hidden'});
   await page.waitForFunction(n=>window.__sb78AudioContexts.slice(n).every(ctx=>ctx.state==='closed'),audioBefore);
   await emptyBox.getByRole('button',{name:'Открыт',exact:true}).waitFor();
   await page.getByText(newGift.title,{exact:true}).waitFor();
   await page.emulateMedia({reducedMotion:'no-preference'});
   await page.getByRole('button',{name:'К профилю',exact:true}).click();
   await page.getByRole('button',{name:'Право',exact:true}).click();
   await page.locator('.stage-legal-doc').first().waitFor();
   assert.equal(await page.locator('.stage-legal-group').first().locator('.stage-legal-doc').count(),8);
   await page.getByText('Политика обработки персональных данных',{exact:true}).click();
   await page.locator('.stage-legal-text').first().getByText('1. Оператор и область действия',{exact:true}).waitFor();
   await page.getByText('Политика обработки персональных данных',{exact:true}).click();
   await check('legal-documents');
   await page.getByRole('button',{name:'Настройки',exact:true}).click();
   await page.getByText('Публичный профиль выключен',{exact:true}).waitFor();
   await check('profile-edit');
   const usage=page.getByRole('checkbox',{name:'Статистика использования'});
   assert.equal(await usage.isChecked(),false);
   assert.equal(pulses,0);
   if(width===320){
    await page.bringToFront();
    const sent=page.waitForResponse(r=>r.url().endsWith('/analytics/pulse'));
    await usage.check();
    await sent;
    await usage.uncheck();
    assert.equal(pulses,1);
   }
   await page.locator('[data-guide="profileEdit"].is-expanded').waitFor();
   await page.locator('[data-guide="privacy"].is-expanded').waitFor();
   const choices=page.locator('.stage-consent-option input');
   assert.equal(await choices.count(),7);assert.equal(await page.locator('.stage-consent-option input:checked').count(),0);
   const grant=page.getByRole('button',{name:'Включить публичный профиль'});
   assert.equal(await grant.isEnabled(),false);
   await choices.first().check();assert.equal(await grant.isEnabled(),false);
   await page.locator('.stage-consent-confirm input').check();await grant.click();
   await page.getByText('Публичный профиль включён',{exact:true}).waitFor();
   assert.equal(grants,1);
   await check('consent');
   await page.getByRole('button',{name:'Отозвать согласие',exact:true}).click();
   await page.getByText('Публичный профиль выключен',{exact:true}).waitFor();
   await page.locator('.stage-profile input[type=file]').first().setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:png});
   await page.getByText('Фото сохранено.',{exact:true}).waitFor();assert.equal(uploads,1);assert.equal(photoWrites,1);assert.equal(photos.avatarAssetId,asset);
   await page.waitForFunction(()=>{const img=document.querySelector('.stage-header-avatar img');return img?.src.startsWith('blob:')&&img.complete&&img.naturalWidth>0;});
   await page.waitForFunction(()=>{const buttons=[...document.querySelectorAll('.sb-elite-header-actions button')],r=buttons.map(b=>b.getBoundingClientRect());return r.length===3&&r.every(x=>Math.abs(x.width-x.height)<1&&Math.abs(x.top-r[0].top)<1)&&r.every((x,i)=>i===0||x.left>=r[i-1].right)&&r[2].right<=innerWidth;});
   const avatarPhoto=page.locator('.stage-photo-row img');
   await page.waitForFunction(()=>{const img=document.querySelector('.stage-photo-row img');return img?.src.startsWith('blob:')&&img.complete&&img.naturalWidth===64;});
   assert.ok(await avatarPhoto.isVisible());
   const portfolioInput=page.locator('.stage-profile input[type=file]').nth(1);
   await portfolioInput.setInputFiles({name:'invalid.txt',mimeType:'text/plain',buffer:Buffer.from('invalid')});
   await page.getByRole('alert').filter({hasText:'Выберите фото JPEG, PNG или WebP'}).waitFor();
   assert.equal(portfolioUploads,0);assert.equal(photoWrites,1);
   await portfolioInput.setInputFiles({name:'portfolio.png',mimeType:'image/png',buffer:png});
   await page.waitForFunction(()=>{const img=document.querySelector('.stage-portfolio-rail img');return img?.src.startsWith('blob:')&&img.complete&&img.naturalWidth===64;});
   assert.equal(portfolioUploads,1);assert.equal(photoWrites,2);assert.deepEqual(photos.portfolioAssetIds,[portfolioAsset]);assert.equal(photos.avatarAssetId,asset);
   await check('profile-portfolio');
   const rail=page.getByLabel('Карусель фотографий');
   const card=rail.locator('[data-photo-id]').first();
   const rect=await card.boundingBox();assert.ok(rect&&rect.width>=190&&Math.abs(rect.width/rect.height-.8)<.03,'Portrait portfolio card geometry');
   assert.ok(await rail.evaluate(el=>el.scrollWidth>el.clientWidth),'Portfolio must scroll within its rail');
   await rail.getByRole('button',{name:'Открыть фото 1'}).click();
   const viewer=page.getByRole('dialog',{name:'Спортивное портфолио'});
   await viewer.waitFor();await page.waitForFunction(()=>{const img=document.querySelector('img[alt="Фото в полном размере"]');return img?.complete&&img.naturalWidth===64;});
   assert.equal(await viewer.getByRole('button',{name:'Следующее фото'}).isEnabled(),false);
   await viewer.getByRole('button',{name:'Закрыть'}).click({trial:true});
   const viewerLayout=await viewer.evaluate(el=>{const h=el.querySelector('.sb-stage-modal-header').getBoundingClientRect(),b=el.querySelector('.sb-stage-modal-body').getBoundingClientRect();return {headerBottom:h.bottom,bodyTop:b.top,dialogWidth:el.getBoundingClientRect().width};});
   assert.ok(viewerLayout.headerBottom<=viewerLayout.bodyTop+1&&viewerLayout.dialogWidth<=width+1,'Viewer header must not overlap photo area');
   await page.screenshot({path:join(out,width+'-portfolio-viewer.png'),fullPage:true});
   await viewer.getByRole('button',{name:'Закрыть'}).click();await viewer.waitFor({state:'hidden'});
   await portfolioInput.setInputFiles({name:'portfolio-second.png',mimeType:'image/png',buffer:png});
   await page.waitForFunction(()=>document.querySelectorAll('.stage-portfolio-rail [data-photo-id]').length===2);
   assert.equal(photoWrites,3);assert.deepEqual(photos.portfolioAssetIds,[portfolioAsset,portfolioAsset2]);
   await page.waitForFunction(()=>{const el=document.querySelector('.stage-portfolio-rail');return el&&el.scrollLeft>100;});
   await rail.getByRole('button',{name:'Открыть фото 2'}).click();
   await viewer.getByRole('button',{name:'Предыдущее фото'}).click();
   await viewer.getByText('Фото 1 из 2',{exact:true}).waitFor();
   await viewer.getByRole('button',{name:'Следующее фото'}).click();
   await viewer.getByText('Фото 2 из 2',{exact:true}).waitFor();
   await viewer.getByRole('button',{name:'Закрыть'}).click();await viewer.waitFor({state:'hidden'});
   const secondRemove=rail.locator('[data-photo-id]').nth(1).getByRole('button',{name:'Убрать фото'});
   await secondRemove.click({trial:true});
   const removeHit=await secondRemove.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));});
   assert.ok(removeHit,'Selected photo action must not be hidden by fixed navigation');
   page.once('dialog',d=>void d.accept());
   await secondRemove.click();
   await page.waitForFunction(()=>document.querySelectorAll('.stage-portfolio-rail [data-photo-id]').length===1);
   assert.equal(photoWrites,4);assert.deepEqual(photos.portfolioAssetIds,[portfolioAsset]);
   page.once('dialog',d=>void d.accept());
   await rail.getByRole('button',{name:'Убрать фото',exact:true}).click();
   await page.getByText('Фото убрано из профиля.',{exact:true}).waitFor();
   assert.equal(photoWrites,5);assert.deepEqual(photos.portfolioAssetIds,[]);assert.equal(photos.avatarAssetId,asset);
   assert.equal(await page.locator('.stage-portfolio-rail img').count(),0);
   if(width===320)await page.locator('.stage-profile-sports').getByRole('button',{name:'Бадминтон',exact:true}).waitFor();
   const football=page.locator('.stage-profile-sports').getByRole('button',{name:'Футбол',exact:true});
   const originalColor=await football.evaluate(e=>getComputedStyle(e).backgroundColor);
   await football.click();
   assert.equal(await football.getAttribute('aria-pressed'),'true');
   assert.notEqual(await football.evaluate(e=>getComputedStyle(e).backgroundColor),originalColor);
   await football.click();assert.equal(await football.getAttribute('aria-pressed'),'false');await football.click();
   await check('sports-selected');
   await page.getByLabel('О себе и целях').fill('Проверка адаптации профиля');
   await page.getByRole('button',{name:'Сохранить',exact:true}).click();
   await page.getByText('Изменения сохранены.',{exact:true}).waitFor();assert.equal(profile.bio,'Проверка адаптации профиля');
   assert.ok(profile.sports.includes('Футбол'));
   await page.getByRole('button',{name:'Обзор',exact:true}).first().click();
   await page.locator('.stage-about').getByText('Футбол',{exact:true}).waitFor();
   assert.ok(await page.evaluate(()=>document.querySelector('.stage-about').getBoundingClientRect().bottom<=document.querySelector('.sb-profile-medal-line').getBoundingClientRect().top+1));
   await check('profile-about');
   const logout=page.locator('.stage-profile-logout');
   await logout.scrollIntoViewIfNeeded();
   assert.ok(await logout.evaluate(el=>{const style=getComputedStyle(el),icon=el.querySelector('svg').getBoundingClientRect(),label=el.querySelector('span').getBoundingClientRect(),r=el.getBoundingClientRect();return style.display==='flex'&&style.backgroundColor==='rgb(180, 35, 59)'&&r.height>=44&&Math.abs(icon.top+icon.height/2-label.top-label.height/2)<3;}));
   await check('profile-logout');
   await logout.click();
   await confirmExit.getByRole('button',{name:'Остаться'}).click();
   await confirmExit.waitFor({state:'hidden'});
   assert.ok(await logout.isVisible());
   // Simulate completed profile eligibility from the server, without a verified-athlete badge.
   profile={...profile,publicationEligible:true};
   premiumState={...premiumState,active:false,betaFree:false,subscriptionPlan:'free',premiumUntil:null,effectiveUntil:null};
   const freePlan=page.waitForResponse(async r=>new URL(r.url()).pathname==='/stage-api/premium/state'&&r.ok()&&(await r.json()).active===false);
   await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
   await freePlan;
   await nav.getByRole('button',{name:'Главная',exact:true}).click();
   await page.getByText('Поделись своим спортивным моментом',{exact:true}).waitFor();
   await homeHelp.waitFor();
   assert.equal(await homeGuide.locator('.stage-guide-copy').isVisible(),false);
   await page.locator('.sb-feed-composer-main').click();
   let composer=page.getByRole('dialog',{name:'Новая запись'});
   await composer.locator('[data-guide="feed"].is-expanded').waitFor();
   await composer.locator('[data-guide="feed"]').getByRole('button',{name:/Понятно/}).click();
   await composer.getByLabel('Текст записи').fill('Контрольная спортивная запись');
   let publish=composer.getByRole('button',{name:'Опубликовать',exact:true});
   assert.equal(await publish.isEnabled(),false);
   await composer.getByRole('checkbox').check();
   await publish.waitFor();await page.waitForFunction(()=>{const el=document.querySelector('[role=dialog][aria-label="Новая запись"]');if(!el)return false;const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&getComputedStyle(el).opacity==='1';});
   await check('feed-composer');
   await publish.click();
   await composer.waitFor({state:'hidden'});
   const textPost=page.locator('article.sb-feed-post').filter({hasText:'Контрольная спортивная запись'});
   await textPost.waitFor();assert.equal(created,1);
   await textPost.getByRole('button',{name:'Отметить «Нравится»',exact:true}).click();
   await textPost.getByRole('button',{name:'Убрать отметку «Нравится»',exact:true}).waitFor();
   assert.equal(posts[0].likesCount,1);
   await textPost.getByRole('button',{name:'Убрать отметку «Нравится»',exact:true}).click();
   await textPost.getByRole('button',{name:'Отметить «Нравится»',exact:true}).waitFor();
   assert.equal(posts[0].likesCount,0);
   await textPost.getByRole('button',{name:'Комментарии',exact:true}).click();
   await textPost.getByLabel('Текст комментария').fill('Контрольный комментарий');
   page.once('dialog',d=>void d.accept());
   await textPost.getByRole('button',{name:'Отправить комментарий'}).click();
   await textPost.getByText('Контрольный комментарий',{exact:true}).waitFor();
   assert.equal(comments.length,1);
   await check('feed-comments');
   await page.locator('.sb-feed-composer-main').click();
   composer=page.getByRole('dialog',{name:'Новая запись'});
   await composer.getByLabel('Текст записи').fill('Контрольная фотография');
   await composer.getByLabel('Добавить фото или видео').setInputFiles({name:'feed.png',mimeType:'image/png',buffer:png});
   await composer.getByAltText('Фото для публикации').waitFor();
   await composer.getByRole('checkbox').check();
   await check('feed-photo-preview');
   await composer.getByRole('button',{name:'Опубликовать',exact:true}).click();
   await composer.waitFor({state:'hidden'});
   const photoPost=page.locator('article.sb-feed-post').filter({hasText:'Контрольная фотография'});
   await photoPost.waitFor();assert.equal(feedUploads,1);
   await photoPost.scrollIntoViewIfNeeded();
   assert.equal(await photoPost.getByRole('button',{name:'Показать фото',exact:true}).count(),0);
   await page.waitForFunction(()=>{const img=document.querySelector('img[alt="Фото публикации"]');return img?.src.startsWith('blob:')&&img.complete&&img.naturalWidth===64;});
   assert.equal(feedReads,1);
   await check('feed-photo');
   page.once('dialog',d=>void d.accept());
   await photoPost.getByRole('button',{name:'Удалить публикацию',exact:true}).click();
   await photoPost.waitFor({state:'detached'});
   page.once('dialog',d=>void d.accept());
   await textPost.getByRole('button',{name:'Удалить публикацию',exact:true}).click();
   await textPost.waitFor({state:'detached'});
   assert.equal(posts.length,0);assert.equal(comments.length,0);
   await page.locator('.sb-feed-stream-heading').getByRole('button',{name:'Обновить'}).click();
   await page.getByLabel('Публикаций пока нет').waitFor();
   await page.getByRole('button',{name:'Сообщения',exact:true}).first().click();
   await page.locator('.sb-chat-search').waitFor();
   await check('messages');
   await nav.getByRole('button',{name:'Люди',exact:true}).click();
   await page.getByText('Нет доступных анкет',{exact:true}).waitFor();
   await page.locator('[data-guide="people"].is-expanded').waitFor();
   await check('people');
   const myMeetings=page.getByRole('region',{name:'Мои встречи',exact:true});
   await myMeetings.getByText('Первое предупреждение',{exact:true}).waitFor();
   await myMeetings.getByRole('button',{name:'Мои встречи',exact:true}).click();
   await myMeetings.getByText(/Ваши подтверждённые нарушения за 90 дней: 1/).waitFor();
   await check('meeting-reliability');
   meetingPolicy={count:0,blockedUntil:null};
   await myMeetings.getByRole('button',{name:'Обновить встречи',exact:true}).click();
   await myMeetings.getByText(/Ваши подтверждённые нарушения за 90 дней: 0/).waitFor();
   await myMeetings.getByRole('button',{name:'Мои встречи',exact:true}).click();
   const publicCandidate={id:otherId,name:'Тестовый Партнёр',sports:['Бег'],bio:'Спортивный профиль для проверки',age:29,publicConsentVersion:version,portfolioAssetIds:[otherPhoto]};
   otherProfiles=[publicCandidate];
   const peopleSection=page.locator('section.sb-people');
   await peopleSection.getByRole('button',{name:'Обновить',exact:true}).first().click();
   const candidate=page.getByRole('article',{name:'Анкета: Тестовый Партнёр'});
   await candidate.waitFor();assert.equal(otherReads,0);
   await candidate.getByRole('button',{name:'Анкета',exact:true}).click();
   const details=page.getByLabel('Подробная анкета');
   const publicGallery=details.getByRole('region',{name:'Спортивное портфолио'});
   await publicGallery.waitFor();
   await page.waitForFunction(()=>{const img=document.querySelector('[aria-label="Подробная анкета"] .stage-portfolio-card img');return img?.complete&&img.naturalWidth===64;});
   assert.ok(otherReads>=1);
   assert.equal(await publicGallery.getByRole('button',{name:'Убрать фото'}).count(),0);
   assert.equal(await publicGallery.getByRole('button',{name:'Добавить фото'}).count(),0);
   await publicGallery.getByRole('button',{name:'Открыть фото 1'}).click();
   const publicViewer=page.getByRole('dialog',{name:'Спортивное портфолио'});
   await publicViewer.waitFor();
   await publicViewer.getByRole('button',{name:'Закрыть'}).click();
   await publicViewer.waitFor({state:'hidden'});
   await check('people-portfolio');
   // The next public profile response omits portfolio references after consent revocation.
   otherProfiles=[{...publicCandidate,portfolioAssetIds:undefined}];
   await peopleSection.getByRole('button',{name:'Обновить',exact:true}).first().click();
   await publicGallery.waitFor({state:'detached'});
   const previousReads=otherReads;
   await candidate.getByRole('button',{name:'Анкета',exact:true}).click();
   assert.equal(await publicGallery.count(),0);assert.equal(otherReads,previousReads);
   await candidate.getByRole('button',{name:'Пропустить',exact:true}).click();
   await page.getByText('Нет доступных анкет',{exact:true}).waitFor();
   // A rejected quota request must leave the candidate visible and must not manufacture a match.
   await peopleSection.getByRole('button',{name:'Обновить',exact:true}).first().click();
   await candidate.waitFor();
   await candidate.getByRole('button',{name:'Симпатия',exact:true}).click();
   await page.getByRole('alert').filter({hasText:'5 за 7 дней'}).waitFor();
   assert.equal(matchAttempts,1);assert.deepEqual(matchIds,[]);assert.ok(await candidate.isVisible());
   limitMatch=false;
   await candidate.getByRole('button',{name:'Симпатия',exact:true}).click();
   const matchDialog=page.getByRole('dialog',{name:'ВЫ НА ОДНОЙ ВОЛНЕ!'});
   await matchDialog.waitFor();
   await matchDialog.getByText('ВЗАИМНОЕ СОВПАДЕНИЕ',{exact:true}).waitFor();
   const firstMeeting=matchDialog.locator('.sb-meeting-safety');
   await firstMeeting.getByText('Первая встреча — через спорт',{exact:true}).waitFor();
   await firstMeeting.getByText(/Не соглашайтесь на первую встречу в кафе или ресторане/).waitFor();
   await firstMeeting.getByText(/Не переводите деньги незнакомцам/).waitFor();
   await matchDialog.getByRole('button',{name:'Пригласить на тренировку',exact:false}).waitFor();
   await matchDialog.getByRole('button',{name:'Пригласить на активный отдых',exact:false}).waitFor();
   await matchDialog.getByRole('button',{name:'Отказаться от приглашения',exact:true}).waitFor();
   assert.equal(await matchDialog.locator('.stage-match-option').count(),2);
   await check('match-first-meeting-safety');

   assert.equal(matchAttempts,2);assert.deepEqual(matchIds,[otherId]);
   assert.equal(await matchDialog.getByRole('button',{name:'Начать общение',exact:true}).count(),0);
   await matchDialog.locator('[data-guide="invitation"].is-expanded').waitFor();
   await matchDialog.getByRole('button',{name:'Пригласить на тренировку',exact:false}).waitFor();
   await matchDialog.getByRole('button',{name:'Пригласить на активный отдых',exact:false}).click();
   await matchDialog.getByText('Приглашение отправлено',{exact:true}).waitFor();
   assert.equal(invite.status,'pending');assert.equal(invite.kind,'leisure');assert.equal(matchCatalogLoads.length,0);
   await matchDialog.getByRole('button',{name:'Продолжить поиск',exact:true}).click();
   await matchDialog.waitFor({state:'hidden'});
   const peopleNav=page.getByRole('navigation',{name:'Раздел Люди'});
   await peopleNav.getByRole('button',{name:/Совпадения/}).click();
   const matchRow=page.locator('.sb-people-match-row').filter({hasText:'Тестовый Партнёр'});
   await matchRow.waitFor();await matchRow.getByRole('button',{name:/Тестовый Партнёр/}).click();
   const opened=page.locator('article').filter({has:page.getByRole('button',{name:'Закрыть анкету',exact:true})});
   await opened.getByRole('button',{name:'Добавить в друзья',exact:true}).click();
   await page.waitForFunction(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Добавить в друзья');return b?.disabled;});
   assert.deepEqual(graph.friendRequestsSent,[otherId]);
   await peopleNav.getByRole('button',{name:/Друзья/}).click();
   await page.getByText('Отправленные заявки (1)',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Отменить',exact:true}).click();
   await page.waitForFunction(()=>!document.body.textContent.includes('Отправленные заявки (1)'));
   assert.deepEqual(graph.friendRequestsSent,[]);
   await peopleNav.getByRole('button',{name:/Совпадения/}).click();
   assert.equal(await matchRow.getByRole('button',{name:'Начать общение',exact:true}).count(),0);
   invite={...invite,status:'accepted'}; // second participant accepts; two-account SQL test enforces this server-side
   await peopleSection.getByRole('button',{name:'Обновить',exact:true}).first().click();
   await matchRow.getByText('Приглашение принято',{exact:true}).waitFor();
   await matchRow.getByRole('button',{name:'Подобрать место',exact:true}).click();
   for(const [label,kind] of [['Места активного отдыха','destination'],['Катки','rink'],['Спортивные события','event']]){
    await Promise.all([page.waitForResponse(r=>r.url().endsWith('/stage-api/city/catalog')&&r.request().postDataJSON().kind===kind),matchRow.getByRole('button',{name:label,exact:true}).click()]);
    await matchRow.getByText('В этом городе пока нет опубликованных вариантов в этой категории.',{exact:true}).waitFor();
    assert.equal(matchCatalogLoads.at(-1),kind);
   }
   await matchRow.getByRole('button',{name:'Начать общение',exact:true}).click();
   await page.getByLabel('История переписки').waitFor();
   await page.getByLabel('Сообщение',{exact:true}).fill('Контрольное личное сообщение');
   await page.getByRole('button',{name:'Отправить сообщение',exact:true}).click();
   const retry=page.getByRole('button',{name:'Повторить отправку',exact:true});
   await retry.waitFor();assert.equal(sendRequests.size,1);assert.equal(directMessages.length,1);
   assert.equal(await page.getByLabel('Сообщение',{exact:true}).isEnabled(),false);
   await nav.getByRole('button',{name:'Главная',exact:true}).click();
   await retry.waitFor();assert.equal(await page.getByLabel('Сообщение',{exact:true}).inputValue(),'Контрольное личное сообщение');
   await retry.click();
   await page.getByLabel('История переписки').getByText('Контрольное личное сообщение',{exact:true}).waitFor();
   assert.equal(sendRequests.size,1);assert.equal(directMessages.length,1);
   assert.equal(sendAttempts.length,2);assert.equal(sendAttempts[0],sendAttempts[1]);
   await check('direct-conversation');
   await page.locator('.sb-chat-conversation .sb-meeting-safety').getByText(/Не соглашайтесь на первую встречу в кафе или ресторане/).waitFor();
   directMessages.unshift({id:'dm_'+'c'.repeat(64),senderId:otherId,text:'Давай в ресторан, переведи деньги на мою карту.',createdAt:new Date(Date.now()+1000).toISOString(),deletedAt:null,readAt:new Date().toISOString(),replyToId:null});
   await page.getByRole('button',{name:'Обновить переписку',exact:true}).click();
   const safetyAlert=page.locator('.sb-chat-conversation .sb-chat-safety');
   await safetyAlert.getByText(/сообщение может содержать небезопасное предложение/).waitFor();
   assert.equal(await page.getByLabel('Сообщение',{exact:true}).isEnabled(),true);
   await check('direct-safety-warning');
   await safetyAlert.click();await safetyAlert.waitFor({state:'hidden'});
   directMessages.unshift({id:'dm_'+'d'.repeat(64),senderId:otherId,text:'Давай на каток, билеты на официальном сайте организатора.',createdAt:new Date(Date.now()+2000).toISOString(),deletedAt:null,readAt:new Date().toISOString(),replyToId:null});
   await page.getByRole('button',{name:'Обновить переписку',exact:true}).click();
   await page.getByLabel('История переписки').getByText('Давай на каток, билеты на официальном сайте организатора.',{exact:true}).waitFor();
   assert.equal(await safetyAlert.count(),0);

   await page.getByRole('button',{name:'Назад к списку чатов'}).click();
   await page.locator('.sb-chat-search').waitFor();
   await nav.getByRole('button',{name:'Активность',exact:true}).click();
   await page.getByText('Нет тренировок',{exact:true}).waitFor();
   await check('activity');
   await page.getByRole('button',{name:'Создать тренировку',exact:true}).click();
   const wizard=page.getByRole('dialog',{name:'Создать тренировку',exact:true});
   const next=wizard.getByRole('button',{name:'Далее',exact:true});
   const previous=wizard.getByRole('button',{name:'Назад',exact:true});
   const publishTraining=wizard.getByRole('button',{name:'Создать тренировку',exact:true});
   await wizard.getByLabel('Название',{exact:true}).waitFor();
   await next.click();
   await wizard.getByText('Выберите вид спорта.',{exact:true}).waitFor();
   await wizard.getByLabel('Вид спорта',{exact:true}).selectOption('Футбол');
   await wizard.getByLabel('Название',{exact:true}).fill('Сохранить черновик');
   await check('training-editor');
   await next.click();
   await next.click();
   await wizard.getByText('Укажите точку встречи: выберите площадку, GPS или координаты.',{exact:true}).waitFor();
   await wizard.getByRole('button',{name:/Выбрать площадку из каталога/}).click();
   await page.locator('.stage-places').getByText('В этом городе пока нет опубликованных площадок.').waitFor();
   await page.locator('.stage-places').getByRole('button',{name:'Закрыть площадки'}).click();
   await previous.click();
   assert.equal(await wizard.getByLabel('Название',{exact:true}).inputValue(),'Сохранить черновик');
   assert.equal(await wizard.getByLabel('Вид спорта',{exact:true}).inputValue(),'Футбол');
   page.once('dialog',d=>void d.accept());
   await wizard.getByRole('button',{name:'Отмена',exact:true}).click();
   await wizard.waitFor({state:'hidden'});
   await nav.getByRole('button',{name:'Город',exact:true}).click();
   await page.getByText('Хабаровск · новый город',{exact:true}).waitFor();
   await page.locator('[data-guide="city"].is-expanded').waitFor();
   await check('city');
   await page.locator('.sb-city-banner[data-category=trainers]').click();
   const trainerTrack=page.getByRole('region',{name:'Карусель тренеров'});
   await trainerTrack.waitFor();await trainerTrack.scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>document.querySelector('.sb-trainer-portrait img')?.naturalWidth>0);
   assert.equal(await trainerTrack.locator('.sb-trainer-portrait').count(),5);
   const portraitGeometry=await trainerTrack.evaluate(el=>({scroll:el.scrollWidth,client:el.clientWidth,ratio:[...el.querySelectorAll('.sb-trainer-portrait')].map(card=>{const r=card.getBoundingClientRect();return Math.abs(r.width/r.height-9/16);}),cta:[...el.querySelectorAll('.sb-trainer-portrait-open')].every(b=>b.getBoundingClientRect().height>=44)}));
   assert.ok(portraitGeometry.scroll>portraitGeometry.client&&portraitGeometry.ratio.every(x=>x<.02)&&portraitGeometry.cta,JSON.stringify(portraitGeometry));
   await check('trainer-carousel');
   await page.getByRole('button',{name:'Следующий тренер'}).click();
   await page.waitForFunction(()=>document.querySelector('.sb-trainer-carousel-track').scrollLeft>20);
   await page.getByRole('button',{name:'Pro · II',exact:true}).click();
   await page.waitForFunction(()=>document.querySelectorAll('.sb-trainer-portrait').length===3);
   await trainerTrack.getByRole('button',{name:'Карточка тренера'}).first().click();
   await page.getByText('Стоимость занятия',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Отправить заявку',exact:true}).waitFor();
   await check('trainer-detail');
   await page.getByRole('button',{name:'К каталогу',exact:true}).click();
   await page.getByRole('button',{name:'Назад в город',exact:true}).click();
   const places=page.locator('.stage-places');
   await page.locator('.sb-city-banner[data-category=places]').click();
   await places.getByText('В этом городе пока нет опубликованных площадок.').waitFor();
   assert.ok(await places.evaluate(e=>e.contains(document.elementFromPoint(innerWidth/2,innerHeight/2))));
   await places.getByRole('button',{name:'Закрыть площадки'}).click();
   await places.waitFor({state:'detached'});
   assert.notEqual(await page.evaluate(()=>document.body.style.overflow),'hidden');
   await page.getByRole('button',{name:'Уведомления',exact:true}).first().click();
   await page.getByText('Пока тихо',{exact:true}).waitFor();
   await check('notifications');
   await nav.getByRole('button',{name:'Главная',exact:true}).click();
   await page.getByRole('button',{name:'Сменить город, сейчас Хабаровск'}).click();
   const picker=page.getByRole('dialog',{name:'Выберите город'});
   await picker.getByRole('button',{name:'Санкт-Петербург',exact:true}).click();
   await picker.getByRole('button',{name:'Сохранить город'}).click();
   await page.getByRole('button',{name:'Сменить город, сейчас Санкт-Петербург'}).waitFor();
   assert.equal(profile.cityId,'spb');assert.equal(profile.districtId,'');
   const events=page.locator('.stage-home-events'),toggle=events.locator('.stage-home-events-toggle');
   await toggle.waitFor();
   assert.equal(await toggle.getAttribute('aria-expanded'),'false');
   assert.ok(await toggle.evaluate(el=>el.getBoundingClientRect().width>=el.parentElement.clientWidth-1));
   assert.equal(await events.locator('.stage-home-events-panel').isVisible(),false);
   await check('home-events-collapsed');
   await toggle.click();
   assert.equal(await toggle.getAttribute('aria-expanded'),'true');
   await events.getByText('На выбранный период событий пока нет.',{exact:true}).waitFor();
   await events.getByRole('button',{name:'7 дней',exact:true}).click();
   await events.getByRole('button',{name:'Хоккей',exact:true}).click();
   assert.equal(await events.getByRole('button',{name:'7 дней',exact:true}).getAttribute('aria-pressed'),'true');
   assert.equal(await events.getByRole('button',{name:'Хоккей',exact:true}).getAttribute('aria-pressed'),'true');
   await check('home-events-expanded');
   await events.screenshot({path:join(out,width+'-home-events-panel.png')});
   await toggle.click();
   assert.equal(await events.locator('.stage-home-events-panel').isVisible(),false);
   await toggle.click();
   await events.getByRole('button',{name:'Вся спортивная афиша',exact:true}).click();
   await page.locator('.stage-city-root').waitFor();
   await nav.getByRole('button',{name:'Главная',exact:true}).click();
   await page.getByRole('button',{name:'Места города',exact:true}).waitFor();
   await page.getByRole('button',{name:/Начать пробежку/}).first().click();
   const run=page.locator('.sb-run-panel');
   await run.getByRole('button',{name:'Трассы SB78'}).waitFor();
   async function runLayout(label){
    await page.waitForFunction(()=>{
     const panel=document.querySelector('.sb-run-panel'),head=document.querySelector('.sb-stage-modal-header');
     if(!panel||!head)return false;
     const r=panel.getBoundingClientRect(),h=head.getBoundingClientRect();
     return h.top>=-1&&h.bottom<=r.top+1&&r.width>=innerWidth*.85&&r.left>=0&&r.right<=innerWidth+1&&panel.scrollWidth<=panel.clientWidth+2;
    });
    await check(label);
   }
   await runLayout('run-start');
   await run.getByRole('button',{name:'Мои маршруты',exact:true}).click();
   await runLayout('run-routes');
   await run.getByRole('button',{name:'Велопрогулка',exact:true}).click();
   await run.getByRole('button',{name:'Поездка',exact:true}).click();
   await runLayout('bike-start');
   await page.locator('.sb-stage-modal-header').getByRole('button',{name:'Закрыть'}).click();
   await run.waitFor({state:'detached'});
   await nav.getByRole('button',{name:'Город',exact:true}).click();
   await page.locator('.sb-city-banner[data-category=places]').click();
   await places.getByText('Тестовый стадион',{exact:true}).first().click();
   await places.getByText('Создать тренировку здесь').waitFor();
   await check('venue-detail');
   await places.getByRole('button',{name:'Назад',exact:true}).click();
   await places.getByRole('button',{name:'Закрыть площадки'}).click();
   await page.locator('.sb-city-banner[data-category=leisure]').click();
   await page.getByText('В этом разделе пока нет опубликованных мест.').waitFor();
   await page.getByRole('button',{name:'Назад в город'}).click();
   await nav.getByRole('button',{name:'Активность',exact:true}).click();
   const activityCreate=page.locator('.stage-activity-create');
   const dock=page.getByRole('group',{name:'Быстрые действия активности'});
   await dock.waitFor();
   await page.waitForFunction(()=>{const el=document.querySelector('.stage-activity-create');return el&&!el.disabled;});
   assert.equal(await page.locator('.stage-run-entry').count(),0);
   const dockGeometry=async()=>dock.evaluate(el=>{const r=el.getBoundingClientRect(),nav=document.querySelector('.stage-bottom-nav').getBoundingClientRect(),circle=el.querySelector('.stage-dock-run-circle').getBoundingClientRect();return {fixed:getComputedStyle(el.closest('.stage-bottom-shell')).position==='fixed',top:r.top,bottom:r.bottom,navTop:nav.top,navBottom:nav.bottom,screen:innerHeight,labels:[...document.querySelectorAll('.stage-bottom-nav button>span')].every(label=>label.getBoundingClientRect().bottom<=innerHeight+1&&label.getBoundingClientRect().bottom<=nav.bottom+1),circle:Math.abs(circle.width-circle.height)<1};});
   const initialDock=await dockGeometry();
   assert.ok(initialDock.fixed&&initialDock.circle&&initialDock.labels&&initialDock.bottom<=initialDock.navTop+1&&initialDock.navBottom<=initialDock.screen+1,JSON.stringify(initialDock));
   await dock.getByRole('button',{name:/RUN —/}).click();
   const chooser=page.getByRole('dialog',{name:'SB78 RUN / BIKE'});
   await chooser.getByRole('button',{name:/Велопрогулка/}).click();
   await run.waitFor();
   await page.locator('.sb-stage-modal-header').getByRole('button',{name:'Закрыть'}).click();
   await run.waitFor({state:'detached'});
   await dock.getByRole('button',{name:'Моя история',exact:true}).click();
   const historyChoice=page.getByRole('dialog',{name:'Моя история'});
   await historyChoice.getByRole('button',{name:/Пробежки и велопрогулки/}).click();
   await run.waitFor();
   await page.locator('.sb-stage-modal-header').getByRole('button',{name:'Закрыть'}).click();
   await run.waitFor({state:'detached'});
   await dock.getByRole('button',{name:'Моя история',exact:true}).click();
   await historyChoice.getByRole('button',{name:/Мои тренировки/}).click();
   assert.ok(await page.getByRole('checkbox',{name:'Мои тренировки',exact:true}).isChecked());
   await page.getByRole('checkbox',{name:'Мои тренировки',exact:true}).uncheck();
   await page.getByRole('button',{name:'Все',exact:true}).click();
   assert.ok(await activityCreate.isEnabled());
   await check('activity-primary');
   await page.getByRole('button',{name:'Создать тренировку',exact:true}).click();
   await wizard.getByLabel('Название',{exact:true}).fill('Контрольная тренировка');
   await wizard.getByLabel('Вид спорта',{exact:true}).selectOption('Футбол');
   await next.click();
   await wizard.getByRole('button',{name:/Выбрать площадку из каталога/}).click();
   await places.getByText('Тестовый стадион',{exact:true}).first().click();
   await places.getByRole('button',{name:'Выбрать эту площадку'}).click();
   assert.equal(await wizard.getByLabel('Адрес',{exact:true}).inputValue(),'Тестовый адрес');
   await previous.click();
   assert.equal(await wizard.getByLabel('Название',{exact:true}).inputValue(),'Контрольная тренировка');
   assert.equal(await wizard.getByLabel('Вид спорта',{exact:true}).inputValue(),'Футбол');
   await next.click();
   await check('training-location');
   await next.click();
   await next.click();
   await wizard.getByText('Укажите корректные дату и время.',{exact:true}).waitFor();
   await wizard.getByLabel('Дата',{exact:true}).fill(new Date(Date.now()+86400000).toISOString().slice(0,10));
   await wizard.getByLabel('Время по городу тренировки',{exact:true}).fill('15:00');
   await check('training-time');
   await next.click();
   await wizard.getByLabel('Мест',{exact:true}).fill('1');
   await next.click();
   await wizard.getByText('Укажите от 2 до 100 мест.',{exact:true}).waitFor();
   await wizard.getByLabel('Мест',{exact:true}).fill('10');
   await wizard.getByLabel('Описание',{exact:true}).fill('Контрольный сценарий');
   await check('training-team');
   await next.click();
   const rental=wizard.getByLabel(/Условия аренды или посещения/);
   await publishTraining.click();
   await wizard.getByText('Подтвердите согласование условий посещения площадки.',{exact:true}).waitFor();
   assert.equal(savedTraining,null);
   await rental.check();
   await previous.click();
   await previous.click();
   await wizard.getByLabel('Время по городу тренировки',{exact:true}).fill('15:30');
   await next.click();
   assert.equal(await wizard.getByLabel('Описание',{exact:true}).inputValue(),'Контрольный сценарий');
   await next.click();
   assert.equal(await rental.isChecked(),false);
   await rental.check();
   await check('training-selected-venue');
   await publishTraining.click();
   await page.getByText('Тренировка сохранена сервером.',{exact:true}).waitFor();
   assert.ok(savedTraining);
   const trainingDetail=page.locator('.stage-training-detail');
   const trainingCards=page.locator('.stage-training-card');
   await trainingDetail.getByText('Контрольная тренировка',{exact:true}).waitFor();
   assert.equal(await trainingDetail.locator('.stage-training-sport-head').getAttribute('data-sport'),'football');
   await trainingDetail.getByText('Тестовый стадион',{exact:true}).waitFor();
   await trainingDetail.getByText('Вы организатор',{exact:true}).waitFor();
   await trainingDetail.getByText('9 свободных мест',{exact:true}).waitFor();
   await trainingDetail.getByText('15:30',{exact:true}).waitFor();
   assert.ok(await trainingDetail.getByRole('button',{name:'Редактировать',exact:true}).isEnabled());
   assert.ok(await trainingDetail.getByRole('button',{name:'Завершить',exact:true}).isDisabled());
   await check('training-card-detail');
   const sampleAddress='Санкт-Петербург, пос. Парголово, дорога в Каменку, 12, спортивный комплекс, вход со стороны центральной аллеи';
   trainingRows.push(
    {...savedTraining,id:'training_fixture_basket',createdBy:otherId,title:'Вечерний баскетбол',sport:'Баскетбол',venueName:'Спортивный комплекс',venueId:'',address:sampleAddress,participantIds:[otherId],participantsMax:8},
    {...savedTraining,id:'training_fixture_tennis',createdBy:null,isOfficial:true,title:'Теннис: открытая тренировка для всех уровней подготовки',sport:'Теннис',venueName:'',venueId:'',address:sampleAddress,participantIds:[otherId,uid],participantsMax:2},
    {...savedTraining,id:'training_fixture_history',createdBy:uid,title:'Завершённая пробежка',sport:'Бег',venueName:'',venueId:'',address:'Санкт-Петербург, парк',status:'completed',isCompleted:true,participantIds:[uid]},
    {...savedTraining,id:'training_fixture_cancel',createdBy:uid,title:'Отменённая велопрогулка',sport:'Велопрогулка',venueName:'',venueId:'',address:'Санкт-Петербург, парк',status:'cancelled',participantIds:[uid]}
   );
   await trainingDetail.getByRole('button',{name:'К тренировкам',exact:true}).click();
   await page.locator('.stage-activity-refresh').click();
   await page.getByRole('button',{name:'Открыть тренировку Вечерний баскетбол',exact:true}).waitFor();
   assert.equal(await trainingCards.count(),5);
   const cardDesign=await trainingCards.evaluateAll(cards=>cards.map(card=>{const head=card.querySelector('.stage-training-sport-head');return {kind:head.dataset.sport,background:getComputedStyle(head).backgroundImage,glyph:!!head.querySelector('svg'),height:card.getBoundingClientRect().height};}));
   assert.equal(new Set(cardDesign.map(c=>c.background)).size,5);
   assert.ok(cardDesign.every(c=>c.glyph&&c.height<380),JSON.stringify(cardDesign));
   const basketball=trainingCards.filter({hasText:'Вечерний баскетбол'});
   assert.ok(!(await basketball.innerText()).includes('Санкт-Петербург, пос.'));
   assert.equal(await basketball.locator('.stage-training-address').evaluate(el=>getComputedStyle(el).webkitLineClamp),'2');
   await basketball.getByText('7 свободных мест',{exact:true}).waitFor();
   await trainingCards.filter({hasText:'Завершённая пробежка'}).getByText('Завершена',{exact:true}).waitFor();
   await trainingCards.filter({hasText:'Отменённая велопрогулка'}).getByText('Отменена',{exact:true}).waitFor();
   await check('training-card-list');
   await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
   await page.waitForFunction(()=>{const cards=document.querySelectorAll('.stage-training-card'),dock=document.querySelector('.stage-activity-dock');return cards.length&&dock&&cards[cards.length-1].getBoundingClientRect().bottom<=dock.getBoundingClientRect().top+1;});
   const scrolledDock=await dockGeometry();
   assert.ok(scrolledDock.fixed&&scrolledDock.labels&&Math.abs(scrolledDock.top-initialDock.top)<=2,JSON.stringify({initialDock,scrolledDock}));
   await page.screenshot({path:join(out,width+'-activity-dock-viewport.png')});
   await check('activity-dock-scrolled');
   await page.getByRole('button',{name:'Открыть тренировку Вечерний баскетбол',exact:true}).click();
   await trainingDetail.getByText('пос. Парголово, дорога в Каменку, 12, спортивный комплекс, вход со стороны центральной аллеи',{exact:true}).waitFor();
   assert.ok(await trainingDetail.getByRole('button',{name:'Записаться',exact:true}).isEnabled());
   await check('training-card-guest');
   await trainingDetail.getByRole('button',{name:'К тренировкам',exact:true}).click();
   await page.getByRole('button',{name:'Завершённые',exact:true}).click();
   assert.equal(await trainingCards.count(),2);
   await page.getByRole('button',{name:'Все',exact:true}).click();
   assert.equal(await trainingCards.count(),5);
   const activity=page.locator('.stage-activity-panel');
   const sportFilter=activity.getByRole('combobox',{name:'Вид спорта',exact:true});
   const mapView=activity.getByRole('button',{name:'Карта',exact:true});
   const listView=activity.getByRole('button',{name:'Список',exact:true});
   const trainingMap=activity.getByRole('region',{name:'Карта тренировок',exact:true});
   await mapView.click();
   await trainingMap.getByText('На карте: 5 из 5',{exact:true}).waitFor();
   assert.equal(await trainingMap.locator('.stage-map-pin').count(),1,'One marker for the shared meeting point');
   // The reward-animation checks earlier deliberately restore no-preference.
   // Set both preferences here so the map check tests the real user setting.
   await page.emulateMedia({reducedMotion:'no-preference'});
   assert.equal(await trainingMap.locator('.stage-map-pin>span').evaluate(el=>getComputedStyle(el).animationName),'sb78-map-pin-enter');
   if(width===412){
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await trainingMap.locator('.stage-map-pin>span').evaluate(el=>getComputedStyle(el).animationName),'none');
    await page.emulateMedia({reducedMotion:'no-preference'});
   }
   await trainingMap.locator('.stage-map-pin').click();
   await trainingMap.getByRole('button',{name:'Открыть тренировку Вечерний баскетбол',exact:true}).waitFor();
   await trainingMap.getByRole('button',{name:'Открыть тренировку Контрольная тренировка',exact:true}).waitFor();
   // Leaflet may still be animating the popup pan; require the declared 44px
   // hit target and settled visual geometry (allow subpixel rounding).
   assert.ok(await trainingMap.locator('.stage-map-pin').evaluate(el=>{const s=getComputedStyle(el);return parseFloat(s.width)>=44&&parseFloat(s.height)>=44;}),'Map marker must have a 44px hit target');
   await page.waitForFunction(()=>{const el=document.querySelector('.stage-training-map-pin');if(!el)return false;const r=el.getBoundingClientRect();return r.width>=43.5&&r.height>=43.5;},{},{timeout:5000});
   assert.ok(await trainingMap.locator('.leaflet-control-zoom-in').evaluate(el=>el.getBoundingClientRect().width>=40),'Map zoom control must be easy to touch');
   const contrast=await trainingMap.locator('.stage-map-popup').evaluate(el=>{
    const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number), lum=values=>values.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
    const background=lum(rgb(getComputedStyle(el.closest('.leaflet-popup-content-wrapper')).backgroundColor));
    return [...el.querySelectorAll('strong,small,p')].map(n=>{const foreground=lum(rgb(getComputedStyle(n).color));return (Math.max(foreground,background)+.05)/(Math.min(foreground,background)+.05);});
   });
   assert.ok(contrast.length&&contrast.every(x=>x>=4.5),'Map popups must have readable contrast '+JSON.stringify(contrast));
   assert.equal(await trainingMap.locator('.stage-map-mode').evaluate(el=>getComputedStyle(el).visibility),'hidden','City badge must never cover popup');
   assert.equal(await trainingMap.locator('.leaflet-control-zoom').evaluate(el=>getComputedStyle(el).visibility),'hidden','Zoom must never cover an open popup');
   assert.ok(await trainingMap.locator('.leaflet-popup-close-button').isVisible(),'Popup can be dismissed');

   await trainingMap.locator('.stage-map-canvas').screenshot({path:join(out,width+'-activity-map-popup.png')});

   await trainingMap.locator('.leaflet-popup-close-button').click();
   await trainingMap.locator('.leaflet-control-zoom').waitFor({state:'visible'});
   assert.equal(await trainingMap.locator('.stage-map-mode').evaluate(el=>getComputedStyle(el).visibility),'visible','Map controls return on close');

   await sportFilter.selectOption('Баскетбол');
   await trainingMap.getByText('На карте: 1 из 1',{exact:true}).waitFor();
   await trainingMap.locator('.stage-map-pin').click();
   await trainingMap.getByRole('button',{name:'Открыть тренировку Вечерний баскетбол',exact:true}).click();
   await trainingDetail.getByText('Вечерний баскетбол',{exact:true}).waitFor();
   await trainingDetail.getByRole('button',{name:'К тренировкам',exact:true}).click();
   await trainingMap.getByText('На карте: 1 из 1',{exact:true}).waitFor();
   assert.equal(await sportFilter.inputValue(),'Баскетбол');
   assert.ok(await trainingMap.locator('.stage-map-tiles').evaluate(el=>el.getBoundingClientRect().bottom<=el.parentElement.querySelector('.stage-map-canvas').getBoundingClientRect().top),'Tile opt-in must be before map');
   await trainingMap.getByRole('button',{name:'Загрузить карту улиц',exact:true}).click();
   await trainingMap.locator('img.leaflet-tile').first().waitFor({state:'attached'});
   assert.equal(await trainingMap.locator('img.leaflet-tile').first().getAttribute('referrerpolicy'),'origin');
   assert.match(await trainingMap.locator('.leaflet-tile-pane').evaluate(el=>getComputedStyle(el).filter),/invert/);
   assert.equal(await trainingMap.locator('img.leaflet-tile').first().evaluate(el=>getComputedStyle(el).borderRadius),'0px','Square neighbouring street tiles must not show seams');
   assert.equal(await trainingMap.locator('.leaflet-marker-pane').evaluate(el=>getComputedStyle(el).filter),'none');

   await trainingMap.getByText('Подложка частично недоступна. Метки остаются на схеме.',{exact:true}).waitFor();
   await check('activity-training-map');
   await listView.click();
   assert.equal(await trainingCards.count(),1);
   await basketball.getByText('Вечерний баскетбол',{exact:true}).waitFor();
   await mapView.click();
   await activity.getByRole('button',{name:'Официальные SB78',exact:true}).click();
   await activity.getByText('Нет тренировок',{exact:true}).waitFor();
   await activity.getByRole('button',{name:'Сбросить фильтры',exact:true}).click();
   await trainingMap.getByText('На карте: 5 из 5',{exact:true}).waitFor();
   assert.equal(await sportFilter.inputValue(),'');
   await listView.click();
   assert.equal(await trainingCards.count(),5);
   await nav.getByRole('button',{name:'Город',exact:true}).click();
   await page.getByRole('button',{name:'Карта',exact:true}).click();
   const cityMap=page.locator('.stage-city-map');
   await cityMap.getByRole('button',{name:/Тренировки 3/}).click();
   await cityMap.getByText('На карте: 3 из 3',{exact:true}).waitFor();
   await page.getByRole('searchbox',{name:'Поиск по спортивному городу'}).fill('Вечерний баскетбол');
   await cityMap.getByText('На карте: 1 из 1',{exact:true}).waitFor();
   await cityMap.locator('.stage-map-pin').first().waitFor();
   assert.ok(await cityMap.locator('.stage-map-canvas').evaluate(el=>el.getBoundingClientRect().height>=300));
   await check('city-map-training-filter');
   assert.ok(await cityMap.locator('.stage-map-tiles').evaluate(el=>el.getBoundingClientRect().bottom<=el.parentElement.querySelector('.stage-map-canvas').getBoundingClientRect().top));
   assert.ok(await cityMap.locator('.stage-map-pin>span svg').first().isVisible(),'Distinct category pictogram');
   await cityMap.locator('.stage-map-pin').first().click();
   await cityMap.getByRole('button',{name:'Открыть карточку',exact:true}).waitFor();
   await cityMap.locator('.stage-map-canvas').screenshot({path:join(out,width+'-city-map-popup.png')});
   await cityMap.locator('.leaflet-popup-close-button').click();

   await cityMap.getByRole('button',{name:'Загрузить карту улиц',exact:true}).click();
   await cityMap.locator('img.leaflet-tile').first().waitFor({state:'attached'});
   assert.equal(await cityMap.locator('img.leaflet-tile').first().getAttribute('referrerpolicy'),'origin');
   assert.ok(await cityMap.locator('.stage-city-pin-trainings>span').evaluate(el=>getComputedStyle(el).getPropertyValue('--pin').trim()==='#c4ff39'));
   await cityMap.getByText('Подложка частично недоступна. Метки остаются на схеме.',{exact:true}).waitFor();
   assert.ok(await cityMap.locator('.stage-map-pin').first().isVisible());
   await cityMap.getByRole('button',{name:'Отключить внешнюю карту',exact:true}).click();
   // Refit repeatedly, then open a marker immediately after the final filter update.
   const citySearch=page.getByRole('searchbox',{name:'Поиск по спортивному городу'});
   for(let repeat=0;repeat<2;repeat++){
    await citySearch.fill('');await cityMap.getByText('На карте: 3 из 3',{exact:true}).waitFor();
    await citySearch.fill('Вечерний баскетбол');await cityMap.getByText('На карте: 1 из 1',{exact:true}).waitFor();
   }
   await cityMap.locator('.stage-map-pin').first().click();
   await cityMap.getByRole('button',{name:'Открыть карточку',exact:true}).click();
   await trainingDetail.getByText('Вечерний баскетбол',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Сменить город, сейчас Санкт-Петербург'}).click();
   await picker.getByRole('button',{name:'Хабаровск',exact:true}).click();
   await picker.getByRole('button',{name:'Сохранить город'}).click();
   await page.getByRole('button',{name:'Сменить город, сейчас Хабаровск'}).waitFor();
   assert.equal(profile.cityId,'khb');
   curatedEnabled=true;
   for(const asset of [...new Set([...curated.venues,...curated.directory].flatMap(x=>x.card.photos??[x.card.photo]))]){
    const response=await context.request.get(origin+asset);assert.equal(response.status(),200,asset);assert.match(response.headers()['content-type']||'',/^image\/webp/,asset);
   }
   const loadedCover=async()=>page.waitForFunction(()=>{const img=document.querySelector('.sb-catalog-gallery img');return img instanceof HTMLImageElement&&img.complete&&img.naturalWidth>0;});
   await nav.getByRole('button',{name:'Город',exact:true}).click();
   await page.getByRole('button',{name:'Карта',exact:true}).click();
   await cityMap.getByRole('button',{name:/Катки 1/}).click();
   await cityMap.getByText('На карте: 1 из 1',{exact:true}).waitFor();
   await cityMap.locator('.stage-map-results').getByText('Каток · СК «Лидер»',{exact:true}).waitFor();
   await cityMap.getByRole('button',{name:/Отдых 1/}).click();
   await cityMap.locator('.stage-map-results').getByText('ГЛК «Хехцир»',{exact:true}).waitFor();
   await cityMap.getByText('На карте: 1 из 1',{exact:true}).waitFor();
   await check('city-map-khb');
   await page.getByRole('button',{name:'Каталог',exact:true}).click();
   assert.deepEqual(errors,[],'Map filter, tile failure, route exit and city switch must not cause browser errors');
   await page.locator('.sb-city-banner[data-category=recovery]').click();
   await page.getByText('Здесь появятся места восстановления',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Назад в город'}).click();recoveryEnabled=true;
   await page.locator('.sb-city-banner[data-category=recovery]').click();
   const recoveryFilters=page.getByRole('group',{name:'Категории восстановления'});
   await recoveryFilters.getByRole('button',{name:'Холодные купели',exact:true}).waitFor();
   assert.ok(await recoveryFilters.evaluate(el=>getComputedStyle(el).flexWrap==='wrap'&&el.scrollWidth<=el.clientWidth+2&&[...el.querySelectorAll('button')].every(b=>b.getBoundingClientRect().right<=el.getBoundingClientRect().right+2&&b.getBoundingClientRect().height>=44)),'Recovery filters must wrap within the mobile viewport');
   await page.getByRole('button',{name:'Холодные купели',exact:true}).click();
   await page.getByText('NEDRA SPA',{exact:true}).waitFor();assert.equal(await page.getByText('Наутилус · Открытый бассейн',{exact:true}).count(),0);
   const recoveryCard=page.locator('.sb-recovery-list-card').filter({hasText:'NEDRA SPA'});
   assert.ok(await recoveryCard.locator('.sb-city-price').evaluate(el=>getComputedStyle(el).display==='grid'&&getComputedStyle(el).backgroundColor!=='rgba(0, 0, 0, 0)'));
   assert.ok(await recoveryCard.getByRole('link',{name:'Позвонить',exact:true}).isVisible());
   assert.ok(await recoveryCard.locator('.sb-city-rating').isVisible());
   await check('curated-khb-recovery-list');
   await page.getByText('NEDRA SPA',{exact:true}).click();
   const recoveryDialog=page.getByRole('dialog',{name:'NEDRA SPA'});
   await recoveryDialog.getByText('Холодовые процедуры имеют противопоказания.',{exact:false}).waitFor();await recoveryDialog.getByRole('link',{name:'Читать отзывы'}).waitFor();
   // A dialog in DOM isn't proof it is usable: v53 could render the detail below
   // the catalogue while locking body scrolling. Assert a viewport-fixed, visible
   // header before Playwright has any chance to auto-scroll to the close button.
   const checkRecoveryOverlay=async dialog=>{
    await dialog.waitFor();
    const geometry=await dialog.evaluate(el=>{
     const overlay=el.parentElement,header=el.querySelector('.sb-stage-modal-header'),body=el.querySelector('.sb-stage-modal-body'),close=header?.querySelector('button');
     const r=close?.getBoundingClientRect();return {position:getComputedStyle(overlay).position,top:r?.top,bottom:r?.bottom,right:r?.right,left:r?.left,bodyHeight:body?.clientHeight,scrollHeight:body?.scrollHeight,overflowY:body&&getComputedStyle(body).overflowY,viewport:[innerWidth,innerHeight]};
    });
    assert.ok(geometry.position==='fixed'&&geometry.top>=-1&&geometry.bottom<=geometry.viewport[1]+1&&geometry.left>=-1&&geometry.right<=geometry.viewport[0]+1&&geometry.bodyHeight>100&&['auto','scroll'].includes(geometry.overflowY),JSON.stringify(geometry));
    if(geometry.scrollHeight>geometry.bodyHeight+2){await dialog.locator('.sb-stage-modal-body').evaluate(el=>el.scrollTo({top:el.scrollHeight,behavior:'instant'}));await dialog.locator('.sb-stage-modal-body').evaluate(el=>new Promise(resolve=>requestAnimationFrame(resolve)));assert.ok(await dialog.locator('.sb-stage-modal-body').evaluate(el=>el.scrollTop>0),'Recovery details must be scrollable');}
   };
   await checkRecoveryOverlay(recoveryDialog);await loadedCover();await check('curated-khb-recovery');await recoveryDialog.getByRole('button',{name:'Закрыть'}).click();
   await recoveryDialog.waitFor({state:'hidden'});
   assert.notEqual(await page.evaluate(()=>document.body.style.overflow),'hidden','Catalog scroll must be restored');
   // Reopen via the cover and the CTA, not just the title.
   for(const target of [recoveryCard.getByRole('button',{name:'Подробнее: NEDRA SPA'}),recoveryCard.getByRole('button',{name:'Услуги и запись'})]){
    await target.click();await checkRecoveryOverlay(recoveryDialog);await recoveryDialog.getByRole('button',{name:'Закрыть'}).click();await recoveryDialog.waitFor({state:'hidden'});
   }
   await page.getByRole('button',{name:'Барокамеры',exact:true}).click();
   await page.getByText('Клинический центр восстановительной медицины',{exact:true}).click();
   const chamber=page.getByRole('dialog',{name:'Клинический центр восстановительной медицины'});await chamber.getByText('Медицинская услуга',{exact:true}).waitFor();await chamber.getByRole('link',{name:/Лицензия/}).waitFor();
   await checkRecoveryOverlay(chamber);await chamber.getByRole('button',{name:'Закрыть'}).click();
   await page.getByRole('button',{name:'Назад в город'}).click();
   await page.getByRole('button',{name:'Карта',exact:true}).click();
   await cityMap.getByRole('button',{name:/Восстановление 9/}).click();
   await cityMap.getByText('На карте: 9 из 9',{exact:true}).waitFor();
   assert.equal(await cityMap.locator('.stage-city-pin-recovery').count(),8,'Shared Brosko Mall building groups two venues');
   const brosko=cityMap.locator('.stage-city-pin-recovery[title*="NEDRA SPA"]');
   await brosko.click();
   await cityMap.locator('.stage-map-popup').getByText('VOLNA · Водный комплекс',{exact:true}).waitFor();
   await cityMap.locator('.stage-map-popup').getByText('NEDRA SPA',{exact:true}).waitFor();
   await cityMap.locator('.stage-map-canvas').screenshot({path:join(out,width+'-khb-recovery-map-popup.png')});
   await cityMap.locator('.stage-map-popup>div').filter({hasText:'NEDRA SPA'}).getByRole('button',{name:'Открыть карточку',exact:true}).click();
   await recoveryDialog.getByText('Холодовые процедуры имеют противопоказания.',{exact:false}).waitFor();
   await recoveryDialog.getByRole('button',{name:'Закрыть'}).click();recoveryEnabled=false;
   await page.getByRole('button',{name:'Назад в город'}).click();
   await page.locator('.sb-city-banner[data-category=events]').click();
   await page.getByText('Тестовая афиша Хабаровска',{exact:true}).first().waitFor();
   await page.getByText(/19:00 ХБК/).first().waitFor();
   await page.getByRole('button',{name:'Подробнее: Тестовая афиша Хабаровска'}).click();
   await page.locator('.sb-directory-detail').getByText('О событии',{exact:true}).waitFor();
   await check('khb-event-local-time');
   await page.getByRole('button',{name:'К каталогу'}).click();
   await page.getByRole('button',{name:'Тестовая афиша Хабаровска',exact:true}).click();
   await page.locator('.sb-directory-detail').getByText('О событии',{exact:true}).waitFor();
   await page.getByRole('button',{name:'К каталогу'}).click();
   await page.getByRole('button',{name:'Подробнее / Иду'}).first().click();
   await page.locator('.sb-directory-detail').getByText('О событии',{exact:true}).waitFor();
   await page.getByRole('button',{name:'К каталогу'}).click();
   await page.getByRole('button',{name:'Назад в город'}).click();
   await page.locator('.sb-city-banner[data-category=places]').click();
   await places.getByText('Футбольный манеж «Искра»',{exact:true}).first().click();
   await places.getByText('Иллюстрация SB78',{exact:true}).waitFor();
   await places.getByText('Половина манежа от 9 000 ₽ / час',{exact:true}).waitFor();
   const checkContacts=async(root)=>{
    const call=root.getByRole('link',{name:'Позвонить',exact:true}),map=root.getByRole('link',{name:'На карте',exact:true}),site=root.getByRole('link',{name:'Официальный сайт',exact:true});
    await call.waitFor();await map.waitFor();await site.waitFor();
    assert.match(await call.getAttribute('href'),/^tel:\+?\d+$/);assert.match(await map.getAttribute('href'),/^https:\/\/yandex\.ru\/maps/);assert.match(await site.getAttribute('href'),/^https:\/\//);
    const sizes=await root.locator('.sb-catalog-contact').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect(),c=getComputedStyle(el);return {h:r.height,w:r.width,display:c.display,bg:c.backgroundColor};}));
    assert.ok(sizes.length===3&&sizes.every(v=>v.h>=44&&v.w>=100&&v.display==='flex'&&v.bg!=='rgba(0, 0, 0, 0)'),JSON.stringify(sizes));
    assert.ok(await root.locator('.sb-catalog-story').evaluate(el=>el.querySelector('.sb-catalog-lead')?.getBoundingClientRect().height>0));
   };
   await loadedCover();
   await checkContacts(places);
   await check('curated-khb-venue');
   await places.getByRole('button',{name:'Назад',exact:true}).click();
   await places.getByRole('button',{name:'Закрыть площадки'}).click();
   await page.locator('.sb-city-banner[data-category=rinks]').click();
   await page.getByText('Каток · СК «Лидер»',{exact:true}).first().waitFor();
   await page.getByRole('button',{name:'О месте',exact:true}).click();
   await page.getByRole('link',{name:'Позвонить',exact:true}).waitFor();
   assert.equal(await page.getByRole('link',{name:'Позвонить',exact:true}).getAttribute('href'),'tel:+74212940420');
   await page.getByText('Взрослые 400 ₽/ч · дети 200 ₽/ч · прокат 200 ₽/ч',{exact:true}).waitFor();
   await loadedCover();
   await checkContacts(page.locator('.stage-directory'));
   await check('curated-khb-rink');
   await page.getByRole('button',{name:'К каталогу'}).click();
   await page.getByRole('button',{name:'Назад в город'}).click();
   await page.locator('.sb-city-banner[data-category=leisure]').click();
   await page.getByText('ГЛК «Хехцир»',{exact:true}).first().waitFor();
   await page.getByRole('button',{name:'О месте',exact:true}).click();
   await page.getByRole('link',{name:'Позвонить',exact:true}).waitFor();
   await loadedCover();
   await checkContacts(page.locator('.stage-directory'));
   await check('curated-khb-leisure');
   await page.getByRole('button',{name:'К каталогу'}).click();
   await page.getByRole('button',{name:'Назад в город'}).click();
   await page.locator('.sb-city-banner[data-category=places]').click();
   await places.getByText('Футбольный манеж «Искра»',{exact:true}).first().click();
   await places.getByRole('button',{name:/Создать тренировку здесь/}).click();
   const form=wizard;
   await form.getByLabel('Название',{exact:true}).waitFor();
   assert.equal(await form.getByLabel('Вид спорта',{exact:true}).inputValue(),'Футбол');
   await form.getByLabel('Название',{exact:true}).fill('Тренировка в Искре');
   await next.click();
   assert.equal(await form.getByLabel('Адрес',{exact:true}).inputValue(),curated.venues.find(x=>x.id==='sb78-khb-iskra').card.address);
   await next.click();
   await form.getByText('Хабаровск · UTC+10:00',{exact:true}).waitFor();
   await form.getByLabel('Дата',{exact:true}).fill(new Date(Date.now()+86400000).toISOString().slice(0,10));
   await form.getByLabel('Время по городу тренировки',{exact:true}).fill('15:00');
   await next.click();
   await form.getByLabel('Описание',{exact:true}).fill('Контрольный сценарий каталога');
   await next.click();
   const confirmation=form.getByLabel(/Условия аренды или посещения/);
   assert.equal(await confirmation.isChecked(),false);
   await confirmation.check();
   await check('curated-khb-create-training');
   await publishTraining.click();
   await page.getByText('Тренировка сохранена сервером.',{exact:true}).waitFor();
   assert.equal(savedTraining.venueId,'sb78-khb-iskra');
   await trainingDetail.getByText('Тренировка в Искре',{exact:true}).waitFor();
   await trainingDetail.getByText('Хабаровск',{exact:true}).waitFor();
   await check('training-card-khb');
   await page.getByRole('button',{name:'Сменить город, сейчас Хабаровск'}).click();
   await picker.getByRole('button',{name:'Санкт-Петербург',exact:true}).click();
   await picker.getByRole('button',{name:'Сохранить город'}).click();
   await page.getByRole('button',{name:'Сменить город, сейчас Санкт-Петербург'}).waitFor();
   await nav.getByRole('button',{name:'Город',exact:true}).click();
   await page.locator('.sb-city-banner[data-category=places]').click();
   for(const name of ['Energy Arena','PARI PADEL Arsenal']){
    await places.getByText(name,{exact:true}).first().click();
    await loadedCover();await checkContacts(places);
    await check(name==='Energy Arena'?'curated-spb-energy':'curated-spb-padel');
    await places.getByRole('button',{name:'Назад',exact:true}).click();
   }
   await places.getByRole('button',{name:'Закрыть площадки'}).click();
   for(const [category,name,shot] of [['leisure','Охта Парк','curated-spb-ohta'],['rinks','Каток · Новая Голландия','curated-spb-rink']]){
    await page.locator('.sb-city-banner[data-category='+category+']').click();
    await page.getByText(name,{exact:true}).first().waitFor();
    await page.getByRole('button',{name:'О месте',exact:true}).click();
    await loadedCover();await checkContacts(page.locator('.stage-directory'));await check(shot);
    const meetings=page.locator('.stage-city-meetings'),createMeeting=meetings.getByRole('button',{name:'Создать встречу здесь',exact:true});
    await createMeeting.scrollIntoViewIfNeeded();assert.ok(await createMeeting.isEnabled());
    assert.ok(await createMeeting.evaluate(el=>{const style=getComputedStyle(el),other=getComputedStyle(el.parentElement.querySelector('.stage-city-meetings-refresh'));return style.display==='flex'&&style.backgroundColor!==other.backgroundColor&&el.getBoundingClientRect().height>=44;}));
    await check(shot+'-meeting-cta');
    await createMeeting.click();await meetings.getByLabel('Название',{exact:true}).waitFor();
    assert.equal(await meetings.getByLabel('Название',{exact:true}).inputValue(),name);
    await meetings.getByRole('button',{name:'Отмена',exact:true}).click();
    await meetings.getByLabel('Название',{exact:true}).waitFor({state:'detached'});
    await page.getByRole('button',{name:'К каталогу'}).click();
    await page.getByRole('button',{name:'Назад в город'}).click();
   }

   await nav.getByRole('button',{name:'Главная',exact:true}).click();
   await page.locator('.sb-elite-hero-actions').getByRole('button',{name:/Создать\s*тренировку/}).click();
   await wizard.getByText('Шаг 1 из 5',{exact:true}).waitFor();
   assert.equal(await wizard.getByLabel('Название',{exact:true}).inputValue(),'');
   page.once('dialog',d=>void d.accept());
   await wizard.getByRole('button',{name:'Отмена',exact:true}).click();
   await wizard.waitFor({state:'hidden'});
   await exitToLogin();
   assert.deepEqual(errors,[]);assert.deepEqual([...new Set(unknown)],[]);assert.equal(medalRequests,1);
   console.log('PASS viewport '+width+' — login, contextual guide dismiss/reopen/persistence, BOX availability and redemption terms, feed, profile, consent grant/revoke, mock avatar upload/read, portfolio validation/upload/read/remove, profile save, feed gate/text/likes/comments/photo/remove, public consent-scoped portfolio, quota rejection, mutual match, friend request/cancel, direct chat response loss/idempotent retry, activity, city, notifications');
  }catch(e){failures++;console.error('FAIL viewport '+width,e.message,'pageErrors',errors,'unknownRoutes',unknown);await page.screenshot({path:join(out,width+'-failure.png'),fullPage:true}).catch(()=>{});}
  finally{await context.close();}
 }
}finally{await browser.close();}
assert.equal(failures,0,'Mobile browser acceptance failed');

