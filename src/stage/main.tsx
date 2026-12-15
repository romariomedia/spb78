import {androidRunGpsAvailable,nativeRunGps} from '../services/nativeRunGps';
import {createRussianNativeLifecycle} from '../services/russianNativeLifecycle';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {createRussianAuthController} from '../services/russianAuth';
import type {RussianTransport} from '../services/russianSessionTransport';
import {RussianSessionBoundary} from '../components/RussianSessionBoundary';
import {StageWorkspace} from './StageWorkspace';
import './stage.css';
const request:RussianTransport=(path,init)=>{
 if(!/^\/[a-zA-Z0-9/_-]+$/.test(path))return Promise.reject(Error('Некорректный маршрут.'));
 const headers=new Headers(init.headers);headers.set('X-SB78-UI','1');
 return fetch('/stage-api'+path,{...init,headers,credentials:'omit',cache:'no-store',redirect:'error'});
};
const auth=createRussianAuthController({request});
const nativeLifecycle=createRussianNativeLifecycle({auth,bridge:nativeRunGps,available:androidRunGpsAvailable()});
createRoot(document.getElementById('root')!).render(<StrictMode><main className="shell"><header className="mast"><div className="mark">SB<span>78</span></div><div><h1>SportBuddy78</h1><p>Культ спорта и здоровых отношений</p></div><span className="stage-tag">STAGE</span></header><aside className="notice">Закрытый тест новой инфраструктуры. Только тестовые данные. Не действующее приложение.</aside><RussianSessionBoundary auth={auth} request={request}>{(account,modules)=><StageWorkspace account={account} modules={modules} nativeLifecycle={nativeLifecycle}/>}</RussianSessionBoundary></main></StrictMode>);
