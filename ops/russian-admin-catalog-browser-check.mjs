import {defaultAppLimits,parseAppLimits} from '../shared/app-limits.js';
import {defaultSportsCatalog,parseSportsCatalog} from '../shared/app-sports-catalog.js';
import {defaultAppHome,parseAppHome} from '../shared/app-home.js';
import {defaultUiControls,parseUiCities} from '../shared/app-ui-controls.js';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import sharp from 'sharp';
const {chromium}=await import(pathToFileURL(join(process.env.SB78_PLAYWRIGHT_DIR,'node_modules/playwright/index.mjs')).href);
const origin='http://127.0.0.1:4174',out='mobile-browser-results',email='fixture@example.test';
const token='a'.repeat(64),assetId='b'.repeat(64),path='/catalog-photos/asset-'+assetId+'.webp',expiresAt=new Date(Date.now()+3600e3).toISOString();
const image=sharp({create:{width:640,height:400,channels:3,background:'#537a33'}}),png=await image.clone().png().toBuffer(),webp=await image.webp().toBuffer();
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.SB78_BROWSER_PATH||undefined});
try{
 const page=await browser.newPage({viewport:{width:900,height:850}});page.setDefaultTimeout(12000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const snapshotAt=new Date().toISOString();
 const stats={accounts:24,activeAccounts:23,registrations7d:6,registrationsPrev7d:3,trainings7d:4,posts7d:9,premiumEntitlements:8,betaFree:true,dau:null,dauYesterday:null,wau:null,retentionD7:null,retentionCohort:0,avgActiveMinutes7d:null,avgSessionMinutes7d:null,completedTrainingsUpdated7d:2,messages7d:0,matchPairs7d:0,savedRuns7d:0,testVolume7dRub:0,testManualReview7d:0,realRevenue7dRub:null};
 const daily=Array.from({length:7},(_,i)=>({day:'2026-12-'+(10+i),registrations:i===6?6:0,dau:null,activeSeconds:null,sessions:null}));
 const report=(i,status)=>({id:i.toString(16).padStart(64,'0'),status,reason:'spam',source:'direct',reporterId:null,targetUserId:null,revision:1,createdAt:snapshotAt,updatedAt:snapshotAt});
 let analyticsReads=0,verificationAvailable=false,overviewReads=0;
 let officialRows=[],officialWrites=0;let controls=structuredClone(defaultUiControls),controlWrites=0;let appHome=structuredClone(defaultAppHome),homeWrites=0;let sportsCatalog=structuredClone(defaultSportsCatalog),sportsWrites=0;let appLimits=structuredClone(defaultAppLimits),limitsWrites=0;
 const npdPayment={id:'c'.repeat(64),kind:'payment',provider:'yookassa',product:'premium',buyer:'individual',operationId:'fixture-payment',parentFactId:null,amountKopecks:79000,occurredAt:snapshotAt,receipt:null};
 let npdWrites=0;
 const giftUser={id:'12345678-4321-1234-4321-123456789012',name:'Контрольный спортсмен',status:'active',suspended:false,verified:false,premiumUntil:null,createdAt:snapshotAt,revision:1};
 let giftWrites=0,giftRequestId=null;
 let ascentEnabled=false,ascentWrites=0,ascentItem={userId:giftUser.id,name:giftUser.name,grantedAt:snapshotAt,premiumUntil:new Date(Date.parse(snapshotAt)+100*86400000).toISOString(),merchStatus:'pending',updatedAt:snapshotAt};

 let presentation=[];let record=null,recoveryRecord=null,mutations=0,uploaded=0;
 let application={userId:'12345678-1234-1234-1234-123456789012',name:'Тестовый амбассадор',accountActive:true,status:'pending',revision:1,submittedAt:new Date().toISOString(),reviewedAt:null,qualified:10,required:10,businesses:2},simulation=null,reviewed=0,refunded=0;
 let boxPolicy={revision:1,trialDays:30,goals:[7,14,28],monthlyKopecks:0,spentKopecks:0,unknown:0,remainingKopecks:0};
 let referralWrites=0,referralSettings={enabled:true,revision:1,bonusDays:7,inviterCapDays:28,qualificationDays:3,windowDays:14,minPortfolio:2,milestoneCount:10,milestoneDays:365,b2cBps:2500,b2bBps:3000,commissionMonths:12};
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!==origin){await route.abort();return;}
  if(!u.pathname.startsWith('/admin-stage-api/')){await route.continue();return;}
  const endpoint=u.pathname.slice('/admin-stage-api'.length);
  let data;
  if(endpoint==='/auth/request-otp')data={expiresAt,retryAfterSeconds:30};
  else if(endpoint==='/auth/verify-otp')data={sessionId:token,expiresAt};
  else{
   assert.equal(req.headers().authorization,'Bearer '+token);
   if(endpoint==='/auth/session')data={authorized:true,email,expiresAt};
   else if(endpoint==='/analytics/dashboard'){
    analyticsReads++;overviewReads++;assert.equal(req.method(),'GET');
    data={generatedAt:snapshotAt,trackingStartedAt:null,coverageDays7d:0,timezone:'Europe/Moscow',daily,metrics:stats,growth:{newBooked7d:4,newCredited7d:3,attended7d:6,repeated7d:2,due7d:5,held7d:3,officialUpcoming7d:7,officialDrafts:2}};
   }else if(endpoint==='/ascent/state'){assert.equal(req.method(),'GET');data={enabled:ascentEnabled,updatedAt:snapshotAt,items:[ascentItem],nextCursor:null};
   }else if(endpoint==='/ascent/settings'){assert.equal(req.method(),'POST');ascentEnabled=req.postDataJSON().enabled;ascentWrites++;data={enabled:ascentEnabled,updatedAt:snapshotAt};
   }else if(endpoint==='/ascent/merch'){const b=req.postDataJSON();assert.equal(b.userId,giftUser.id);assert.equal(b.status,ascentItem.merchStatus==='pending'?'ready':'fulfilled');ascentItem={...ascentItem,merchStatus:b.status};ascentWrites++;data=ascentItem;
   }else if(endpoint==='/app-limits'){
    if(req.method()==='POST'){const b=req.postDataJSON();assert.equal(b.revision,appLimits.revision);assert.equal(b.confirmed,true);appLimits=parseAppLimits({revision:b.revision+1,limits:b.limits});limitsWrites++;}data=appLimits;
   }else if(endpoint==='/app-sports'){
    if(req.method()==='POST'){const b=req.postDataJSON();assert.equal(b.revision,sportsCatalog.revision);assert.equal(b.confirmed,true);sportsCatalog=parseSportsCatalog({revision:b.revision+1,entries:b.entries});sportsWrites++;}data=sportsCatalog;
   }else if(endpoint==='/app-home'){
    if(req.method()==='POST'){const b=req.postDataJSON();assert.equal(b.revision,appHome.revision);assert.equal(b.confirmed,true);appHome=parseAppHome({revision:b.revision+1,layout:b.layout,notices:b.notices});homeWrites++;}data=appHome;
   }else if(endpoint==='/app-controls'){
    if(req.method()==='POST'){const b=req.postDataJSON();assert.equal(b.revision,controls.revision);assert.equal(b.confirmed,true);controls={revision:b.revision+1,cities:parseUiCities(b.cities)};controlWrites++;}data=controls;
   }else if(endpoint==='/official-trainings/list'){
    const b=req.postDataJSON();data={items:officialRows.filter(x=>x.city===b.city&&(b.status==='all'||x.status===b.status)),nextCursor:null};
   }else if(endpoint==='/official-trainings/create'){
    const b=req.postDataJSON();assert.equal(b.repeatWeeks,2);assert.equal(b.training.organizer,'Организатор теста');assert.equal(b.training.city,'spb');officialWrites++;
    officialRows=Array.from({length:2},(_,i)=>{const dateKey=new Date(Date.parse(b.training.dateKey+'T00:00:00Z')+i*7*86400000).toISOString().slice(0,10);return {...b.training,dateKey,startsAt:new Date(dateKey+'T'+b.training.time+':00+03:00').toISOString(),id:'tr_fixture_'+i,status:'draft',revision:1,seriesId:b.requestId,joined:0,checkedIn:0,completedAt:null};});data={items:officialRows};
   }else if(endpoint==='/official-trainings/action'){
    const b=req.postDataJSON(),i=officialRows.findIndex(x=>x.id===b.id);assert.ok(i>=0);assert.equal(b.confirmed,true);assert.equal(b.revision,officialRows[i].revision);assert.ok(b.reason.length>=5);officialWrites++;officialRows[i]={...officialRows[i],status:b.operation==='publish'?'published':'cancelled',revision:b.revision+1};data=officialRows[i];
   }else if(endpoint==='/reports/list'){
    overviewReads++;const {status,cursor}=req.postDataJSON();assert.equal(cursor,null);
    const items=status==='new'?[]:Array.from({length:20},(_,i)=>report(i+1,status));
    data={items,nextCursor:items.length?{id:items.at(-1).id,createdAt:snapshotAt}:null};
   }else if(endpoint==='/verification/list'){
    overviewReads++;assert.equal(req.postDataJSON().status,'pending');
    if(!verificationAvailable){await route.fulfill({status:503,json:{error:'ADMIN_STAGE_UNAVAILABLE'}});return;}
    data={requests:[],nextCursor:null};
   }else if(endpoint==='/checkout/settings'){data={revision:0,premium:false,business:false,providerReady:false};
   }else if(endpoint==='/premium/prices'){data={monthlyRub:790,yearlyRub:5900,revision:1};
   }else if(endpoint==='/business/settings'){data={enabled:false,commercialLaunchAt:'2026-12-31T21:00:00Z',plans:['trainer','venue','massage'].map(subjectType=>({subjectType,label:subjectType,monthlyRub:1000,yearlyRub:10000,promotionRub:200,promotionDays:7,revision:1}))};
   }else if(endpoint==='/business/crm'){data={generatedAt:snapshotAt,metricsMeaning:'deduplicated_interactions_not_confirmed_sales',entries:[{subjectType:'venue',subjectId:'venue-fixture',label:'Контрольная площадка',ownerUserId:null,adminPaused:false,allowed:true,isPromoted:false,checkoutAvailable:false,activeUntil:null,promotedUntil:null,foundingCoachUntil:null,expiresSoon:false,metrics:{total30:{views:0,clicks:0,leads:0},clickRate30:0,conversion30:0},finance:{revenue30Rub:0,testVolume30Rub:0}}],nextCursor:null};
   }else if(endpoint==='/moderation/users'){const b=req.postDataJSON();assert.equal(b.status,'active');assert.equal(b.search,'Контрольный спортсмен');assert.equal(b.cursor,null);data={items:[giftUser],nextCursor:null};
   }else if(endpoint==='/premium/grant'){
    const b=req.postDataJSON();assert.equal(b.userId,giftUser.id);assert.equal(b.days,30);assert.equal(b.reason,'Контрольное начисление');assert.ok(/^[a-f0-9-]{36}$/.test(b.requestId));giftWrites++;
    if(giftWrites===1){giftRequestId=b.requestId;giftUser.premiumUntil='2027-02-01T21:00:00.000Z';await route.fulfill({status:503,json:{error:'ADMIN_STAGE_UNAVAILABLE'}});return;}
    assert.equal(b.requestId,giftRequestId);data={userId:giftUser.id,days:30,premiumUntil:giftUser.premiumUntil,created:false};
   }else if(endpoint==='/finance/dashboard'){
    const {days}=req.postDataJSON();data={days,asOf:snapshotAt,since:new Date(Date.parse(snapshotAt)-days*86400000).toISOString(),realRevenueKopecks:null,payments:Object.fromEntries(['intents','pending','cancelled','fulfilled','manualReview','reviewCases','capturedCount','refundUnknown','testCapturedKopecks','observedRefundKopecks'].map(k=>[k,0])),box:Object.fromEntries(['externalIssued','premiumIssued','boxPremiumDays','knownCostCount','unknownCostCount','knownCostKopecks','openReports','outstanding','partnerOutstanding','anonymizedIssued'].map(k=>[k,0])),gifts:Object.fromEntries(['medalDaysIssued','medalDaysRedeemed','partnerDaysIssued','partnerDaysRedeemed','boxDaysRedeemed'].map(k=>[k,0]))};
   }else if(endpoint==='/finance/reviews'||endpoint==='/finance/costs'){data={items:[],nextCursor:null};}
   else if(endpoint==='/finance/npd/list'){const b=req.postDataJSON();data={mode:'evidence_only',items:b.filter==='all'||(b.filter==='attention'&&!npdPayment.receipt?.delivered)||(b.filter==='recorded'&&npdPayment.receipt?.delivered)?[npdPayment]:[],nextCursor:null};}
   else if(endpoint==='/finance/npd/record'){const b=req.postDataJSON();assert.equal(b.id,npdPayment.id);assert.equal(b.revision,0);assert.equal(b.reference,'fixture-npd-receipt');assert.equal(b.confirmed,true);assert.equal(b.delivered,true);npdWrites++;npdPayment.receipt={revision:1,reference:b.reference,delivered:true,recordedAt:snapshotAt};data=npdPayment;}
   else if(endpoint==='/presentation'){
    if(req.method()==='POST'){
     const v=req.postDataJSON();assert.equal(v.confirmed,true);assert.equal(v.revision,presentation[0]?.revision??0);
     const item={slot:v.slot,revision:v.revision+1,title:v.title??null,body:v.body??null,tag:v.tag??null,photoId:null};
     presentation=[item];data={item};
    }else data={items:presentation};
   }
   else if(endpoint==='/rewards/state')data={enabled:false,launchAt:'2026-12-31T21:00:00Z',policy:boxPolicy,stock:[7,14,28].map(tier=>({tier,total:1,available:0}))};
   else if(endpoint==='/rewards/policy'){
    const b=req.postDataJSON();assert.equal(b.revision,1);assert.equal(b.monthlyKopecks,120050);assert.equal(b.confirmed,true);assert.deepEqual(b.goals,[5,14,28]);
    boxPolicy={...boxPolicy,goals:b.goals,monthlyKopecks:b.monthlyKopecks,remainingKopecks:b.monthlyKopecks,revision:2};data={policy:boxPolicy};
   }
   else if(endpoint==='/referrals/settings'){
    if(req.method()==='POST'){const v=req.postDataJSON();assert.equal(v.revision,referralSettings.revision);assert.equal(v.b2cBps,2625);assert.equal(v.b2bBps,3005);assert.equal(v.qualificationDays,3);referralSettings={...v,revision:v.revision+1};referralWrites++;}
    data={settings:referralSettings,total:12,qualified:10,years:1,applications:1,payoutsAvailable:false};
   }
   else if(endpoint==='/referrals/applications'){const b=req.postDataJSON();data={items:application.status===b.status?[application]:[],nextCursor:null,payoutsAvailable:false};}
   else if(endpoint==='/referrals/review'){const b=req.postDataJSON();assert.equal(b.userId,application.userId);assert.equal(b.revision,1);assert.equal(b.decision,'prechecked');assert.equal(b.reason,'Контрольная предварительная проверка');application={...application,status:'prechecked',revision:2,reviewedAt:new Date().toISOString()};reviewed++;data={userId:application.userId,status:application.status,revision:application.revision,payoutsAvailable:false};}
   else if(endpoint==='/referrals/simulations'&&req.method()==='GET')data={simulation:true,payoutsAvailable:false,items:simulation?[simulation]:[]};
   else if(endpoint==='/referrals/simulations'){const b=req.postDataJSON();assert.equal(b.segment,'b2c');assert.equal(b.grossKopecks,79000);assert.equal(b.confirmedSimulation,true);const createdAt=new Date();simulation={id:b.id,segment:b.segment,grossKopecks:b.grossKopecks,rateBps:2500,termsRevision:1,commissionMonths:12,refundedKopecks:0,commissionKopecks:19750,createdAt:createdAt.toISOString(),holdUntil:new Date(createdAt.getTime()+30*86400000).toISOString(),windowUntil:new Date(createdAt.getTime()+365*86400000).toISOString(),holdComplete:false,simulation:true,payable:false};data=simulation;}
   else if(endpoint==='/referrals/simulation-refund'){const b=req.postDataJSON();assert.equal(b.simulationId,simulation.id);assert.equal(b.amountKopecks,39000);assert.equal(b.confirmedSimulation,true);simulation={...simulation,refundedKopecks:39000,commissionKopecks:10000};refunded++;data=simulation;}
   else if(endpoint==='/places/list'){
    const b=req.postDataJSON();
    data={items:[record,recoveryRecord].filter(x=>x&&x.subject_type===b.subjectType&&x.city===b.city),nextCursor:null};
   }else if(endpoint==='/places/mutate'){
    const b=req.postDataJSON();
    if(b.subjectType==='massage'){
      assert.equal(b.operation,'save');assert.equal(b.revision,recoveryRecord?.revision??0);assert.equal(b.card.name,'Контрольный wellness');assert.ok(b.card.recoveryKinds.includes('pool'));assert.ok(b.card.recoveryKinds.includes('cold'));assert.equal(b.card.research.rating,4.8);assert.equal(b.card.research.reviewCount,123);assert.equal(b.card.research.reviewCountKind,'ratings');assert.equal(b.card.isPublished,false);
      recoveryRecord={subject_type:b.subjectType,subject_id:b.subjectId,city:b.city,card:b.card,published:false,archived:false,revision:b.revision+1};data=recoveryRecord;
    }else{
    assert.equal(b.city,'khb');assert.equal(b.subjectType,'rink');assert.equal(b.revision,record?.revision??0);
    if(b.operation==='save_details'){
     assert.equal(b.card.name,'Контрольный каток');
     if(b.card.isPublished){
      assert.deepEqual(b.card.photos,[path]);assert.equal(b.card.priceText,'500 ₽');assert.equal(b.card.rating,4.9);
      assert.equal(b.card.priceSource,'https://example.test/tariffs');assert.equal(b.card.checkedAt,'2026-12-19');
     }
     record={subject_type:b.subjectType,subject_id:b.subjectId,city:b.city,card:{...b.card,title:b.card.name,photo:b.card.photos[0]??''},published:b.card.isPublished,archived:false,revision:b.revision+1};
    }else{
     assert.equal(b.operation,'archive');record={...record,published:false,archived:true,revision:b.revision+1};
    }
    mutations++;data=record;}
   }else if(endpoint==='/catalog/photos/upload'){
    assert.equal(req.headers()['content-type'],'image/png');uploaded++;data={id:assetId,path,width:640,height:400,bytes:webp.length};
   }else if(endpoint==='/catalog/photos/preview'){await route.fulfill({contentType:'image/webp',body:webp});return;}
   else{
    // Other admin modules are outside this isolated catalogue test. A 503 never grants capabilities.
    await route.fulfill({status:503,json:{error:'ADMIN_STAGE_UNAVAILABLE'}});return;
   }
  }
  await route.fulfill({json:data});
 });
 await page.goto(origin);
 assert.equal(overviewReads,0);
 await page.getByLabel('E-mail',{exact:true}).fill(email);
 await page.getByLabel('Пароль',{exact:true}).fill('fixture-password-not-real');
 await page.getByRole('button',{name:'Получить код',exact:true}).click();
 await page.getByLabel('Код из письма',{exact:true}).fill('1234');
 await page.getByRole('button',{name:'Подтвердить код',exact:true}).click();
 const home=page.locator('.sb-overview');
 await home.getByRole('heading',{name:'Главная',exact:true}).waitFor();
 const queue=name=>home.getByRole('button',{name:new RegExp(name)});
 await queue('Жалобы в работе').getByText('20+',{exact:true}).waitFor();
 await queue('Новые жалобы').getByText('0',{exact:true}).waitFor();
 await queue('Верификация').getByText('Нет данных',{exact:true}).waitFor();
 assert.equal(overviewReads,4);assert.equal(analyticsReads,1);
 await home.getByText('24',{exact:true}).waitFor();
 verificationAvailable=true;
 await home.getByRole('button',{name:'Обновить сводку'}).click();
 await queue('Верификация').getByText('0',{exact:true}).waitFor();
 assert.equal(analyticsReads,2);
 for(const width of [320,360,412,900,1280]){
  await page.setViewportSize({width,height:900});
  assert.ok(await home.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Overview overflows at '+width);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Page overflows at '+width);
  if(width===360||width===1280)await page.screenshot({path:join(out,'admin-overview-'+width+'.png'),fullPage:true});
 }
 await queue('Жалобы в работе').click();
 const reviewingPanel=page.getByRole('region',{name:'Жалобы',exact:true});
 await reviewingPanel.getByRole('heading',{name:'Жалобы и неявки'}).waitFor();
 assert.equal(await reviewingPanel.getByLabel('Статус жалобы',{exact:true}).inputValue(),'reviewing');
 await reviewingPanel.getByRole('button',{name:'Рассмотреть',exact:true}).first().waitFor();
 await page.getByRole('button',{name:'Главная',exact:true}).click();
 await home.getByRole('button',{name:/Редактировать места/}).click();
 await page.setViewportSize({width:900,height:850});

 await page.getByLabel('Тип каталога',{exact:true}).selectOption('rink');
 await page.getByLabel('Город каталога',{exact:true}).selectOption('khb');
 const button=name=>page.getByRole('button',{name,exact:true});
 const fill=(label,value)=>page.getByLabel(label,{exact:true}).fill(value);
 await button('Добавить карточку').click();
 await fill('Название','Контрольный каток');
 await page.evaluate(()=>{const original=window.confirm;window.confirm=message=>{document.body.dataset.navPrompt=message;window.confirm=original;return false;};});
 await button('Главная').click();
 assert.match(await page.locator('body').getAttribute('data-nav-prompt'),/несохранённые изменения/);
 assert.equal(await page.getByRole('region',{name:'Каталоги',exact:true}).locator('label').filter({hasText:/^Название/}).locator('textarea').inputValue(),'Контрольный каток');
 await button('Сохранить').click();
 await page.getByText('Карточка сохранена.',{exact:true}).waitFor();
 assert.equal(record.published,false);assert.equal(mutations,1);
 await page.getByLabel('Опубликовать',{exact:true}).check();
 await button('Сохранить').click();
 await page.getByRole('alert').filter({hasText:'Для публикации заполните'}).waitFor();
 assert.equal(mutations,1);
 for(const [label,value] of [
  ['Адрес','Контрольный адрес'],['Описание для посетителей','Контрольное описание места'],['Формат отдыха','Крытый каток'],['Темп / уровень активности','Свободный'],['Рекомендации перед посещением','Уточните расписание'],['Условия доступа и ограничения','По расписанию'],['Официальный источник информации (HTTPS)','https://example.test/official'],['Сайт или расписание (HTTPS)','https://example.test'],['Дата проверки информации (ГГГГ-ММ-ДД)','2026-12-19'],['Цена / тариф','500 ₽'],['Источник тарифа (HTTPS)','https://example.test/tariffs'],['Дата проверки тарифа (ГГГГ-ММ-ДД)','2026-12-19'],['Оценка от 0 до 5','4.9'],['Количество оценок','100'],['Источник рейтинга (HTTPS)','https://example.test/ratings'],['Авторство / информация об иллюстрации','Синтетический тестовый образец']
 ])await fill(label,value);
 await page.locator('input[type=file]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:png});
 await page.getByText('Фото загружено. Сохраните карточку.',{exact:true}).waitFor();
 await page.waitForFunction(()=>[...document.querySelectorAll('img[alt="Фото карточки"]')].some(x=>x.complete&&x.naturalWidth>0));
 await page.screenshot({path:join(out,'admin-rink-ready.png'),fullPage:true});
 await button('Сохранить').click();
 await page.getByText('Карточка сохранена.',{exact:true}).waitFor();
 assert.equal(mutations,2);assert.equal(record.published,true);assert.equal(uploaded,1);
 await button('Закрыть').click();
 await page.getByText('Опубликована · версия 2',{exact:true}).waitFor();
 await button('В архив').click();
 await page.getByText('Архив · версия 3',{exact:true}).waitFor();
 assert.equal(mutations,3);assert.equal(record.archived,true);
 await button('Редактировать').click();
 await page.getByLabel('Опубликовать',{exact:true}).check();
 await button('Сохранить').click();
 await page.getByText('Карточка сохранена.',{exact:true}).waitFor();
 assert.equal(mutations,4);assert.equal(record.published,true);assert.equal(record.archived,false);
 await button('Закрыть').click();
 await button('Оформление').click();
 const appearance=page.locator('.sb-presentation');
 await appearance.locator('select').selectOption('tour.activity');
 await appearance.getByLabel('Заголовок').fill('Старт активности');
 await appearance.locator('article').getByText('Старт активности').waitFor();
 await page.setViewportSize({width:360,height:800});
 assert.ok(await appearance.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Presentation editor overflows');
 await appearance.screenshot({path:join(out,'presentation-360.png')});
 await page.setViewportSize({width:900,height:850});
 await button('Опубликовать изменения').click();
 await appearance.getByText('Изменения опубликованы.').waitFor();
 assert.equal(presentation[0].title,'Старт активности');
 await button('Вернуть встроенное оформление').click();
 await appearance.getByText('Встроенное оформление восстановлено.').waitFor();
 assert.equal(presentation[0].title,null);
 await appearance.locator('article').getByText('Твой пульт на старте').waitFor();
 await button('Вершина').click();await page.setViewportSize({width:360,height:800});
 const summit=page.getByRole('region',{name:'Награда вершины'});await summit.getByText('Выдача: Отключена',{exact:true}).waitFor();await summit.getByRole('button',{name:'Активировать выдачу вершины'}).click();await summit.getByText('Выдача: Активна',{exact:true}).waitFor();
 await summit.getByRole('button',{name:'Мерч подготовлен'}).click();await summit.getByText('Мерч: Готов к выдаче',{exact:true}).waitFor();await summit.getByRole('button',{name:'Подтвердить выдачу мерча'}).click();await summit.getByText('Мерч: Выдан',{exact:true}).waitFor();await summit.getByRole('button',{name:'Остановить выдачу вершины'}).click();await summit.getByText('Выдача: Отключена',{exact:true}).waitFor();assert.equal(ascentWrites,4);assert.ok(await summit.evaluate(el=>el.scrollWidth<=el.clientWidth+2));await summit.screenshot({path:join(out,'admin-ascent-reward.png')});
 await button('Награды').click();
 await page.setViewportSize({width:360,height:800});
 const policyEditor=page.getByRole('region',{name:'Правила и бюджет BOX'});
 const saveRules=policyEditor.getByRole('button',{name:'Сохранить правила BOX'});
 await policyEditor.getByLabel('BOX 01',{exact:true}).fill('15');
 assert.ok(await saveRules.isDisabled());
 await policyEditor.getByLabel('BOX 01',{exact:true}).fill('5');
 await policyEditor.getByLabel('Лимит на месяц, ₽').fill('1200,50');
 await saveRules.click();
 await policyEditor.getByText('Правила и бюджет BOX · версия 2').waitFor();
 assert.ok(await policyEditor.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 for(const width of [320,360,900]){
  await page.setViewportSize({width,height:800});
  assert.ok(await policyEditor.evaluate(el=>{
   const inputs=[...el.querySelectorAll('input')].map(i=>i.getBoundingClientRect());
   return inputs.length===5&&el.scrollWidth<=el.clientWidth+1&&
    [...el.querySelectorAll('label span')].every((label,i)=>label.getBoundingClientRect().bottom<=inputs[i].top)&&
    inputs[0].bottom<inputs[1].top&&inputs[1].right<inputs[2].left&&inputs[2].right<inputs[3].left&&
    inputs[1].top===inputs[3].top&&inputs[3].bottom<inputs[4].top;
  }),'BOX policy label and input layout '+width);
  await policyEditor.screenshot({path:join(out,'box-policy-editor-'+width+'.png')});
 }
 console.log('PASS BOX policy validation, exact kopecks, reload and width');
 await page.setViewportSize({width:900,height:850});
 await button('Приглашения').click();
 await button('Заявки и тестовый журнал').click();
 const ambassadors=page.getByRole('region',{name:'Амбассадоры'});
 await ambassadors.getByText('Тестовый амбассадор',{exact:true}).waitFor();
 await ambassadors.getByRole('button',{name:'Рассмотреть заявку'}).click();
 await ambassadors.getByLabel('Внутренняя причина решения').fill('Контрольная предварительная проверка');
 await ambassadors.getByRole('button',{name:'Предварительно подтвердить'}).click();
 await ambassadors.getByText('Предварительное решение сохранено.',{exact:true}).waitFor();assert.equal(reviewed,1);
 await ambassadors.getByLabel('Статус заявки',{exact:true}).selectOption('prechecked');
 await ambassadors.getByText('Тестовый амбассадор',{exact:true}).waitFor();
 await ambassadors.getByRole('button',{name:'Тестовый журнал комиссий'}).click();
 await ambassadors.getByText('Условных расчётов пока нет.',{exact:true}).waitFor();
 await ambassadors.getByRole('button',{name:'Смоделировать комиссию'}).click();
 await ambassadors.getByText('Тестовый расчёт добавлен.',{exact:true}).waitFor();assert.equal(simulation.commissionKopecks,19750);
 await ambassadors.getByRole('button',{name:'Смоделировать возврат'}).click();
 await ambassadors.getByLabel('Сумма условного возврата, ₽').fill('390');
 await ambassadors.getByRole('button',{name:'Учесть возврат'}).click();
 await ambassadors.getByText('Условный возврат учтён.',{exact:true}).waitFor();assert.equal(refunded,1);assert.equal(simulation.commissionKopecks,10000);
 await page.setViewportSize({width:360,height:800});await ambassadors.scrollIntoViewIfNeeded();
 assert.ok(await ambassadors.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Ambassador panel overflows narrow screen');
 await page.screenshot({path:join(out,'admin-ambassador-simulation-360.png'),fullPage:true});
 const editor=page.getByRole('region',{name:'Реферальные настройки'}),rate=editor.getByLabel('Комиссия за Premium пользователей, %',{exact:true}),businessRate=editor.getByLabel('Комиссия за подписки бизнеса, %',{exact:true}),save=editor.getByRole('button',{name:'Сохранить изменения',exact:true});
 assert.equal(await rate.inputValue(),'25');assert.equal(await businessRate.inputValue(),'30');
 await rate.fill('');assert.equal(await save.isEnabled(),false);assert.equal(await rate.getAttribute('aria-invalid'),'true');
 await rate.fill('100,01');assert.equal(await save.isEnabled(),false);
 await rate.fill('26,25');await businessRate.fill('30.05');await editor.getByLabel('Окно квалификации, дней',{exact:true}).fill('2');assert.equal(await save.isEnabled(),false);assert.equal(referralWrites,0);
 await editor.getByLabel('Окно квалификации, дней',{exact:true}).fill('14');assert.equal(await save.isEnabled(),true);
 await editor.getByText('После сохранения',{exact:true}).waitFor();await save.click();await editor.getByText('Настройки сохранены.',{exact:true}).waitFor();
 assert.equal(referralWrites,1);assert.equal(referralSettings.b2cBps,2625);assert.equal(referralSettings.b2bBps,3005);assert.equal(await rate.inputValue(),'26,25');assert.equal(await businessRate.inputValue(),'30,05');assert.equal(await save.isEnabled(),false);
 assert.ok(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Referral editor overflows narrow screen');
 await editor.getByRole('button',{name:'Обновить',exact:true}).click();await editor.getByText(/Действующие условия · редакция 2/).waitFor();
 assert.equal(await rate.inputValue(),'26,25');assert.equal(simulation.rateBps,2500);
 await page.screenshot({path:join(out,'admin-referral-settings-360.png'),fullPage:true});
 await page.setViewportSize({width:900,height:850});
 await button('Финконтроль').click();
 const npd=page.getByRole('region',{name:'Реестр платежей и чеков НПД'});
 await npd.getByText('Требуется чек НПД',{exact:true}).waitFor();
 await npd.getByRole('button',{name:'Зафиксировать документ'}).click();
 const saveNpd=npd.getByRole('button',{name:'Записать подтверждение'});
 assert.equal(await saveNpd.isEnabled(),false);
 await npd.getByLabel('Номер документа',{exact:true}).fill('fixture-npd-receipt');
 await npd.getByLabel('Подтверждаю, что документ уже передан покупателю',{exact:true}).check();
 await saveNpd.click();
 await npd.getByText('Подтверждение внесено в журнал.',{exact:true}).waitFor();
 assert.equal(npdWrites,1);
 await npd.getByLabel('Фильтр чеков НПД').selectOption('recorded');
 await npd.getByText('Передача подтверждена администратором',{exact:true}).waitFor();
 await page.setViewportSize({width:360,height:800});
 assert.ok(await npd.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'NPD registry overflows narrow screen');
 await npd.screenshot({path:join(out,'admin-npd-registry-360.png')});
 await page.getByRole('navigation',{name:'Разделы администратора'}).getByRole('button',{name:'Тренировки',exact:true}).click();
 const official=page.getByRole('region',{name:'Тренировки',exact:true});
 await official.getByRole('heading',{name:'Официальные тренировки SB78'}).waitFor();
 await official.getByRole('button',{name:'Новая тренировка'}).click();
 await official.getByLabel('Название',{exact:true}).fill('Контрольное официальное занятие');await official.getByLabel('Ответственный организатор (публичное имя)',{exact:true}).fill('Организатор теста');
 await official.getByLabel('Адрес и точка встречи',{exact:true}).fill('Санкт-Петербург, контрольный адрес');
 await official.getByLabel('Дата',{exact:true}).fill(new Date(Date.now()+7*86400000).toISOString().slice(0,10));await official.getByLabel('Время (местное)',{exact:true}).fill('12:00');
 await official.getByLabel('Широта',{exact:true}).fill('59.9386');await official.getByLabel('Долгота',{exact:true}).fill('30.3141');
 await official.getByLabel('Повторять еженедельно',{exact:true}).selectOption('2');
 await official.getByRole('button',{name:'Сохранить черновики'}).click();await official.getByText('Создано черновиков: 2. Опубликуйте только подтверждённые занятия.').waitFor();assert.equal(officialWrites,1);
 await official.getByLabel('Причина изменения или подтверждение',{exact:true}).fill('Организатор подтвердил занятие');
 await official.getByRole('button',{name:'Опубликовать тренировку'}).click();await official.getByRole('status').filter({hasText:'Опубликована'}).waitFor();assert.equal(officialWrites,2);assert.equal(officialRows[0].status,'published');
 await official.getByLabel('Причина изменения или подтверждение',{exact:true}).fill('Контрольная отмена');await official.getByRole('button',{name:'Отменить тренировку'}).click();await official.getByRole('status').filter({hasText:'Отменена'}).waitFor();assert.equal(officialWrites,3);
 assert.ok(await official.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Official calendar overflows narrow screen');await official.screenshot({path:join(out,'admin-official-training-360.png')});
 console.log('PASS official calendar: repeated drafts, explicit publish, cancellation and narrow layout');
 await page.getByRole('navigation',{name:'Разделы администратора'}).getByRole('button',{name:'Управление приложением',exact:true}).click();
 const controlPanel=page.getByRole('region',{name:'Управление приложением',exact:true});
 await controlPanel.getByLabel('Катки',{exact:true}).uncheck();
 await controlPanel.getByLabel('Город',{exact:true}).selectOption('khb');assert.equal(await controlPanel.getByLabel('Катки',{exact:true}).isChecked(),true);
 await controlPanel.getByLabel('Причина изменения').fill('Контроль изменения видимости');
 await controlPanel.getByRole('button',{name:'Опубликовать настройки'}).click();await controlPanel.getByRole('status').filter({hasText:'Настройки опубликованы'}).waitFor();
 assert.equal(controlWrites,1);assert.equal(controls.cities.spb.rinks,false);assert.equal(controls.cities.khb.rinks,true);
 assert.ok(await controlPanel.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Controls overflow narrow screen');
 await controlPanel.screenshot({path:join(out,'admin-app-controls-360.png')});
 console.log('PASS city-specific application controls and versioned publication');
 await page.getByRole('navigation',{name:'Разделы администратора'}).getByRole('button',{name:'Главная и объявления',exact:true}).click();
 const homePanel=page.getByRole('region',{name:'Главная и объявления',exact:true});
 await homePanel.getByRole('button',{name:'Поднять: Ближайшие тренировки',exact:true}).click();
 await homePanel.getByRole('button',{name:'Создать объявление'}).click();
 await homePanel.getByLabel('Заголовок',{exact:true}).fill('Контрольное объявление');
 await homePanel.getByLabel('Сообщение',{exact:true}).fill('Проверка публикации для города');
 await homePanel.getByLabel('Причина изменения').fill('Контроль расписания');
 await homePanel.getByRole('button',{name:'Опубликовать главную'}).click();
 await homePanel.getByRole('status').filter({hasText:'Настройки главной опубликованы'}).waitFor();
 assert.equal(homeWrites,1);assert.equal(appHome.layout.spb[2],'upcoming');assert.equal(appHome.notices.spb.title,'Контрольное объявление');assert.equal(appHome.notices.khb,null);
 assert.ok(await homePanel.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Home settings overflow narrow screen');
 await homePanel.screenshot({path:join(out,'admin-app-home-360.png')});
 console.log('PASS home layout, scheduled city announcement and publication');
 await page.getByRole('navigation',{name:'Разделы администратора'}).getByRole('button',{name:'Виды спорта',exact:true}).click();
 const sportsPanel=page.getByRole('region',{name:'Виды спорта',exact:true});
 await sportsPanel.getByLabel('Новая дисциплина',{exact:true}).fill('Бадминтон');
 await sportsPanel.getByRole('button',{name:'Добавить',exact:true}).click();
 await sportsPanel.getByLabel('Футбол',{exact:true}).uncheck();
 await sportsPanel.getByLabel('Причина изменения').fill('Контроль справочника');
 await sportsPanel.getByRole('button',{name:'Опубликовать справочник'}).click();await sportsPanel.getByRole('status').filter({hasText:'Справочник опубликован'}).waitFor();
 assert.equal(sportsWrites,1);assert.equal(sportsCatalog.entries.find(e=>e.name==='Бадминтон').active,true);assert.equal(sportsCatalog.entries.find(e=>e.name==='Футбол').active,false);
 assert.ok(await sportsPanel.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Sports settings overflow narrow screen');
 await sportsPanel.screenshot({path:join(out,'admin-app-sports-360.png')});
 console.log('PASS remote sports add and archive');
 await page.getByRole('navigation',{name:'Разделы администратора'}).getByRole('button',{name:'Лимиты активности',exact:true}).click();
 const limitsPanel=page.getByRole('region',{name:'Лимиты активности',exact:true});
 await limitsPanel.getByLabel('Создание тренировок',{exact:true}).fill('0');await limitsPanel.getByLabel('Причина изменения').fill('Контроль лимитов');
 assert.equal(await limitsPanel.getByRole('button',{name:'Опубликовать лимиты'}).isEnabled(),false);
 await limitsPanel.getByLabel('Создание тренировок',{exact:true}).fill('12');
 await limitsPanel.getByRole('button',{name:'Опубликовать лимиты'}).click();await limitsPanel.getByRole('status').filter({hasText:'Лимиты опубликованы'}).waitFor();
 assert.equal(limitsWrites,1);assert.equal(appLimits.limits.trainings,12);
 assert.ok(await limitsPanel.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Limit settings overflow narrow screen');
 await limitsPanel.screenshot({path:join(out,'admin-app-limits-360.png')});
 console.log('PASS bounded server activity limits');
 await page.getByRole('navigation',{name:'Разделы администратора'}).getByRole('button',{name:'Каталоги',exact:true}).click();
 const recoveryPanel=page.getByRole('region',{name:'Каталоги',exact:true});
 await recoveryPanel.getByLabel('Тип каталога').selectOption('massage');await recoveryPanel.getByRole('button',{name:'Добавить карточку'}).click();
 await recoveryPanel.getByLabel('Название',{exact:true}).fill('Контрольный wellness');
 await recoveryPanel.getByLabel('Бассейн',{exact:true}).check();await recoveryPanel.getByLabel('Холодные купели',{exact:true}).check();
 await recoveryPanel.getByRole('button',{name:'Добавить подтверждённый рейтинг'}).click();
 await recoveryPanel.getByLabel('Оценка от 0 до 5',{exact:true}).fill('4.8');await recoveryPanel.getByLabel('Количество оценок / отзывов',{exact:true}).fill('123');
 await recoveryPanel.getByLabel('Ссылка на рейтинг (HTTPS)',{exact:true}).fill('https://example.test/reviews');
 await recoveryPanel.getByLabel('Дата проверки рейтинга (ГГГГ-ММ-ДД)',{exact:true}).fill('2026-12-22');
 await recoveryPanel.getByLabel('Официальный источник услуг (HTTPS)',{exact:true}).fill('https://example.test/services');
 await recoveryPanel.getByRole('button',{name:'Сохранить',exact:true}).click();
 await page.waitForFunction(()=>document.body.textContent.includes('Карточка сохранена')||document.body.textContent.includes('версия 1'));
 assert.ok(recoveryRecord);
 for(const width of [320,360,900]){
  await page.setViewportSize({width,height:800});
  const overflow=await recoveryPanel.evaluate(el=>{const edge=el.getBoundingClientRect().right;return {width:el.clientWidth,scrollWidth:el.scrollWidth,offenders:[...el.querySelectorAll('*')].filter(n=>n.getBoundingClientRect().right>edge+2).slice(0,12).map(n=>({tag:n.tagName,cls:typeof n.className==='string'?n.className:'',width:n.getBoundingClientRect().width,text:n.textContent.slice(0,55)}))};});
  assert.ok(overflow.scrollWidth<=overflow.width+2,'Recovery editor overflows at '+width+': '+JSON.stringify(overflow));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Recovery page overflows at '+width);
  await recoveryPanel.screenshot({path:join(out,'admin-recovery-'+width+'.png')});
 }
 console.log('PASS recovery categories and source-backed ratings');
 await page.getByRole('navigation',{name:'Разделы администратора'}).getByRole('button',{name:'Экономика',exact:true}).click();
 const economy=page.getByRole('region',{name:'Экономика',exact:true});await economy.getByText('Платёжный шлюз не готов. Новые платежи заблокированы.',{exact:true}).waitFor();await economy.getByRole('button',{name:'Разрешить оплату',exact:true}).first().waitFor();assert.equal(await economy.getByRole('button',{name:'Разрешить оплату',exact:true}).first().isEnabled(),false);const gift=economy.getByRole('region',{name:'Ручное начисление Premium'});
 await economy.getByRole('button',{name:'Управлять',exact:true}).click();
 await economy.getByPlaceholder('Причина (обязательно)').fill('Черновик отдельной операции CRM');
 assert.equal(await gift.getByRole('button',{name:'Найти аккаунт'}).isEnabled(),false);
 await gift.getByLabel('Имя или точный ID аккаунта').fill('Контрольный спортсмен');
 await gift.getByRole('button',{name:'Найти аккаунт'}).click();await gift.getByRole('button',{name:'Выбрать аккаунт'}).click();
 await gift.getByText('Получатель: Контрольный спортсмен',{exact:true}).waitFor();
 await gift.getByLabel('Подарочные дни').fill('731');await gift.getByLabel('Причина начисления').fill('Контрольное начисление');
 assert.equal(await gift.getByRole('button',{name:'Начислить Premium',exact:true}).isEnabled(),false);
 await gift.getByLabel('Подарочные дни').fill('30');await gift.getByRole('button',{name:'Начислить Premium',exact:true}).click();
 await gift.getByRole('alert').filter({hasText:'Результат начисления не подтверждён'}).waitFor();
 assert.ok(await gift.getByLabel('Подарочные дни').isDisabled());assert.ok(await gift.getByLabel('Причина начисления').isDisabled());
 await gift.getByRole('button',{name:'Проверить повтором',exact:true}).click();
 await gift.getByRole('status').filter({hasText:'повтор не добавил дней'}).waitFor();assert.equal(giftWrites,2);
 assert.equal(await economy.getByPlaceholder('Причина (обязательно)').inputValue(),'Черновик отдельной операции CRM');
 assert.equal(await gift.getByRole('button',{name:'Начислить Premium',exact:true}).count(),0);
 for(const width of [320,360,900]){await page.setViewportSize({width,height:800});assert.ok(await gift.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Premium grant editor overflows at '+width);await gift.screenshot({path:join(out,'premium-grant-'+width+'.png')});}
 console.log('PASS Premium account search, bounded input, same-key retry and independent CRM draft');

 assert.deepEqual(errors,[]);
 console.log('PASS NPD registry evidence and responsive layout');
 console.log('PASS admin overview: authenticated metrics, bounded queues, partial failure and retry, responsive layout and direct navigation');
 console.log('PASS referral settings exact percent, client validation, versioned save and immutable synthetic case on narrow admin UI');
 console.log('PASS ambassador preliminary review and non-payable simulation/refund on narrow admin UI');
 console.log('PASS admin catalogue draft, required publication fields, gallery upload and preview, published price/rating, archive, restore');
}catch(e){console.error('Admin catalogue browser check failed:',e);throw e;}finally{await browser.close();}
