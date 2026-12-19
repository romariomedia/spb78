import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {normalizeCityDirectoryCard} from '../shared/city-directory-policy.js';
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
const browser=await chromium.launch({headless:true});
let failures=0;
try{
 for(const width of [320,360,412]){
  const context=await browser.newContext({viewport:{width,height:800},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:width===412?'reduce':'no-preference'});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  await page.addInitScript(()=>{const Native=window.AudioContext;window.__sb78AudioContexts=[];
   if(Native)window.AudioContext=class extends Native{constructor(...args){super(...args);window.__sb78AudioContexts.push(this);}};
  });
  const sportState=structuredClone(sport);let medalRequests=0;
  const errors=[],unknown=[];let grants=0,uploads=0,portfolioUploads=0,photoWrites=0,feedUploads=0,feedReads=0;
  const feedAsset='12345678-1234-1234-1234-123456789015';
  let curatedEnabled=false;
  let posts=[],comments=[],created=0,boxReady=false,boxClaimed=false,boxRequests=0;
  const oldGift={usage:{confirmed:false,revision:0,updatedAt:null},benefit:{summary:'Билет на согласованное спортивное событие',discountKind:null,discountValue:null},id:'12345678-1234-1234-1234-123456789071',fulfillment:{status:'awaiting',revision:0,actor:null,reason:null,message:null,updatedAt:launch},category:'ticket',title:'Контрольный подарок',description:'Условия синтетического теста',location:'Тестовая площадка',provider:'Тестовый организатор',redemptionInstructions:'Получите у тестового организатора',validUntil:until,code:'CLAIM-FIXTURE',dateEarned:launch};
  const newGift={...oldGift,category:'coupon',benefit:{summary:'Скидка на согласованное занятие для действующих клиентов',discountKind:'percent',discountValue:50},id:'12345678-1234-1234-1234-123456789072',title:'Тестовая награда за 7 тренировок',code:'CLAIM-TEST-7'};
  const otherId='12345678-1234-1234-1234-123456789021',otherPhoto='12345678-1234-1234-1234-123456789022';
  let otherProfiles=[],otherReads=0,likedIds=[],matchIds=[],matchAttempts=0,limitMatch=true,invite=null,matchCatalogLoads=[];
  let meetingPolicy={count:1,blockedUntil:null};
  const inviteVersion='12345678-1234-1234-1234-123456789025';
  let graph={friendIds:[],friendRequestsSent:[],friendRequestsReceived:[]};
  const directId='direct_'+'a'.repeat(64);let directMessages=[],sendRequests=new Set(),sendAttempts=[],loseSendResponse=true;
  let profile={id:uid,name:'Тестовый Атлет',cityId:'khb',bio:'',sports:[],isVerified:false,rating:0,gender:'male'};
  let photos={avatarAssetId:null,portfolioAssetIds:[],revision:0};let savedTraining=null;
  let consent={active:false,version,groups:[],grantedAt:'',revokedAt:''};
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin!==origin){await route.abort();return;}
   if(!u.pathname.startsWith('/stage-api/')){await route.continue();return;}
   const path=u.pathname.slice('/stage-api'.length);
   const body=()=>req.postDataJSON();
   let data;
   switch(path){
    case '/auth/login':data={uid,accessToken:'fixture-access',refreshToken:'fixture-refresh',expiresIn:3600};break;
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
    case '/sport-id/state':data=sportState;break;
    case '/sport-id/claim':{
     assert.equal(req.method(),'POST');assert.deepEqual(body(),{});medalRequests++;
     const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
     const rewardGiven=sportState.progress.lastClaimDayKey!==day;
     if(rewardGiven){sportState.progress.lastClaimDayKey=day;sportState.progress.cycleDays++;sportState.progress.totals.gold++;sportState.medals++;}
     data={progress:sportState.progress,medals:sportState.medals,streak:sportState.progress.cycleDays,rewardGiven,promoted:false,newTier:'gold',promo:null};break;
    }
    case '/premium/state':data=premium;break;
    case '/rewards/state':data={claimedBoxTiers:boxClaimed?[7,14]:[14],rewardItems:boxClaimed?[newGift,oldGift]:[oldGift],totalWorkouts:14,boxEnabled:true,premium:true,launchAt:launch,availableBoxTiers:boxReady&&!boxClaimed?[7]:[]};break;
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
     const input=body();assert.equal(profile.isVerified,true);assert.equal(input.publicConsentConfirmed,true);assert.equal(input.publicConsentVersion,feedVersion);assert.equal(input.summary,true);
     const post={id:'post_12345678-1234-1234-1234-'+String(++created).padStart(12,'0'),authorId:uid,authorName:profile.name,authorAvatar:'',authorPlan:'premium',sportTag:input.sportTag,content:input.content,createdAt:new Date().toISOString(),format:'summary',commentsCount:0,likesCount:0,likedByViewer:false,...(input.mediaAssetId?{mediaAssetId:input.mediaAssetId,mediaType:'image'}:{})};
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
    case '/friends/mutate':{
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
    case '/chats/direct/send':{
     const input=body();assert.equal(input.targetUserId,otherId);assert.ok(matchIds.includes(otherId));assert.ok(input.requestId);assert.equal(input.text,'Контрольное личное сообщение');
     sendAttempts.push(input.requestId);
     if(!sendRequests.has(input.requestId)){sendRequests.add(input.requestId);directMessages.unshift({id:'dm_'+'b'.repeat(64),senderId:uid,text:input.text,createdAt:new Date().toISOString(),deletedAt:null,readAt:null,replyToId:null});}
     if(loseSendResponse){loseSendResponse=false;await route.abort('failed');return;}
     data={chatId:directId,message:directMessages[0]};break;
    }
    case '/notifications/list':data={notifications:[]};break;
    case '/trainings/home':case '/trainings/list':data={trainings:[]};break;
    case '/trainings/create':{const t=body().training;if(curatedEnabled){const venue=curated.venues.find(x=>x.id==='sb78-khb-iskra');assert.equal(t.venueId,venue.id);assert.equal(t.venueName,venue.card.name);assert.equal(t.address,venue.card.address);assert.equal(t.sport,'Футбол');assert.equal(t.venueRentalConfirmed,true);assert.equal(t.lat,venue.card.coordinates.lat);assert.equal(t.lng,venue.card.coordinates.lng);savedTraining={...t,id:'training_fixture_2',createdBy:uid,cityId:'khb',status:'active',participantIds:[uid],isCompleted:false,isOfficial:false,locationName:'Хабаровск'};data={training:savedTraining};break;}assert.equal(t.venueId,'test_venue');assert.equal(t.venueName,'Тестовый стадион');assert.equal(t.address,'Тестовый адрес');assert.equal(t.sport,'Футбол');assert.equal(t.venueRentalConfirmed,true);assert.equal(t.lat,59.94);assert.equal(t.lng,30.31);assert.equal(t.title,'Контрольная тренировка');savedTraining={...t,id:'training_fixture_1',createdBy:uid,cityId:'spb',status:'active',participantIds:[uid],isCompleted:false,isOfficial:false,locationName:'Санкт-Петербург'};data={training:savedTraining};break;}
    case '/trainings/weekly-credits':data={complete:true,knownCompleted:0,completed:0,since:'2026-12-10T00:00:00Z',asOf:'2026-12-17T00:00:00Z'};break;
    case '/trainings/inbox':data={groups:[],hasMore:false};break;
    case '/city/meetings/inbox':case '/city/meetings/archive':data={meetings:[],hasMore:false};break;
    case '/city/meetings/list':data={meetings:[],canAttend:false};break;
    case '/business/event':data={ok:true};break;
    case '/places/list':data={authoritative:true,items:curatedEnabled&&body().subjectType==='venue'?curated.venues.filter(x=>x.city===body().city).map(x=>({...x.card,id:x.id,isPromoted:false})):body().city==='spb'&&body().subjectType==='venue'?[{id:'test_venue',name:'Тестовый стадион',address:'Тестовый адрес',sports:['Футбол'],isPublished:true,isPromoted:false,status:'curated',coordinates:{lat:59.94,lng:30.31}}]:[],nextCursor:null};break;
    case '/city/catalog':{const input=body();matchCatalogLoads.push(input.kind);data={authoritative:true,kind:input.kind,city:input.city,items:curatedEnabled?curated.directory.filter(x=>x.city===input.city&&x.kind===input.kind).map(x=>normalizeCityDirectoryCard(x.kind,x.card)):[],nextCursor:null};break;}
    case '/partners/feed':data={visible:false,partners:[]};break;
    case '/stories/list':await route.fulfill({status:404,json:{error:'NOT_FOUND'}});return;
    default:unknown.push(path);await route.fulfill({status:404,json:{error:'NOT_FOUND'}});return;
   }
   await route.fulfill({status:path.startsWith('/images/upload/')?201:200,json:data});
  });
  const nav=page.getByRole('navigation',{name:'Основная навигация'});
  const check=async label=>{
   await page.evaluate(async()=>{await document.fonts.ready;});
   const geometry=await page.evaluate(()=>{
    const vw=document.documentElement.clientWidth;
    const selectors='.stage-content,.stage-profile-editor,.stage-profile-photos,.stage-portfolio,.stage-consent,.stage-consent-option,.sb-chat-search,.sb-chat-empty,.stage-profile .sb-profile-nav,.stage-guide,.stage-guide-copy,.sb-box-tiers,.sb-box-examples,.sb-box-victory,.sb-victory-result,.sb-venue-detail,.sb-venue-detail-stack,.sb-catalog-identity,.sb-catalog-contact-grid,.sb-directory-detail,.sb-directory-grid,.stage-activity-actions';
    const overflow=[...document.querySelectorAll(selectors)].filter(el=>el.getBoundingClientRect().right>vw+2||el.getBoundingClientRect().left< -2||el.scrollWidth>el.clientWidth+3).map(el=>({
     cls:el.className,client:el.clientWidth,scroll:el.scrollWidth,
     children:[...el.querySelectorAll('*')].filter(n=>{
      const r=n.getBoundingClientRect(),p=el.getBoundingClientRect();
      if(!r.width||n.closest('.stage-portfolio-rail,.sb-chat-filters,.sb-people-filters,.sb-activity-chips,[hidden]'))return false;
      return r.right>p.right+2||r.left<p.left-2||n.scrollWidth>n.clientWidth+3&&n instanceof HTMLElement&&getComputedStyle(n).overflowX==='visible';
     }).slice(0,16).map(n=>({tag:n.tagName,cls:typeof n.className==='string'?n.className:'svg',text:n.textContent?.trim().slice(0,70),width:Math.round(n.getBoundingClientRect().width),client:n.clientWidth,scroll:n.scrollWidth,wrap:getComputedStyle(n).flexWrap,display:getComputedStyle(n).display}))
    }));
    return {viewport:vw,scroll:document.documentElement.scrollWidth,body:document.body.scrollWidth,overflow};
   });
   await page.screenshot({path:join(out,width+'-'+label+'.png'),fullPage:true});
   assert.ok(geometry.scroll<=geometry.viewport+2&&geometry.body<=geometry.viewport+2&&!geometry.overflow.length,label+' overflow: '+JSON.stringify(geometry));
  };
  try{
   await page.goto(origin);
   await page.locator('input[type=email]').fill('fixture@example.test');
   await page.locator('input[type=password]').fill('Fixture123456');
   await check('login');
   const automaticMedal=page.waitForResponse(r=>new URL(r.url()).pathname==='/stage-api/sport-id/claim'&&r.ok());
   await page.getByRole('button',{name:'Войти',exact:true}).click();
   await page.getByText('Твой момент — первый',{exact:true}).waitFor();
   await automaticMedal;assert.equal(medalRequests,1);
   await check('feed');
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
   const gold=page.getByRole('region',{name:'Золотой цикл'});
   await gold.getByText('Дни входа: 19 / 25',{exact:true}).waitFor();
   await gold.getByText('Подтверждённые тренировки: 10 / 14',{exact:true}).waitFor();
   await check('profile');
   await page.getByRole('navigation',{name:'Раздел Профиль'}).getByRole('button',{name:'Premium',exact:true}).click();
   await page.getByText('Эксклюзивно для Premium: BOX за подтверждённые тренировки.',{exact:true}).waitFor();
   const emptyBox=page.locator('.sb-box-tiers article').filter({hasText:'BOX 01'});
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
   await page.getByRole('button',{name:'Настройки',exact:true}).click();
   await page.getByText('Публичный профиль выключен',{exact:true}).waitFor();
   await check('profile-edit');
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
   // Simulate server-side verification, not an actual client-side permission change.
   profile={...profile,isVerified:true};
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
   await photoPost.waitFor();assert.equal(feedUploads,1);assert.equal(feedReads,0);
   await photoPost.getByRole('button',{name:'Показать фото',exact:true}).click();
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
   await page.getByRole('button',{name:'Назад к списку чатов'}).click();
   await page.locator('.sb-chat-search').waitFor();
   await nav.getByRole('button',{name:'Активность',exact:true}).click();
   await page.getByText('Нет тренировок',{exact:true}).waitFor();
   await check('activity');
   await page.getByRole('button',{name:'Создать тренировку',exact:true}).click();
   await page.getByLabel('Название',{exact:true}).waitFor();
   await page.locator('[data-guide="createTraining"].is-expanded').waitFor();
   await check('training-editor');
   await page.getByLabel('Название',{exact:true}).fill('Сохранить черновик');
   await page.getByRole('button',{name:/Выбрать площадку из каталога/}).click();
   await page.locator('.stage-places').getByText('В этом городе пока нет опубликованных площадок.').waitFor();
   await page.locator('.stage-places').getByRole('button',{name:'Закрыть площадки'}).click();
   assert.equal(await page.getByLabel('Название',{exact:true}).inputValue(),'Сохранить черновик');
   page.once('dialog',d=>void d.accept());
   await page.getByRole('button',{name:'Отмена',exact:true}).click();
   await page.getByRole('dialog',{name:'Создать тренировку'}).waitFor({state:'hidden'});
   await nav.getByRole('button',{name:'Город',exact:true}).click();
   await page.getByText('Хабаровск · новый город',{exact:true}).waitFor();
   await page.locator('[data-guide="city"].is-expanded').waitFor();
   await check('city');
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
   assert.ok(await activityCreate.isEnabled());
   assert.ok(await activityCreate.evaluate(el=>{const r=el.getBoundingClientRect(),style=getComputedStyle(el);return r.height>=48&&style.display==='flex'&&style.backgroundColor!=='rgba(0, 0, 0, 0)'&&style.backgroundColor!==getComputedStyle(el.parentElement.querySelector('.stage-activity-refresh')).backgroundColor;}));
   await check('activity-primary');
   await page.getByRole('button',{name:'Создать тренировку',exact:true}).click();
   await page.getByLabel('Название',{exact:true}).fill('Контрольная тренировка');
   await page.getByRole('button',{name:/Выбрать площадку из каталога/}).click();
   await places.getByText('Тестовый стадион',{exact:true}).first().click();
   await places.getByRole('button',{name:'Выбрать эту площадку'}).click();
   assert.equal(await page.getByLabel('Название',{exact:true}).inputValue(),'Контрольная тренировка');
   assert.equal(await page.getByLabel('Адрес',{exact:true}).inputValue(),'Тестовый адрес');
   assert.equal(await page.getByLabel('Вид спорта',{exact:true}).inputValue(),'Футбол');
   await page.getByLabel('Описание',{exact:true}).fill('Контрольный сценарий');
   await page.getByLabel('Дата',{exact:true}).fill(new Date(Date.now()+86400000).toISOString().slice(0,10));
   await page.getByLabel('Время по городу тренировки',{exact:true}).fill('15:00');
   const rental=page.getByLabel(/Условия аренды или посещения/);
   await rental.check();
   await page.getByLabel('Время по городу тренировки',{exact:true}).fill('15:30');
   assert.equal(await rental.isChecked(),false);
   await page.getByLabel('Время по городу тренировки',{exact:true}).fill('15:00');
   await rental.check();
   await check('training-selected-venue');
   await page.getByRole('button',{name:'Сохранить',exact:true}).click();
   await page.getByText('Тренировка сохранена сервером.',{exact:true}).waitFor();
   assert.ok(savedTraining);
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
   const form=page;
   await form.getByLabel('Название',{exact:true}).waitFor();
   assert.equal(await form.getByLabel('Адрес',{exact:true}).inputValue(),curated.venues.find(x=>x.id==='sb78-khb-iskra').card.address);
   assert.equal(await form.getByLabel('Вид спорта',{exact:true}).inputValue(),'Футбол');
   await form.getByLabel('Название',{exact:true}).fill('Тренировка в Искре');
   await form.getByLabel('Описание',{exact:true}).fill('Контрольный сценарий каталога');
   await form.getByLabel('Дата',{exact:true}).fill(new Date(Date.now()+86400000).toISOString().slice(0,10));
   await form.getByLabel('Время по городу тренировки',{exact:true}).fill('15:00');
   const confirmation=form.getByLabel(/Условия аренды или посещения/);
   assert.equal(await confirmation.isChecked(),false);
   await confirmation.check();
   await check('curated-khb-create-training');
   await form.getByRole('button',{name:'Сохранить',exact:true}).click();
   await page.getByText('Тренировка сохранена сервером.',{exact:true}).waitFor();
   assert.equal(savedTraining.venueId,'sb78-khb-iskra');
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
    await page.getByRole('button',{name:'К каталогу'}).click();
    await page.getByRole('button',{name:'Назад в город'}).click();
   }

   assert.deepEqual(errors,[]);assert.deepEqual([...new Set(unknown)],[]);assert.equal(medalRequests,1);
   console.log('PASS viewport '+width+' — login, contextual guide dismiss/reopen/persistence, BOX availability and redemption terms, feed, profile, consent grant/revoke, mock avatar upload/read, portfolio validation/upload/read/remove, profile save, feed gate/text/likes/comments/photo/remove, public consent-scoped portfolio, quota rejection, mutual match, friend request/cancel, direct chat response loss/idempotent retry, activity, city, notifications');
  }catch(e){failures++;console.error('FAIL viewport '+width,e.message,'pageErrors',errors,'unknownRoutes',unknown);await page.screenshot({path:join(out,width+'-failure.png'),fullPage:true}).catch(()=>{});}
  finally{await context.close();}
 }
}finally{await browser.close();}
assert.equal(failures,0,'Mobile browser acceptance failed');
