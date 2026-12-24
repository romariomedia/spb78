// Exercise the exact migrated-production bundle (including its public CSP) without
// contacting production: every request is fulfilled from an isolated fixture or
// a local static build file, and every other origin is blocked.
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
 for(const width of [320,360,412])for(const city of ['spb','khb']){
  const context=await browser.newContext({viewport:{width,height:780},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:width===412?'reduce':'no-preference'});
  const page=await context.newPage();page.setDefaultTimeout(10000);
  const errors=[],unknown=[],external=[];
  let referralMode='error',referralCode=null,referralWrites=0,referralQualified=false,referralApplication=null;
  const referralTerms={revision:1,bonusDays:7,inviterCapDays:28,qualificationDays:3,windowDays:14,minPortfolio:2,milestoneCount:10,milestoneDays:365,b2cBps:2500,b2bBps:3000,commissionMonths:12};
  const referralState=()=>referralMode==='disabled'?{enabled:false,terms:referralTerms}:{enabled:true,code:referralCode,total:referralQualified?13:2,qualified:referralQualified?10:0,pending:referralQualified?2:1,expired:1,yearGrant:referralQualified?{days:337,milestoneCount:10}:null,earnedDays:referralQualified?365:0,yearGranted:referralQualified,canApply:referralQualified,applicationStatus:referralApplication,incomingStatus:'none',incoming:null,terms:referralTerms,linkMode:'public',payoutsAvailable:false};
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
    case '/business/applications':data={cabinet:false,items:[]};break;
    case '/referrals/state':if(referralMode==='error'){await route.fulfill({status:503,json:{error:'REFERRAL_UNAVAILABLE'}});return;}data=referralState();break;
    case '/referrals/code':assert.equal(request.method(),'POST');assert.deepEqual(body(),{});assert.equal(referralMode,'enabled');referralWrites++;referralCode='SB78R-0123456789ABCDEFABCD';data=referralState();break;
    case '/referrals/recheck':assert.equal(request.method(),'POST');data=referralState();break;
    case '/referrals/apply':assert.equal(request.method(),'POST');assert.equal(referralQualified,true);referralApplication='pending';data=referralState();break;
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
  const nav=page.getByRole('navigation',{name:'Основная навигация'}),hub=page.locator('.sb-city-hub');
  const back=page.getByRole('button',{name:'Назад на предыдущий экран',exact:true});
  const open=async category=>{await hub.locator('.sb-city-banner[data-category='+category+']').click();};
  const toHub=async()=>{await page.getByRole('button',{name:'Назад в город',exact:true}).click();await hub.waitFor();};
  const shot=async label=>{await page.screenshot({path:join(out,`public-city-${city}-${width}-${label}.png`)});};
  const modalUsable=async dialog=>{
   await dialog.waitFor();
   // Do not locate or click the close button yet: that would let Playwright
   // scroll a broken inline dialog into view and hide the original regression.
   const geometry=await dialog.evaluate(el=>{
    const o=el.parentElement,h=el.querySelector('.sb-stage-modal-header'),b=el.querySelector('.sb-stage-modal-body'),c=h?.querySelector('button');const r=c?.getBoundingClientRect();
    return {fixed:getComputedStyle(o).position==='fixed',body:b?.clientHeight,scroll:b?.scrollHeight,overflow:b&&getComputedStyle(b).overflowY,top:r?.top,bottom:r?.bottom,left:r?.left,right:r?.right,vw:innerWidth,vh:innerHeight};
   });
   assert.ok(geometry.fixed&&geometry.body>100&&['auto','scroll'].includes(geometry.overflow)&&geometry.top>=-1&&geometry.bottom<=geometry.vh+1&&geometry.left>=-1&&geometry.right<=geometry.vw+1,JSON.stringify(geometry));
   if(geometry.scroll>geometry.body+4){await dialog.locator('.sb-stage-modal-body').evaluate(el=>el.scrollTo({top:el.scrollHeight,behavior:'instant'}));await dialog.locator('.sb-stage-modal-body').evaluate(el=>new Promise(resolve=>requestAnimationFrame(resolve)));assert.ok(await dialog.locator('.sb-stage-modal-body').evaluate(el=>el.scrollTop>0),'Long recovery detail scrolls');}
  };
  const close=async dialog=>{await dialog.getByRole('button',{name:'Закрыть',exact:true}).click();await dialog.waitFor({state:'hidden'});assert.notEqual(await page.evaluate(()=>document.body.style.overflow),'hidden','Catalog scroll restored');};
  const edgeSwipe=async target=>{
   await target.evaluate(el=>{
    const p=(x)=>new Touch({identifier:1,target:el,clientX:x,clientY:300});
    const emit=(type,x,end)=>el.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches:end?[]:[p(x)],targetTouches:end?[]:[p(x)],changedTouches:[p(x)]}));
    emit('touchstart',35,false);emit('touchmove',90,false);emit('touchend',150,true);
   });
  };
  try{
   await page.goto(origin+'/');
   await page.locator('input[type=email]').fill('fixture@example.test');await page.locator('input[type=password]').fill('Fixture123456');await page.getByRole('button',{name:'Войти по e-mail',exact:true}).click();await nav.waitFor();
   await nav.getByRole('button',{name:'Город',exact:true}).click();await hub.waitFor();
   assert.equal(await page.getByRole('button',{name:/Архив моих встреч и чатов/}).count(),0,'Archive does not belong above the City banner');
   await open('recovery');
   const recoveryRows=page.locator('.sb-recovery-list-card'),published=recovery.places.filter(x=>x.city===city&&x.card.isPublished);
   await recoveryRows.first().waitFor();assert.equal(await recoveryRows.count(),published.length);
   // At the normal 360px viewport, open every live fixture. Other sizes verify
   // first and final card: even a long scrolled list must never hide a dialog.
   const selected=width===360?published:[published[0],published.at(-1)];
   for(const [i,row] of selected.entries()){
    const card=recoveryRows.filter({has:page.getByRole('button',{name:row.card.name,exact:true})});
    const target=i%3===0?card.getByRole('button',{name:row.card.name,exact:true}):i%3===1?card.getByRole('button',{name:'Подробнее: '+row.card.name}):card.getByRole('button',{name:'Услуги и запись'});
    await target.tap();
    const dialog=page.getByRole('dialog',{name:row.card.name,exact:true});await modalUsable(dialog);
    await dialog.getByRole('heading',{name:'О месте',exact:true}).waitFor();await dialog.getByRole('link',{name:/Записаться|Связаться с медцентром/}).waitFor();
    if(i===0){await shot('recovery');await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.notEqual(await page.evaluate(()=>document.body.style.overflow),'hidden');assert.ok(await recoveryRows.first().isVisible(),'Escape closes only the detail');}
    else await close(dialog);
   }
   await toHub();
   // Deep link via catalog search enters the same recovery modal and must
   // return to its catalogue, not skip straight to the city landing.
   const name=published[0].card.name;
   await hub.getByRole('searchbox',{name:'Поиск по спортивному городу'}).fill(name);
   await hub.locator('.sb-city-result').filter({hasText:name}).first().tap();
   const fromSearch=page.getByRole('dialog',{name,exact:true});await modalUsable(fromSearch);await close(fromSearch);await toHub();
   await open('places');const places=page.getByRole('dialog',{name:'Спортивные площадки'});await places.waitFor();
   await places.locator('.sb-venue-list-card').first().tap();await places.locator('.sb-venue-detail').waitFor();await places.getByRole('button',{name:'Назад',exact:true}).tap();await places.getByRole('button',{name:'Закрыть площадки'}).tap();await hub.waitFor();
   for(const category of ['leisure','rinks']){
    await open(category);const list=page.locator('.stage-directory .sb-directory-list-card');await list.first().waitFor();
    await list.first().getByRole('button',{name:'О месте',exact:true}).tap();const detail=page.locator('.sb-directory-detail');await detail.waitFor();
    await detail.locator('.sb-catalog-story').waitFor();assert.ok(await detail.locator('.sb-catalog-story').isVisible());
    if(category==='leisure'){
     if(city==='spb'){
      await detail.getByRole('button',{name:'Создать встречу здесь'}).tap();await detail.getByLabel('Название',{exact:true}).waitFor();
      await page.keyboard.press('Escape');await detail.getByLabel('Название',{exact:true}).waitFor({state:'hidden'});assert.ok(await detail.isVisible(),'Back closes only meeting draft');await page.waitForTimeout(380);
     }
     await edgeSwipe(detail.locator('.sb-catalog-story h4'));await detail.waitFor({state:'hidden'});await list.first().waitFor();
     assert.equal(await hub.count(),0,'Swipe goes back only one level');await page.waitForTimeout(450);
    }else{await page.getByRole('button',{name:'К каталогу',exact:true}).tap();await list.first().waitFor();}
    await toHub();
   }
   await open('events');const eventCard=page.locator('.stage-directory .sb-city-event-card');await eventCard.waitFor();
   await eventCard.getByRole('button',{name:'Подробнее: '+event.title}).tap();await page.locator('.sb-directory-detail').getByRole('heading',{name:'О событии',exact:true}).waitFor();
   const eventDetail=page.locator('.sb-directory-detail');await eventDetail.getByRole('button',{name:'Открыть чат',exact:true}).tap();await eventDetail.getByText('Тестовое сообщение',{exact:true}).waitFor();
   await eventDetail.getByRole('button',{name:'Закрыть чат',exact:true}).tap();await eventDetail.getByText('Тестовое сообщение',{exact:true}).waitFor({state:'hidden'});assert.ok(await eventDetail.isVisible());
   await eventDetail.getByRole('button',{name:'Открыть чат',exact:true}).tap();await eventDetail.getByText('Тестовое сообщение',{exact:true}).waitFor();
   await page.waitForTimeout(380);await page.keyboard.press('Escape');await eventDetail.getByText('Тестовое сообщение',{exact:true}).waitFor({state:'hidden'});assert.ok(await eventDetail.isVisible(),'Back closes only meeting chat');
   await page.waitForTimeout(380);await page.keyboard.press('Escape');await eventCard.waitFor();
   await eventCard.getByRole('button',{name:event.title,exact:true}).tap();await page.locator('.sb-directory-detail').waitFor();await page.getByRole('button',{name:'К каталогу'}).tap();await toHub();
   await open('trainers');const trainer=page.getByRole('region',{name:'Карусель тренеров'});await trainer.waitFor();await trainer.getByRole('button',{name:'Карточка тренера'}).tap();await page.getByRole('button',{name:'Отправить заявку',exact:true}).waitFor();
   await page.getByRole('button',{name:'К каталогу'}).tap();await trainer.waitFor();await toHub();
   await page.waitForTimeout(380);await back.tap();await nav.getByRole('button',{name:'Главная',exact:true}).waitFor();assert.equal(await nav.getByRole('button',{name:'Главная',exact:true}).getAttribute('aria-current'),'page');
   // Opening the same event from the home feed must reveal its local detail,
   // not scroll to the unrelated beginning of Home; Back restores that list.
   const homeEvents=page.locator('.stage-home-events');await homeEvents.locator('.stage-home-events-toggle').tap();
   const homeCard=homeEvents.locator('.sb-city-event-card');await homeCard.getByRole('button',{name:'Подробнее: '+event.title}).tap();
   const embeddedDetail=homeEvents.locator('.sb-directory-detail');await embeddedDetail.waitFor();
   const embeddedBack=homeEvents.getByRole('button',{name:'К афише на главной'});assert.ok(await embeddedBack.evaluate(el=>{const r=el.getBoundingClientRect(),h=document.querySelector('.stage-header').getBoundingClientRect();return r.top>=h.bottom-1&&r.bottom<innerHeight-30;}),'Embedded detail is revealed below the sticky header');
   await embeddedBack.tap();await homeCard.waitFor();assert.equal(await homeEvents.locator('.stage-directory').count(),0);
   await homeCard.getByRole('button',{name:'Подробнее: '+event.title}).tap();await embeddedDetail.waitFor();await page.waitForTimeout(380);await page.keyboard.press('Escape');await homeCard.waitFor();
   await page.waitForTimeout(380);await page.keyboard.press('Escape');await homeEvents.locator('.stage-home-events-panel').waitFor({state:'hidden'});
   if(width===320){
    await page.getByRole('button',{name:'Обзор SportBuddy78'}).tap();const welcome=page.getByRole('dialog',{name:'Обзор SportBuddy78'});await welcome.waitFor();
    assert.equal(await welcome.locator('.sb-tour-slide').evaluate(el=>getComputedStyle(el).aspectRatio),'9 / 16');await shot('overview-9x16');
    for(let i=0;i<6;i++){await welcome.getByRole('button',{name:'Далее',exact:true}).tap();if(i===2){await welcome.locator('.sb-meeting-safety').getByText(/Не соглашайтесь на первую встречу в кафе или ресторане/).waitFor();await page.waitForFunction(()=>{const img=document.querySelector('.sb-tour-city-art img');return img?.complete&&img.naturalWidth>0;});assert.ok(await welcome.locator('.sb-meeting-safety').evaluate(el=>el.getBoundingClientRect().bottom<=el.closest('.sb-stage-modal-body').getBoundingClientRect().bottom+2),'first meeting safety visible on portrait slide');await shot('overview-first-meeting');}}await welcome.getByText('Одна медаль за вход в день по московскому времени.').waitFor();await welcome.getByText('25 из 30 дней + 14 подтверждённых тренировок',{exact:true}).waitFor();await shot('overview-medals');
    await welcome.getByRole('button',{name:'Далее',exact:true}).tap();await welcome.getByText('Твоя вершина · уровень 30').waitFor();assert.ok(await welcome.getByText(/100 дней Premium и мерч SB78/).isVisible());await shot('overview-summit');await welcome.getByRole('button',{name:'Готово'}).tap();await welcome.waitFor({state:'hidden'});
   }
   // The live public UI must remain informative even when referrals are not yet enabled.
   await nav.getByRole('button',{name:'Профиль',exact:true}).tap();
   if(width===320||width===360&&city==='spb'){
    const ascent=page.getByRole('region',{name:'Спортивный прогресс'});await ascent.waitFor();assert.equal(await ascent.locator('.stage-ascent-marker').getAttribute('data-level'),'5');
    await ascent.getByRole('progressbar',{name:'Тренировки до следующего уровня'}).waitFor();await ascent.getByRole('button',{name:'Вершина, уровень 30'}).tap();const goal=page.getByRole('dialog',{name:'Профи · Уровень 30'});await goal.getByText('Подтверждённых тренировок · 100',{exact:true}).waitFor();await modalUsable(goal);await shot('summit-details');await close(goal);
   }
   await page.getByRole('button',{name:/Архив моих встреч и чатов/}).tap();const archive=page.getByRole('region',{name:'Архив моих встреч и чатов'});await archive.getByText('Завершённая встреча',{exact:true}).waitFor();assert.equal(await nav.getByRole('button',{name:'Профиль',exact:true}).getAttribute('aria-current'),'page');
   await archive.getByRole('button',{name:'Открыть архив чата'}).tap();await archive.getByText('Сообщение из архива',{exact:true}).waitFor();assert.equal(await archive.locator('textarea').count(),0);await page.keyboard.press('Escape');await archive.getByText('Сообщение из архива',{exact:true}).waitFor({state:'hidden'});assert.ok(await archive.isVisible());await archive.getByRole('button',{name:'К профилю',exact:true}).tap();await page.getByRole('button',{name:/Архив моих встреч и чатов/}).waitFor();
   await page.getByRole('button',{name:/Пригласить друзей/}).tap();
   const invitePanel=page.getByRole('region',{name:'Приглашения и амбассадоры'});
   await invitePanel.getByText('Не удалось загрузить программу приглашений. Проверьте подключение и повторите.').waitFor();
   assert.equal(await invitePanel.getByLabel('Ссылка на SportBuddy78').inputValue(),origin+'/');
   assert.equal(await invitePanel.getByRole('button',{name:'Поделиться сайтом'}).isVisible(),true);
   referralMode='disabled';await invitePanel.getByRole('button',{name:'Повторить загрузку'}).tap();
   await invitePanel.getByText('Реферальная программа сейчас отключена. Персональные коды и бонусы пока недоступны.').waitFor();
   await invitePanel.getByText('ПРЕДВАРИТЕЛЬНЫЕ УСЛОВИЯ · НЕ АКТИВНЫ',{exact:true}).waitFor();
   const previewHero=invitePanel.locator('.stage-referral-hero[data-preview=true]');
   await previewHero.waitFor();assert.equal(await previewHero.locator('.stage-referral-hero-number strong').textContent(),'365');
   assert.equal(await invitePanel.locator('.stage-referral-benefit-grid>div>strong').allTextContents().then(x=>x.join(',')),'+7,+7');
   assert.equal(await invitePanel.locator('.stage-referral-visual-steps li').count(),3);
   assert.deepEqual(await invitePanel.locator('.stage-referral-rate-grid strong').allTextContents(),['25%','30%']);
   assert.equal(await invitePanel.getByRole('progressbar').count(),0);
   assert.equal(await invitePanel.getByRole('button',{name:'Подать заявку'}).count(),0);
   assert.ok(await invitePanel.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'disabled referral horizontal overflow');
   await previewHero.scrollIntoViewIfNeeded();await shot('invite-preview-hero');
   await invitePanel.getByRole('region',{name:'Условия подтверждения'}).scrollIntoViewIfNeeded();await shot('invite-preview-qualification');
   await invitePanel.getByRole('region',{name:'Амбассадорская программа'}).scrollIntoViewIfNeeded();await shot('invite-preview-ambassador');

   assert.equal(await invitePanel.getByText('Всего начислено Premium',{exact:true}).count(),0);
   assert.equal(await invitePanel.getByRole('button',{name:'Получить код приглашения'}).count(),0);assert.equal(referralWrites,0);
   await shot('invite-disabled');
   referralMode='enabled';await invitePanel.getByRole('button',{name:'Проверить доступность'}).tap();
   await invitePanel.locator('.stage-referral-hero[data-preview=false]').waitFor();
   await invitePanel.getByRole('button',{name:'Получить код приглашения'}).tap();
   assert.equal(await invitePanel.getByLabel('Ваш код').inputValue(),'SB78R-0123456789ABCDEFABCD');assert.equal(referralWrites,1);
   assert.equal(await invitePanel.getByLabel('Ссылка приглашения').inputValue(),origin+'/invite?ref='+referralCode);
   assert.equal(await invitePanel.getByRole('button',{name:'Поделиться приглашением'}).isVisible(),true);
   assert.equal(await invitePanel.getByText(/На тестовом стенде/).count(),0);
   await invitePanel.getByRole('button',{name:'Показать QR-код'}).tap();await invitePanel.getByRole('img',{name:'QR-код приглашения'}).waitFor();
   assert.ok(await invitePanel.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'invite panel horizontal overflow');
   await shot('invite-public-qr');
   await invitePanel.getByText('В сроке подтверждения',{exact:true}).waitFor();
   await invitePanel.getByText('Срок истёк',{exact:true}).waitFor();
   assert.equal(await invitePanel.getByRole('button',{name:'Подать заявку'}).isEnabled(),false);
   referralQualified=true;await invitePanel.getByRole('button',{name:'Обновить прогресс'}).tap();
   await invitePanel.getByText(/Разовое пополнение получено: 337 дней/).waitFor();
   await invitePanel.getByRole('button',{name:'Подать заявку'}).tap();
   await invitePanel.getByText('Заявка на рассмотрении.').waitFor();
   referralApplication='prechecked';await invitePanel.getByRole('button',{name:'Обновить прогресс'}).tap();
   await invitePanel.getByText(/Предварительная проверка пройдена/).waitFor();
   referralApplication='declined';await invitePanel.getByRole('button',{name:'Обновить прогресс'}).tap();
   await invitePanel.getByText(/Заявка не прошла предварительную проверку/).waitFor();
   await invitePanel.getByText(/Денежные начисления и выплаты пока недоступны/).waitFor();
   await shot('invite-ambassador-status');
   assert.deepEqual(errors,[]);assert.deepEqual([...new Set(unknown)],[]);assert.deepEqual([...new Set(external)],[]);
   console.log(`PASS migrated-production ${city} ${width}px: recovery (${selected.length} cards), search deep link, places, leisure, rinks, event cover/title, trainers, Back/Escape/edge gesture, invite error/disabled/public code and QR; no external traffic`);
  }catch(e){failures++;console.error('FAIL public city',city,width,e.stack,'pageErrors',errors,'unknown',unknown,'external',external);await shot('failure').catch(()=>{});}
  finally{await context.close();}
 }
}finally{await browser.close();}
assert.equal(failures,0,'Migrated-production city browser check failed');
