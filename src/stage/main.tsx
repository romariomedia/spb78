import {App as CapacitorApp} from '@capacitor/app';
import {Capacitor} from '@capacitor/core';
import {createReferralInbox,bindReferralNativeLinks,PUBLIC_REFERRAL_ORIGIN} from '../../shared/referral-links.js';
import {limitDeviceTransport} from './deviceTransport';
import {deviceApiUrl} from '../../shared/russian-device-test.js';
import {androidPushAvailable,createRussianNativePush} from '../services/russianNativePush';
import {androidRunGpsAvailable,nativeRunGps} from '../services/nativeRunGps';
import {createRussianNativeLifecycle} from '../services/russianNativeLifecycle';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {createRussianAuthController} from '../services/russianAuth';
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
const auth=createRussianAuthController({request});
const nativeAndroid=Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android';
const referralInbox=createReferralInbox({isSignedIn:()=>!!auth.getAccount()});
auth.subscribe(()=>{if(auth.getAccount())referralInbox.onSignedIn();});
if(nativeAndroid){void bindReferralNativeLinks({bridge:CapacitorApp,inbox:referralInbox,scope:androidTest?'private-native':'public'});}
else if(referralInbox.offer(window.location.href,{scope:window.location.origin===PUBLIC_REFERRAL_ORIGIN?'public':'private-web',legacyRoot:true})){// Do not retain the code in history or reuse it after logout.
 try{window.history.replaceState(null,'','/');}catch{/* in-memory inbox remains authoritative */}
}
const push=createRussianNativePush({auth,available:!androidTest&&androidPushAvailable()});
const nativeLifecycle=createRussianNativeLifecycle({auth,bridge:nativeRunGps,available:!offlineAndroidTest&&androidRunGpsAvailable()});
createRoot(document.getElementById('root')!).render(<StrictMode><main className="sb-elite-shell stage-app">{androidTest&&<p role="status" className="stage-build-notice">{connectedAndroidTest?'Закрытый тест · требуется VPN · только тестовый аккаунт':'Внутренняя тестовая сборка · сеть отключена · не вводите реальные данные'} <code>SB78 {import.meta.env.VITE_SB78_BUILD_REVISION}</code></p>}<RussianSessionBoundary auth={auth} request={request} showSessionHeader={false} referralInbox={referralInbox}>{(account,modules)=><StageWorkspace account={account} modules={modules} nativeLifecycle={nativeLifecycle} nativePush={push} onLogout={()=>{void push.logout(modules,()=>auth.logout());}} onProfileSaved={()=>{void auth.revalidate().catch(()=>{});}}/>}</RussianSessionBoundary></main></StrictMode>);
