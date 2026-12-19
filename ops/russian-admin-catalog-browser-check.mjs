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
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:900,height:850}});page.setDefaultTimeout(12000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 let record=null,mutations=0,uploaded=0;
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
   else if(endpoint==='/places/list'){
    const b=req.postDataJSON();
    data={items:record&&record.subject_type===b.subjectType&&record.city===b.city?[record]:[],nextCursor:null};
   }else if(endpoint==='/places/mutate'){
    const b=req.postDataJSON();assert.equal(b.city,'khb');assert.equal(b.subjectType,'rink');assert.equal(b.revision,record?.revision??0);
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
    mutations++;data=record;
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
 await page.getByLabel('E-mail',{exact:true}).fill(email);
 await page.getByLabel('Пароль',{exact:true}).fill('fixture-password-not-real');
 await page.getByRole('button',{name:'Получить код',exact:true}).click();
 await page.getByLabel('Код из письма',{exact:true}).fill('1234');
 await page.getByRole('button',{name:'Подтвердить код',exact:true}).click();
 await page.getByRole('button',{name:'Каталоги',exact:true}).click();
 await page.getByLabel('Тип каталога',{exact:true}).selectOption('rink');
 await page.getByLabel('Город каталога',{exact:true}).selectOption('khb');
 const button=name=>page.getByRole('button',{name,exact:true});
 const fill=(label,value)=>page.getByLabel(label,{exact:true}).fill(value);
 await button('Добавить карточку').click();
 await fill('Название','Контрольный каток');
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
 assert.deepEqual(errors,[]);
 console.log('PASS admin catalogue draft, required publication fields, gallery upload and preview, published price/rating, archive, restore');
}catch(e){console.error('Admin catalogue browser check failed:',e);throw e;}finally{await browser.close();}
