import {StagePresentation} from './StagePresentation';
import {App as CapacitorApp} from '@capacitor/app';
import {Capacitor,registerPlugin} from '@capacitor/core';
import {createReferralInbox,bindReferralNativeLinks,PUBLIC_REFERRAL_ORIGIN} from '../../shared/referral-links.js';
import {limitDeviceTransport} from './deviceTransport';
import {deviceApiUrl} from '../../shared/russian-device-test.js';
import {androidPushAvailable,createRussianNativePush} from '../services/russianNativePush';
import {androidRunGpsAvailable,nativeRunGps} from '../services/nativeRunGps';
import {createRussianNativeLifecycle} from '../services/russianNativeLifecycle';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {createRussianAuthController,type SessionVault} from '../services/russianAuth';
import type {RussianTransport} from '../services/russianSessionTransport';
import {RussianSessionBoundary} from '../components/RussianSessionBoundary';
import {StageWorkspace} from './StageWorkspace';
import '../index.css';
import './stageThemes.css';
import './stage.css';
const androidTest=import.meta.env.MODE==='migration-android-test';
const connectedAndroidTest=androidTest&&import.meta.env.VITE_SB78_MIGRATION_NETWORK==='vpn';
const offlineAndroidTest=androidTest&&!connectedAndroidTest;
const rawRequest:RussianTransport=(path,init)=>{
 if(offlineAndroidTest)return Promise.reject(Error('В этой тестовой сборке подключение к API отключено.'));
 if(!/^\/[a-zA-Z0-9/_:-]+$/.test(path)||path.includes('//'))return Promise.reject(Error('Некорректный маршрут.'));
 const headers=new Headers(init.headers);headers.set('X-SB78-UI','1');
 return fetch(deviceApiUrl(path,connectedAndroidTest),{...init,headers,credentials:'omit',cache:'no-store',redirect:'error'}).catch(error=>{if(connectedAndroidTest&&error instanceof TypeError&&!init.signal?.aborted)throw Error('Не удалось связаться с сервером. Проверьте VPN и обновите раздел.');throw error;});
};
const request=connectedAndroidTest?limitDeviceTransport(rawRequest):rawRequest;
const nativeAndroid=Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android';
const production=import.meta.env.MODE==='migrated-production';
const vault=production&&nativeAndroid?registerPlugin<SessionVault>('SB78SessionVault'):undefined;
const auth=createRussianAuthController({request,vault,revoke:production});
const referralInbox=createReferralInbox({isSignedIn:()=>!!auth.getAccount()});
auth.subscribe(()=>{if(auth.getAccount())referralInbox.onSignedIn();});
if(nativeAndroid){void bindReferralNativeLinks({bridge:CapacitorApp,inbox:referralInbox,scope:androidTest?'private-native':'public'});}
else if(referralInbox.offer(window.location.href,{scope:window.location.origin===PUBLIC_REFERRAL_ORIGIN?'public':'private-web',legacyRoot:true})){// Do not retain the code in history or reuse it after logout.
 try{window.history.replaceState(null,'','/');}catch{/* in-memory inbox remains authoritative */}
}
const root=createRoot(document.getElementById('root')!);
function mount(){
const push=createRussianNativePush({auth,available:!androidTest&&androidPushAvailable()});
const nativeLifecycle=createRussianNativeLifecycle({auth,bridge:nativeRunGps,available:!offlineAndroidTest&&androidRunGpsAvailable()});
root.render(<StrictMode><main className="sb-elite-shell stage-app">{androidTest&&<p role="status" className="stage-build-notice">{connectedAndroidTest?'Закрытый тест · требуется VPN · только тестовый аккаунт':'Внутренняя тестовая сборка · сеть отключена · не вводите реальные данные'} <code>SB78 {import.meta.env.VITE_SB78_BUILD_REVISION}</code></p>}<RussianSessionBoundary auth={auth} request={request} showSessionHeader={false} referralInbox={referralInbox}>{(account,modules)=> <StagePresentation request={request}><StageWorkspace account={account} modules={modules} nativeLifecycle={nativeLifecycle} nativePush={push} onLogout={()=>{auth.prepareLogout();void push.logout(modules,()=>{void auth.logout().catch(storageFailure);});}} onProfileSaved={()=>{void auth.revalidate().catch(()=>{});}}/></StagePresentation>}</RussianSessionBoundary></main></StrictMode>);

}
function status(text:string,retry?:()=>void,forget?:()=>void){
 root.render(<main className="sb-elite-shell stage-app"><section className="sb-session-check" role="status">
  <strong>SPORTBUDDY<span>78</span></strong>
  <p>{text}</p>
  {retry&&<button type="button" onClick={retry}>Повторить</button>}
  {forget&&<button type="button" onClick={forget}>Войти в другой аккаунт</button>}
 </section></main>);
}
function storageFailure(){
 status('Не удалось удалить сохранённый вход. Повторите попытку.',()=>{void auth.logout().then(()=>window.location.reload(),storageFailure);});
}
async function resume(){
 status('Проверяем вход…');
 try{await auth.restore();}
 catch{
  status('Не удалось проверить сохранённый вход. Проверьте подключение к интернету.',()=>void resume(),()=>{
   status('Завершаем сеанс…');
   void auth.logout().then(mount,()=>status('Не удалось удалить сохранённый вход.',()=>void resume()));
  });return;
 }
 mount();
}
if(vault)void resume();else mount();
