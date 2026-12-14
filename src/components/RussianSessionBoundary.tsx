import {useMemo,useSyncExternalStore,type ReactNode} from 'react';
import {RussianAuthScreen} from './RussianAuthScreen';
import type {RussianAuthController,RussianAccount} from '../services/russianAuth';
import {createRussianModules,type RussianModules} from '../services/russianModules';
import type {RussianTransport} from '../services/russianSessionTransport';
/** Private integration entry. Do not mount the legacy App inside it:
 * legacy components still contain Firebase effects and local mirrors. */
export function RussianSessionBoundary({auth,request,children}:{auth:RussianAuthController;request:RussianTransport;children:(account:RussianAccount,modules:RussianModules)=>ReactNode}){
 const account=useSyncExternalStore(auth.subscribe,auth.getAccount,auth.getAccount);
 const modules=useMemo(()=>account?createRussianModules({auth,account,request}):null,[auth,account,request]);
 if(!account||!modules)return <RussianAuthScreen auth={auth}/>;
 return <section key={modules.scopeKey}><div className="flex justify-between items-center"><span>{account.name} · {account.city}</span><button className="sb-profile-outline" onClick={()=>{auth.logout();}}>Выйти</button></div>{children(account,modules)}</section>;
}
