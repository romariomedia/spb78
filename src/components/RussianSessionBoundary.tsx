import {useMemo,useSyncExternalStore,type ReactNode} from 'react';
import {RussianAuthScreen} from './RussianAuthScreen';
import type {RussianAuthController,RussianAccount} from '../services/russianAuth';
import {createRussianModules,type RussianModules} from '../services/russianModules';
import type {RussianTransport} from '../services/russianSessionTransport';
/** Private integration entry. Do not mount the legacy App inside it:
 * legacy components still contain Firebase effects and local mirrors. */
export function RussianSessionBoundary({auth,request,children,showSessionHeader=true}:{auth:RussianAuthController;request:RussianTransport;showSessionHeader?:boolean;children:(account:RussianAccount,modules:RussianModules)=>ReactNode}){
 const account=useSyncExternalStore(auth.subscribe,auth.getAccount,auth.getAccount);
 const uid=account?.uid,sessionId=account?.sessionId;
 const modules=useMemo(()=>uid&&sessionId?createRussianModules({auth,account:{uid,sessionId},request}):null,[auth,uid,sessionId,request]);
 if(!account||!modules)return <RussianAuthScreen auth={auth}/>;
 return <section key={modules.scopeKey}>{showSessionHeader&&<div className="flex justify-between items-center"><span>{account.name} · {account.city}</span><button className="sb-profile-outline" onClick={()=>{auth.logout();}}>Выйти</button></div>}{children(account,modules)}</section>;
}
