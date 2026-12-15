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
const request:RussianTransport=(path,init)=>{
 if(!/^\/[a-zA-Z0-9/_:-]+$/.test(path)||path.includes('//'))return Promise.reject(Error('Некорректный маршрут.'));
 const headers=new Headers(init.headers);headers.set('X-SB78-UI','1');
 return fetch('/stage-api'+path,{...init,headers,credentials:'omit',cache:'no-store',redirect:'error'});
};
const auth=createRussianAuthController({request});
const nativeLifecycle=createRussianNativeLifecycle({auth,bridge:nativeRunGps,available:androidRunGpsAvailable()});
createRoot(document.getElementById('root')!).render(<StrictMode><main className="sb-elite-shell stage-app"><RussianSessionBoundary auth={auth} request={request} showSessionHeader={false}>{(account,modules)=><StageWorkspace account={account} modules={modules} nativeLifecycle={nativeLifecycle} onLogout={()=>auth.logout()} onProfileSaved={()=>{void auth.revalidate().catch(()=>{});}}/>}</RussianSessionBoundary></main></StrictMode>);
