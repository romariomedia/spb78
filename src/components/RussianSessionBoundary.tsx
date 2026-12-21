import {RussianUsage} from './RussianUsage';
import {useMemo,useSyncExternalStore,type ReactNode} from 'react';
import type {createReferralInbox} from '../../shared/referral-links.js';
import {RussianAuthScreen} from './RussianAuthScreen';
import type {RussianAuthController,RussianAccount} from '../services/russianAuth';
import {createRussianModules,type RussianModules} from '../services/russianModules';
import type {RussianTransport} from '../services/russianSessionTransport';
const subscribeEmpty=()=>()=>{};
const emptyInvite=()=>null;
/** Private integration entry. Do not mount the legacy App inside it:
 * legacy components still contain Firebase effects and local mirrors. */
export function RussianSessionBoundary({auth,request,children,showSessionHeader=true,referralInbox}:{auth:RussianAuthController;request:RussianTransport;showSessionHeader?:boolean;referralInbox?:ReturnType<typeof createReferralInbox>;children:(account:RussianAccount,modules:RussianModules)=>ReactNode}){
 const account=useSyncExternalStore(auth.subscribe,auth.getAccount,auth.getAccount);
 const incomingReferral=useSyncExternalStore(referralInbox?.subscribe??subscribeEmpty,referralInbox?.getSnapshot??emptyInvite,emptyInvite);
 const uid=account?.uid,sessionId=account?.sessionId;
 const permission=useMemo(()=>({enabled:false}),[uid,sessionId]);
 const modules=useMemo(()=>uid&&sessionId?createRussianModules({auth,account:{uid,sessionId},request,analyticsAllowed:()=>permission.enabled}):null,[auth,uid,sessionId,request,permission]);
 if(!account||!modules)return <RussianAuthScreen auth={auth} incomingReferral={incomingReferral}/>;
 return <section key={modules.scopeKey}>{showSessionHeader&&<div className="flex justify-between items-center"><span>{account.name} · {account.city}</span><button className="sb-profile-outline" onClick={()=>{auth.logout();}}>Выйти</button></div>}<RussianUsage modules={modules} permission={permission}>{children(account,modules)}</RussianUsage></section>;
}
