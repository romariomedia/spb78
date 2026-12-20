import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {PRODUCTION_ORIGIN as host,PRODUCTION_WEBVIEW_ORIGIN as native} from '../server/russian-production-policy.js';
const {chromium}=await import(pathToFileURL(join(process.env.SB78_PLAYWRIGHT_DIR,'node_modules/playwright/index.mjs')).href);
const browser=await chromium.launch();
const root=resolve('dist-migrated-production');
try{
 for(const origin of [host,native]){
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:origin===host?1440:360,height:800}});
  const failures=[];
  page.setDefaultTimeout(10000);
  page.on('pageerror',err=>failures.push(err.message));
  // Intercept every request. Neither credentials nor requests leave the runner.
  await page.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.origin===host&&url.pathname.startsWith('/api/')){
    const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'x-sb78-ui,content-type','Access-Control-Allow-Methods':'POST,GET'};
    if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(url.pathname==='/api/auth/recover')return route.fulfill({status:202,headers,json:{accepted:true}});
    if(url.pathname==='/api/auth/reset'&&request.postDataJSON().otp==='123456')return route.fulfill({status:200,headers,json:{changed:true}});
    return route.fulfill({status:401,headers,json:{error:'INVALID_CREDENTIALS'}});
   }
   if(url.origin!==origin||request.method()!=='GET'||url.pathname.startsWith('/stage-api')){
    failures.push(url.pathname);return route.abort();
   }
   const name=['/','/invite'].includes(url.pathname)?'index.html':url.pathname.slice(1);
   const path=resolve(root,name);
   if(!path.startsWith(root+'/'))return route.abort();
   await route.fulfill({path}).catch(()=>{failures.push(name);return route.abort();});
  });
  await page.goto(origin+(origin===host?'/invite?ref=SB78R-0123456789ABCDEFABCD':'/'));
  if(origin===host){
   assert.equal(await page.getByLabel('Код приглашения (необязательно)').inputValue(),'SB78R-0123456789ABCDEFABCD');
   await page.getByRole('button',{name:'Войти',exact:true}).click();
  }
  await page.locator('input[type=email]').fill('fixture@example.test');
  await page.getByRole('button',{name:/Забыли пароль/}).click();
  await page.getByRole('button',{name:'Получить код'}).click();
  const otp=page.getByLabel('Код восстановления');
  await otp.fill('999999');
  await page.getByLabel('Новый пароль',{exact:true}).fill('Fixture123456');
  assert.ok(await page.getByRole('button',{name:/Повторная отправка/}).isDisabled());
  await page.getByRole('button',{name:'Сменить пароль'}).click();
  await page.getByRole('alert').waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await otp.fill('123456');
  await page.getByRole('button',{name:'Сменить пароль'}).click();
  await page.getByText('Пароль изменён. Войди с новым паролем.').waitFor();
  assert.equal(await page.locator('input[type=password]').inputValue(),'');
  console.log('PASS recovery, rejected OTP and return to login',origin);
  await page.locator('input[type=password]').fill('Fixture123456');
  const sent=page.waitForRequest(r=>r.method()==='POST'&&r.url()===host+'/api/auth/login');
  await page.getByRole('button',{name:'Войти по e-mail',exact:true}).click();
  const request=await sent;
  assert.equal(request.headers()['x-sb78-ui'],'1');
  assert.equal(request.postDataJSON().referralCode,undefined);
  assert.deepEqual(failures,[]);
  await page.close();
  console.log('PASS isolated public login dispatch',origin);
 }
}finally{await browser.close();}
