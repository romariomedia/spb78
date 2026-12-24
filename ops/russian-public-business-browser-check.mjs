// All partner-cabinet tabs in the exact migrated-production bundle. Every network
// request is intercepted; no real user, business, advertisement, checkout or payment.
// The enabled checkout fixture validates the existing first-party handoff only.
import assert from 'node:assert/strict';
import {mkdir,readFile,stat} from 'node:fs/promises';
import {extname,isAbsolute,join,relative,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {defaultSportsCatalog} from '../shared/app-sports-catalog.js';
import {defaultAppHome} from '../shared/app-home.js';
import {defaultUiControls} from '../shared/app-ui-controls.js';
import {CITIES} from '../shared/cities.js';
import {normalizeCityDirectoryCard} from '../shared/city-directory-policy.js';
import {PUBLIC_DISSEMINATION_VERSION as version} from '../shared/public-consent-policy.js';
const {chromium}=await import(pathToFileURL(join(process.env.SB78_PLAYWRIGHT_DIR,'node_modules/playwright/index.mjs')).href);
const origin='https://sportbuddy78.pro',root=resolve('dist-migrated-production'),out='mobile-browser-results';
const readFixture=async name=>JSON.parse(await readFile(new URL('../data/'+name,import.meta.url),'utf8'));
const [curated,recovery]=await Promise.all([readFixture('sb78-curated-city-2026-12.json'),readFixture('sb78-curated-recovery-2026-12-22.json')]);
assert.match(await readFile(join(root,'index.html'),'utf8'),/sb78-build-scope" content="migrated-production/);
const uid='12345678-1234-1234-1234-123456789012';
const launch='2026-12-31T21:00:00.000Z',until='2027-02-01T21:00:00.000Z';
const premium={active:true,betaFree:false,subscriptionPlan:'premium',premiumUntil:until,effectiveUntil:until,betaEndsAt:launch,checkoutAvailable:false,pricingRevision:1,plans:[{plan:'monthly',days:30,rubles:790,amount:'790.00',currency:'RUB'},{plan:'yearly',days:365,rubles:5900,amount:'5900.00',currency:'RUB'}]};
const sport={profile:{mainSport:'',level:'beginner',rankTitle:'',yearsExperience:0,declaredAchievements:[],rankVerification:'declared',levelLabel:'Начинающий',publicEnabled:false,publicSlug:''},progress:{tier:'gold',cycleDays:18,cycleWorkouts:10,totals:{bronze:7,silver:7,gold:18},cyclesCompleted:{bronze:1,silver:1,gold:0},lastClaimDayKey:null,hasWorkoutEver:true},medals:32,totalWorkouts:14,premiumUntil:null};
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.jpeg':'image/jpeg','.jpg':'image/jpeg','.woff2':'font/woff2','.ico':'image/x-icon'};
const fixtureTrainers=[{id:'trainer-fixture-1',name:'Александр Тестовый Тренер',locationName:'Санкт-Петербург, Приморский район',publicConsentVersion:version,personalTrainer:{enabled:true,status:'verified',trainerLevel:'pro',sports:['Бег','Футбол'],verifiedAt:launch,hourlyRate:2500,serviceDescription:'Индивидуальные тренировки, техника бега и общая физическая подготовка.',isPromoted:true}}];
const browser=await chromium.launch({headless:true,executablePath:process.env.SB78_BROWSER_PATH||undefined});
await mkdir(out,{recursive:true});
let failures=0;
try{
 for(const width of [320,360,412])for(const city of [width===360?'khb':'spb']){
  const context=await browser.newContext({viewport:{width,height:780},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:width===412?'reduce':'no-preference'});
  const page=await context.newPage();page.setDefaultTimeout(10000);
  const errors=[],unknown=[],external=[];
  const at='2027-01-02T00:00:00.000Z',end='2027-03-30T21:00:00.000Z',entityType=width===320?'self_employed':width===360?'ip':'legal_entity',npd=width!==412,legalName=entityType==='legal_entity'?'ООО Синтетический клуб':'Синтетический владелец';
  const identity={entityType,legalName,inn:entityType==='legal_entity'?'1234567890':'123456789012',ogrn:entityType==='self_employed'?'':entityType==='ip'?'123456789012345':'1234567890123'};
  const application={id:'12345678-1234-4234-8234-123456789abc',subjectType:'venue',city,details:{...identity,npd,publicConsent:false,providerType:null,recoveryKind:null,name:'Синтетический клуб',address:'Тестовый адрес 12',description:'Спортивный клуб для тестирования.',contact:'fixture@example.test',website:'https://example.test',services:'Баскетбол'},status:'approved',response:'Проверено',subjectId:'partner-fixture',revision:2,createdAt:at,updatedAt:at};
  let card={subjectType:'venue',subjectId:'partner-fixture',city,requiredComplete:true,revision:1,published:true,editable:true,mayPublish:true,visibility:'visible',card:{name:'Синтетический клуб',description:'Спортивный клуб для тестирования.',priceText:'900 ₽',sports:['Баскетбол'],amenities:[],phone:'+7 900 000 00 00',address:'Тестовый адрес 12',coordinates:city==='khb'?{lat:48.48,lng:135.07}:{lat:59.94,lng:30.31},photos:[]}};
  let legal={profile:{...identity,address:entityType==='legal_entity'?'Юридический адрес 12':'',email:'fixture@example.test',phone:'',representative:entityType==='legal_entity'?'Тестовый директор':'',basis:entityType==='legal_entity'?'Устав':'',ready:true,errors:[]},revision:1,offerVersion:'SB78-B2B-FIXTURE',legalVersion:'fixture'};
  let ads=[],checkoutEnabled=false,checkoutWrites=0,cardWrites=0,legalWrites=0;
  const counts={views:2,clicks:1,leads:1},entry={subjectType:'venue',subjectId:card.subjectId,ownerUserId:uid,label:card.card.name,activeUntil:end,paidUntil:null,complimentaryUntil:end,foundingCoachUntil:null,promotedUntil:null,adminPaused:false,allowed:true,isPromoted:false,expiresSoon:false,checkoutAvailable:false,series:Array.from({length:30},(_,i)=>({day:'2026-12-'+String(i+1).padStart(2,'0'),views:i===29?2:0,clicks:i===29?1:0,leads:i===29?1:0})),metrics:{total30:counts,total7:counts,conversion30:50,clickRate30:50},finance:{revenue30Rub:0,testVolume30Rub:1000,testManualReview30:1}};
  const contract={id:'payment-id',contractNumber:'SB78-fixture',contractVersion:'fixture',subjectType:'venue',subjectId:card.subjectId,subjectLabel:card.card.name,product:'business_subscription',amountRub:1000,currency:'RUB',createdAt:at,serviceStart:at,serviceUntil:'2027-02-02T00:00:00.000Z',test:true};
  const profile={id:uid,name:'Тестовый Атлет',cityId:city,bio:'',sports:[],isVerified:false,publicationEligible:false,rating:0,gender:'male'};
  const dateKey=new Intl.DateTimeFormat('sv-SE',{timeZone:CITIES[city].timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()+2*86400000));
  const event={id:'fixture-public-event-'+city,title:'Контрольный спортивный матч',description:'Синтетическое событие для проверки публичной сборки.',category:'spectator',audienceMode:'spectator',sport:'Хоккей',locationName:'Контрольная арена',address:CITIES[city].name+', тестовый адрес',officialSourceUrl:'https://example.test/fixture',dateKey,time:'19:00',startsAt:Date.parse(dateKey+'T19:00:00'+CITIES[city].offset),status:'published'};
  await page.addInitScript(({uid})=>{localStorage.setItem('sb78:tour:v2:'+uid,'seen');},{uid});
  page.on('pageerror',e=>errors.push(e.stack||e.message));
  await context.route('**/*',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.origin!==origin){external.push(u.origin);await route.abort();return;}
   if(!u.pathname.startsWith('/api/')){
    const path=resolve(root,'.'+decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));
    const rel=relative(root,path);if(rel.startsWith('..')||isAbsolute(rel)||!(await stat(path).catch(()=>null))?.isFile()){await route.fulfill({status:404,body:'Missing synthetic static file'});return;}
    await route.fulfill({status:200,path,contentType:mime[extname(path)]||'application/octet-stream'});return;
   }
   const path=u.pathname.slice('/api'.length),body=()=>request.postDataJSON();let data;
   switch(path){
    case '/presentation':data={items:[],uiControls:defaultUiControls,appHome:defaultAppHome,sportsCatalog:defaultSportsCatalog};break;
    case '/auth/offer':data={goals:[7,14,28],trialDays:30};break;
    case '/auth/login':data={uid,accessToken:'fixture-access',refreshToken:'fixture-refresh',expiresIn:3600};break;
    case '/auth/me':data={uid,name:profile.name,city:CITIES[city].name};break;
    case '/profile/me':data={profile};break;
    case '/friends/list':data={friendIds:[],friendRequestsSent:[],friendRequestsReceived:[]};break;
    case '/matches/state':data={likedUserIds:[],matchIds:[]};break;
    case '/business/applications':data={cabinet:true,items:[application]};break;
    case '/business/state':data={enabled:checkoutEnabled,commercialOpen:checkoutEnabled,commercialLaunchAt:end,checkoutAvailable:checkoutEnabled,tariffCategory:npd?'npd':'business',plans:['trainer','venue','massage'].map(subjectType=>({subjectType,label:subjectType==='trainer'?'Тренер':subjectType==='venue'?'Площадка':'Восстановление',monthlyRub:npd?490:990,yearlyRub:npd?4900:9900,standardMonthlyRub:990,standardYearlyRub:9900,npdMonthlyRub:490,npdYearlyRub:4900,promotionRub:299,promotionDays:7,revision:1})),subscriptions:[{...entry,checkoutAvailable:checkoutEnabled}]};break;
    case '/business/cards':data={items:[card],selfService:true,pilotFrom:'2027-01-01T00:00:00+03:00',pilotUntil:'2027-03-31T00:00:00+03:00',pilotActive:true,photoLibraryEnabled:true,videoPublicationEnabled:false};break;
    case '/business/cards/save':{const input=body();assert.equal(input.subjectId,card.subjectId);assert.equal(input.revision,card.revision);cardWrites++;card={...card,revision:card.revision+1,card:{...card.card,...input.changes},published:input.published};data=card;break;}
    case '/business/photos/list/venue/partner-fixture':data={limit:24,items:[]};break;
    case '/business/dashboard':data={entries:[entry],nextCursor:null,generatedAt:at,metricsMeaning:'deduplicated_interactions_not_confirmed_sales'};break;
    case '/business/ad-requests':data={items:ads};break;
    case '/business/ad-requests/create':{const input=body();assert.equal(input.subjectId,card.subjectId);data={id:input.requestId,subjectType:input.subjectType,subjectId:input.subjectId,format:input.format,brief:input.brief,status:'new',response:'',revision:1,createdAt:at,updatedAt:at};ads=[data];break;}
    case '/business/legal-profile':if(request.method()==='POST'){const input=body();assert.equal(input.revision,legal.revision);legalWrites++;legal={...legal,revision:legal.revision+1,profile:{...input.profile,ready:true,errors:[]}};data={...legal,ok:true};}else data=legal;break;
    case '/business/contracts':data={contracts:[contract],nextCursor:null};break;
    case '/business/contracts/download':assert.equal(body().contractId,contract.id);await route.fulfill({status:200,contentType:'application/rtf',body:'{\\rtf1 TEST fixture}'});return;
    case '/rewards/partner-analytics':data={days:body().days,asOf:at,usageConfirmed:null,audience:null,groups:['ticket','gear','coupon','certificate'].map(category=>({category,available:0,issued:0,received:0,usageConfirmed:null,needsHelp:0,awaiting:0,expiredPending:0,unlinkedIssued:0,receiptSeconds:0,reasons:{partner_refused:0,cannot_contact:0,terms_mismatch:0,other:0}}))};break;
    case '/checkout/start':{assert.equal(checkoutEnabled,true);checkoutWrites++;const input=body();assert.equal(input.product,'business');assert.equal(input.amountRub,npd?490:990);data={requestId:input.requestId,currency:'RUB',amountRub:input.amountRub,url:origin+'/pay/'+'a'.repeat(64),expiresAt:new Date(Date.now()+300000).toISOString()};break;}

    case '/referrals/state':data={enabled:false};break;
    case '/profile/consent':data={ok:true,version,consent:{active:false,version,groups:[],grantedAt:'',revokedAt:''}};break;
    case '/images/profile':data={avatarAssetId:null,portfolioAssetIds:[],revision:0};break;
    case '/premium/state':data=premium;break;
    case '/sport-id/state':data={...sport,ascent:{medals:32,workouts:14,level:5,eligible:false,rewardEnabled:false,reward:null}};break;
    case '/sport-id/claim':data={progress:{...sport.progress,lastClaimDayKey:new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())},medals:sport.medals,streak:1,rewardGiven:false,promoted:false,newTier:'gold',promo:null};break;
    case '/trainings/home':case '/trainings/list':data={trainings:[]};break;
    case '/trainings/weekly-credits':data={complete:true,knownCompleted:0,completed:0,since:'2026-12-10T00:00:00Z',asOf:'2026-12-17T00:00:00Z'};break;
    case '/trainings/inbox':data={groups:[],hasMore:false};break;
    case '/notifications/list':data={notifications:[]};break;
    case '/chats/direct/list':data={chats:[]};break;
    case '/feed/list':data={posts:[],nextCursor:null,retentionDays:30};break;
    case '/partners/feed':data={visible:false,partners:[]};break;
    case '/stories/list':data={videoEnabled:true,stories:[]};break;
    case '/city/meetings/list':{const input=body();data={meetings:input.kind==='event'&&input.catalogId===event.id?[{id:'fixture-meeting',city,kind:'event',catalogId:event.id,title:'Тестовая компания болельщиков',startsAt:event.startsAt,capacity:10,count:1,joined:true,owner:false,archived:false,status:'open',participants:[]}]:[],canAttend:false};break;}
    case '/city/meetings/history':{const id=body().meetingId;assert.ok(['fixture-meeting','fixture-archive-meeting'].includes(id));data={messages:[{id:'fixture-message',text:id==='fixture-archive-meeting'?'Сообщение из архива':'Тестовое сообщение',createdAt:new Date().toISOString(),mine:true}],readThroughId:null,nextCursor:null,archived:id==='fixture-archive-meeting'};break;}
    case '/city/meetings/archive':data={meetings:[{id:'fixture-archive-meeting',city,kind:'event',catalogId:event.id,title:'Завершённая встреча',startsAt:Date.now()-3*86400000,capacity:10,count:1,joined:true,owner:false,archived:true,status:'open',participants:[]}],hasMore:false};break;
    case '/city/meetings/inbox':data={meetings:[],hasMore:false};break;
    case '/business/event':await route.fulfill({status:503,json:{error:'SYNTHETIC_OPTIONAL_ANALYTICS_FAILURE'}});return;
    case '/places/list':{
     const input=body();assert.equal(input.city,city);
     data={authoritative:true,items:(input.subjectType==='massage'?recovery.places:curated.venues).filter(x=>x.city===city&&(input.subjectType!=='massage'||x.card.isPublished)).map(x=>({...x.card,id:x.id,isPromoted:false})),nextCursor:null};break;
    }
    case '/city/catalog':{
     const input=body();const rows=input.kind==='event'?[{city,kind:'event',card:event}]:curated.directory;
     data={authoritative:true,kind:input.kind,city:input.city,items:rows.filter(x=>x.city===input.city&&x.kind===input.kind&&(!input.eventId||x.card.id===input.eventId)).map(x=>normalizeCityDirectoryCard(x.kind,x.card,{city:x.city})),nextCursor:null};break;
    }
    case '/sport-id/trainers':data={trainers:fixtureTrainers,nextCursor:null};break;
    default:unknown.push(path);await route.fulfill({status:404,json:{error:'NOT_SYNTHETIC_FIXTURE'}});return;
   }
   await route.fulfill({status:200,json:data});
  });
  const nav=page.getByRole('navigation',{name:'Основная навигация'});
  const shot=async label=>{await page.screenshot({path:join(out,`b2b-audit-${width}-${label}.png`)});};
  try{
   await page.goto(origin+'/');
   await page.locator('input[type=email]').fill('fixture@example.test');await page.locator('input[type=password]').fill('Fixture123456');await page.getByRole('button',{name:'Войти по e-mail',exact:true}).click();await nav.waitFor();
   await nav.getByRole('button',{name:'Профиль',exact:true}).tap();
   await page.getByRole('button',{name:/Кабинет партнёра/}).tap();
   await page.getByRole('heading',{name:'Кабинет партнёра'}).waitFor();
   const guide=page.getByRole('dialog',{name:'SPORTBUDDY78 BUSINESS'});await guide.waitFor();await guide.getByRole('button',{name:'Закрыть подсказку'}).tap();await guide.waitFor({state:'hidden'});
   const cabin=page.getByRole('navigation',{name:'Разделы кабинета'}),business=page.locator('.sb-business').first();
   const tab=async label=>{await cabin.getByRole('button',{name:label,exact:true}).tap();};
   const fits=async label=>{assert.ok(await business.evaluate(el=>el.scrollWidth<=el.clientWidth+2),label+' horizontal overflow');await shot(label);};
   await page.getByRole('heading',{name:'Результаты за 30 дней'}).waitFor();await page.getByText('Взаимодействия, не подтверждённые продажи.',{exact:false}).waitFor();await fits('overview');
   await tab('Карточки');await page.getByRole('button',{name:'Редактировать →'}).tap();
   await page.getByLabel('Стоимость услуг',{exact:false}).fill('1500 ₽ / час');
   await page.getByRole('button',{name:'Сохранить изменения',exact:true}).tap();await page.getByText('Изменения сохранены в карточке городского каталога.',{exact:true}).waitFor();assert.equal(cardWrites,1);assert.equal(card.card.priceText,'1500 ₽ / час');await fits('card-save');
   await tab('Аналитика');await page.getByRole('heading',{name:'Аналитика размещений'}).waitFor();
   await page.getByRole('img',{name:'Просмотры за 30 дней'}).waitFor();
   await page.getByRole('button',{name:'7 дней',exact:true}).first().tap();await page.getByRole('img',{name:'Просмотры за 7 дней'}).waitFor();
   await page.getByText('Тестовый оборот · 30 дней',{exact:true}).waitFor();await page.getByText('За период выдач пока нет. Статистика появится после первых реальных наград.',{exact:true}).waitFor();await fits('analytics');
   await tab('Реклама');await page.getByRole('heading',{name:'Расширяйте аудиторию'}).waitFor();
   await page.getByLabel('Расскажите о задаче',{exact:false}).fill('Тестовая рекламная интеграция для кабинета партнёра');
   await page.getByRole('button',{name:'Отправить заявку',exact:true}).tap();await page.getByText('Заявка отправлена. Ответ появится в истории.',{exact:true}).waitFor();assert.equal(ads.length,1);await fits('ads');
   await tab('Тарифы');await page.getByText('Оплата пока не подключена.',{exact:true}).waitFor();await page.getByText('Ваш тариф:',{exact:false}).waitFor();
   assert.equal(await page.locator('.sb-business-tariff-options strong').count(),6);assert.ok((await page.locator('.sb-business-tariff-options strong').allTextContents()).some(v=>v.replace(/\s/g,'')===(npd?'490₽':'990₽')));assert.equal(await page.getByRole('button',{name:'Открыть страницу оплаты',exact:true}).count(),0);assert.equal(checkoutWrites,0);await page.locator('.sb-business-tariff-grid').scrollIntoViewIfNeeded();await fits('tariffs-disabled');
   await tab('Документы');await page.getByText('Реквизиты заполнены',{exact:false}).waitFor();assert.equal(await page.getByRole('combobox',{name:'Статус заказчика'}).isEnabled(),false);await page.getByLabel('E-mail для договора').fill('new@example.test');
   await page.getByRole('button',{name:'Сохранить реквизиты'}).tap();await page.getByText('Реквизиты сохранены.',{exact:true}).waitFor();assert.equal(legalWrites,1);assert.equal(legal.profile.email,'new@example.test');
   await page.getByText('Тестовый документ — не подтверждает реальную оплату',{exact:true}).waitFor();const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Скачать RTF'}).tap()]);assert.match(download.suggestedFilename(),/TEST/);await fits('documents');
   checkoutEnabled=true;await tab('Тарифы');await page.getByText('КОММЕРЧЕСКИЙ ПЕРИОД',{exact:true}).waitFor();await page.getByRole('button',{name:'1 месяц · '+(npd?'490':'990')+' ₽',exact:true}).tap();await page.getByRole('button',{name:'Открыть страницу оплаты',exact:true}).waitFor();assert.equal(checkoutWrites,1);await fits('checkout-synthetic');
   assert.deepEqual(errors,[]);assert.deepEqual([...new Set(unknown)],[]);assert.deepEqual([...new Set(external)],[]);
   console.log('PASS production B2B '+width+'px '+entityType+' — cabinet, price, analytics, ads, documents, disabled and synthetic checkout');
  }catch(e){failures++;console.error('FAIL B2B audit',city,width,e.stack,'pageErrors',errors,'unknown',unknown,'external',external);await shot('failure').catch(()=>{});}
  finally{await context.close();}
 }
}finally{await browser.close();}
assert.equal(failures,0,'Migrated-production business browser check failed');
