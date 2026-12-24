import {useBackLayer} from '../hooks/useMobileNavigation';
import {StageGuide} from './StageGuide';
import {MeetingSafetyNotice} from '../components/MeetingSafetyNotice';
import {checkMessageForUnsafeSuggestion,getUnsafeWarningText} from '../services/safety';
import type {RussianNativePush} from '../services/russianNativePush';
import type {PushDestination} from '../services/russianPushDestination';
import {districtLabel} from '../../shared/districts.js';
import {deniedChat,rejectedSend} from './stageSendFailure';
import {useStageVisibleRefresh} from './useStageVisibleRefresh';
import {EliteChatList,EliteChatConversation} from '../components/EliteChatViews';
import {chatThreadInFilter,type ChatListFilter} from '../lib/eliteMessaging';
import {directThread,conversationThread} from './stageChatPresentation';
import type {ChatMessage} from '../lib/types';
import {Modal} from '../components/Modal';
import {StagePortfolio} from './StagePortfolio';
import {MessageCircle} from 'lucide-react';
import {RussianClientError} from '../services/russianSessionTransport';
import {StageMatchInvitation} from './StageMatchInvitation';
import {StageMeetings} from './StageMeetings';
import type {MatchInvitation,MatchInvitationAction} from '../services/russianSocial';
import {FriendsSectionView} from '../components/FriendsSectionView';
import {useSportsCatalog} from './StagePresentation';
import {StageDirectNotifications} from './StageDirectNotifications';
import {StageDirectReport} from './StageDirectReport';
import {useStageDirectTyping} from './useStageDirectTyping';
import {useEffect,useRef,useState} from 'react';
import {StageGroupConversation} from './StageGroupConversation';
import {trainingEntry,cityEntry,type GroupEntry} from './stageGroupPresentation';
import {ElitePeopleNav,ElitePeopleControls,EliteCandidateCard,ElitePeopleEmpty,EliteMatchesView,EliteMatchView,type CandidateCardProfile,type PeopleSection,type PeoplePreview,type PeopleMode} from '../components/ElitePeople';
import type {RussianAccount} from '../services/russianAuth';
import type {RussianModules} from '../services/russianModules';
import '../index.css';
type Person=Awaited<ReturnType<RussianModules['social']['discover']>>[number];
type Friends=Awaited<ReturnType<RussianModules['social']['friends']>>;
type Chat=Awaited<ReturnType<RussianModules['messaging']['list']>>[number];
type Message=Awaited<ReturnType<RussianModules['messaging']['history']>>['messages'][number];
const message=(e:unknown)=>e instanceof Error?e.message:'Не удалось выполнить запрос.';
const str=(p:Record<string,unknown>,key:string)=>typeof p[key]==='string'?p[key] as string:'';
const arr=(v:unknown)=>Array.isArray(v)?v.filter((x):x is string=>typeof x==='string'):[];
import fallback from './avatar-placeholder.svg?url';
function PublicPortfolio({person,modules}:{person:Person;modules:RussianModules}){
 // The public API returns these private asset references only for current portfolio consent.
 // Do not fall back to legacy photo URLs or request another user's owner-only photo settings.
 const ids=arr((person as Record<string,unknown>).portfolioAssetIds);
 return ids.length?<StagePortfolio key={person.id} modules={modules} ids={ids} publicView/>:null;
}
function Candidate({person,modules,busy,onLike,onSkip,onOpen}:{person:Person;modules:RussianModules;busy:boolean;onLike:()=>void;onSkip:()=>void;onOpen:()=>void}){
 const p=person as Record<string,unknown>,asset=str(p,'avatarAssetId'),[image,setImage]=useState(fallback);
 useEffect(()=>{const c=new AbortController();let url='';setImage(fallback);if(asset)modules.images.read(asset,c.signal).then(b=>{if(!c.signal.aborted){url=URL.createObjectURL(b);setImage(url);}}).catch(()=>{});return()=>{c.abort();if(url)URL.revokeObjectURL(url);};},[asset,modules]);
 const user:CandidateCardProfile={id:person.id,name:str(p,'name')||'Спортсмен',sports:arr(p.sports),bio:str(p,'bio'),age:typeof p.age==='number'?p.age:NaN,rating:typeof p.rating==='number'?p.rating:NaN,totalWorkouts:typeof p.totalWorkouts==='number'?p.totalWorkouts:NaN,subscriptionPlan:'free'};
 return <EliteCandidateCard user={user} image={image} location={str(p,'locationName')} busy={busy} onLike={onLike} onSkip={onSkip} onOpen={onOpen}/>;
}
export function StageCommunity({account,modules,initialMessages=false,isPremium=false,onGoPremium,nativePush,pushIntent,onDirectGuardChange}:{account:RussianAccount;modules:RussianModules;initialMessages?:boolean;isPremium?:boolean;onGoPremium:()=>void;nativePush:RussianNativePush;pushIntent?:PushDestination|null;onDirectGuardChange?:(value:{dirty:boolean;pending:boolean;busy:boolean})=>void}){
 const catalogSports=useSportsCatalog();
 const [section,setSection]=useState<PeopleSection>(pushIntent?.kind==='friend_request'||pushIntent?.kind==='friend_accepted'?'friends':pushIntent?.kind==='match'?'matches':'search'),[mode,setMode]=useState<'people'|'messages'>(initialMessages?'messages':'people'),[people,setPeople]=useState<Person[]>([]),[friends,setFriends]=useState<Friends|null>(null),[matches,setMatches]=useState<string[]>([]),[liked,setLiked]=useState<string[]>([]),[skipped,setSkipped]=useState<string[]>([]),[chats,setChats]=useState<Chat[]>([]),[target,setTarget]=useState(''),[messages,setMessages]=useState<Message[]>([]),[cursor,setCursor]=useState<string|null>(null),[draft,setDraft]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[loaded,setLoaded]=useState(false),[detail,setDetail]=useState(false);
 const [chatId,setChatId]=useState(''),[matchLimit,setMatchLimit]=useState(false),[dismissedSafety,setDismissedSafety]=useState('');
 const [invitations,setInvitations]=useState<MatchInvitation[]|null>(null);
 const [peopleMode,setPeopleMode]=useState<PeopleMode>('cards'),[nearby,setNearby]=useState<Awaited<ReturnType<RussianModules['social']['nearby']>>|null>(null);
 const [groups,setGroups]=useState<GroupEntry[]>([]),[group,setGroup]=useState<GroupEntry|null>(null),[showArchive,setShowArchive]=useState(false),[groupsError,setGroupsError]=useState(''),[groupsMore,setGroupsMore]=useState(false);
 const [chatFilter,setChatFilter]=useState<ChatListFilter>('all'),[chatSearch,setChatSearch]=useState(''),[showNotifications,setShowNotifications]=useState(false),[notificationUnread,setNotificationUnread]=useState(0),[replyId,setReplyId]=useState<string|null>(null),[deleteTarget,setDeleteTarget]=useState<string|null>(null),[reportOpen,setReportOpen]=useState(false);
 const scrollRef=useRef<HTMLDivElement|null>(null);
 const [refreshError,setRefreshError]=useState(false),[historyDenied,setHistoryDenied]=useState(false);
 const generation=useRef(0);const background=useRef<AbortController|null>(null);
 const [related,setRelated]=useState<Person[]>([]),[relatedBusy,setRelatedBusy]=useState(false),[relatedError,setRelatedError]=useState(false),[relationRevision,setRelationRevision]=useState(0);
 const [sport,setSport]=useState('Все'),[openProfile,setOpenProfile]=useState<string|null>(null),[newMatch,setNewMatch]=useState<string|null>(null),[ownSports,setOwnSports]=useState<string[]>([]),[avatars,setAvatars]=useState<Record<string,string>>({});
 const typing=useStageDirectTyping(modules,target,mode==='messages'&&!!target);
 const life=useRef<AbortController|null>(null),lock=useRef(false),pending=useRef<{target:string;requestId:string;text:string;replyToId?:string}|null>(null);
 const directGuard={dirty:mode==='messages'&&!!target&&!!draft.trim(),pending:!!pending.current,busy:mode==='messages'&&!!target&&busy};
 useEffect(()=>{onDirectGuardChange?.(directGuard);return()=>onDirectGuardChange?.({dirty:false,pending:false,busy:false});},[directGuard.dirty,directGuard.pending,directGuard.busy,onDirectGuardChange]);
 useEffect(()=>{if(!directGuard.dirty&&!directGuard.pending&&!directGuard.busy)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[directGuard.dirty,directGuard.pending,directGuard.busy]);
 useEffect(()=>{const c=new AbortController();life.current=c;return()=>{c.abort();life.current=null;};},[modules]);
 async function act(fn:(s:AbortSignal)=>Promise<void>){const c=life.current;if(!c||lock.current)return;generation.current++;background.current?.abort();lock.current=true;setBusy(true);setError('');setMatchLimit(false);try{await fn(c.signal);}catch(e){if(!c.signal.aborted){if(e instanceof RussianClientError&&e.code==='SOCIAL_MATCH_LIMIT')setMatchLimit(true);if(target&&deniedChat(e)){setMessages([]);setChatId('');setCursor(null);setHistoryDenied(true);setRefreshError(true);setReportOpen(false);pending.current=null;setReplyId(null);setDraft('');}setError(message(e));}}finally{lock.current=false;if(!c.signal.aborted)setBusy(false);}}
 async function refresh(s:AbortSignal){
  const me=await modules.social.profile(s);
  const [discovered,graph,relations,invites]=await Promise.all([modules.social.discover(me.cityId,s),modules.social.friends(s),modules.social.matchState(s),modules.social.invitations(s)]);
  if(s.aborted)return;setInvitations(invites);setOwnSports(arr((me as Record<string,unknown>).sports));setPeople(discovered);setFriends(graph);setMatches(relations.matchIds);setLiked(relations.likedUserIds);setSkipped([]);setRelated([]);setRelationRevision(v=>v+1);setLoaded(true);
 }
 useEffect(()=>{const c=new AbortController();lock.current=true;setBusy(true);void (async()=>{try{if(initialMessages){await loadInbox(c.signal);if(pushIntent&&!c.signal.aborted)await openPushIntent(pushIntent,c.signal);return;}const me=await modules.social.profile(c.signal);const [p,f,relations,invites]=await Promise.all([modules.social.discover(me.cityId,c.signal),modules.social.friends(c.signal),modules.social.matchState(c.signal),modules.social.invitations(c.signal)]);if(!c.signal.aborted){setInvitations(invites);setOwnSports(arr((me as Record<string,unknown>).sports));setPeople(p);setFriends(f);setMatches(relations.matchIds);setLiked(relations.likedUserIds);setLoaded(true);}}catch(e){if(!c.signal.aborted)setError(message(e));}finally{if(!c.signal.aborted){lock.current=false;setBusy(false);}}})();return()=>{c.abort();lock.current=false;};},[modules]);
 useStageVisibleRefresh(mode==='people'&&loaded,modules.scopeKey+':people:'+peopleMode,30000,async outer=>{
  if(lock.current||pending.current)return;
  const g=generation.current,c=new AbortController();background.current=c;
  const abort=()=>c.abort();if(outer.aborted)abort();else outer.addEventListener('abort',abort,{once:true});
  const current=()=>!c.signal.aborted&&generation.current===g&&!lock.current;
  try{
   const me=await modules.social.profile(c.signal);if(!current())return;
   const [discovered,graph,relations,near,invites]=await Promise.all([modules.social.discover(me.cityId,c.signal),modules.social.friends(c.signal),modules.social.matchState(c.signal),peopleMode==='nearby'?modules.social.nearby(c.signal):Promise.resolve(null),modules.social.invitations(c.signal)]);
   if(!current())return;
   setInvitations(invites);setPeople(discovered);setFriends(graph);setMatches(relations.matchIds);setLiked(relations.likedUserIds);setOwnSports(arr((me as Record<string,unknown>).sports));if(near)setNearby(near);
   setNewMatch(old=>old&&relations.matchIds.includes(old)?old:null);
   setRelationRevision(n=>n+1);
  }catch{/* Preserve the last confirmed state on a transient network failure. */}
  finally{outer.removeEventListener('abort',abort);if(background.current===c)background.current=null;}
 });
 const person=(id:string)=>related.find(p=>p.id===id)||people.find(p=>p.id===id),name=(id:string)=>str((person(id)??{}) as Record<string,unknown>,'name')||'Спортсмен';
 const candidate=(peopleMode==='nearby'?nearby?.profiles??[]:people).find(p=>!liked.includes(p.id)&&!skipped.includes(p.id)&&(sport==='Все'||arr((p as Record<string,unknown>).sports).includes(sport)));
 const relationIds=[...new Set([...matches,...(invitations??[]).map(i=>i.targetUserId),...(friends?.friendIds??[]),...(friends?.friendRequestsSent??[]),...(friends?.friendRequestsReceived??[]),...(newMatch?[newMatch]:[]),...chats.map(c=>c.targetUserId),...(target?[target]:[])])];
 const relationKey=relationIds.slice().sort().join('|');
 useEffect(()=>{const ctrl=new AbortController();setRelated([]);setRelatedError(false);setRelatedBusy(!!relationKey);
  const ids=relationKey?relationKey.split('|'):[];
  void (async()=>{try{for(let i=0;i<ids.length;i+=100){const page=await modules.social.relatedProfiles(ids.slice(i,i+100),ctrl.signal);if(ctrl.signal.aborted)return;setRelated(old=>[...old,...page]);}}catch{if(!ctrl.signal.aborted)setRelatedError(true);}finally{if(!ctrl.signal.aborted)setRelatedBusy(false);}})();
  return()=>ctrl.abort();
 },[modules,relationKey,relationRevision]);
 const assetKey=related.filter(p=>relationIds.includes(p.id)).map(p=>p.id+':'+str(p as Record<string,unknown>,'avatarAssetId')).join('|');
 useEffect(()=>{const ctrl=new AbortController(),urls:string[]=[];setAvatars({});const targets=related.filter(p=>relationIds.includes(p.id)).filter(p=>str(p as Record<string,unknown>,'avatarAssetId')).slice(0,100);let next=0;
  async function worker(){while(!ctrl.signal.aborted&&next<targets.length){const p=targets[next++]!;try{const blob=await modules.images.read(str(p as Record<string,unknown>,'avatarAssetId'),ctrl.signal);if(ctrl.signal.aborted)return;const url=URL.createObjectURL(blob);urls.push(url);setAvatars(old=>({...old,[p.id]:url}));}catch{/* No access: leave placeholder. */}}}
  if(mode==='messages'||mode==='people'&&section!=='search'||newMatch)for(let i=0;i<Math.min(3,targets.length);i++)void worker();
  return()=>{ctrl.abort();urls.forEach(u=>URL.revokeObjectURL(u));};
 },[modules,assetKey,mode,section,newMatch,relationRevision]);
 function preview(p:Person):PeoplePreview{const v=p as Record<string,unknown>;return {id:p.id,name:str(v,'name')||'Спортсмен',sports:arr(v.sports),avatar:avatars[p.id],locationName:str(v,'locationName'),...(typeof v.totalWorkouts==='number'?{totalWorkouts:v.totalWorkouts}:{})};}
 const previews=related.filter(p=>relationIds.includes(p.id)).map(preview),matchPreviews=previews.filter(p=>matches.includes(p.id)),opened=related.find(p=>p.id===openProfile&&relationIds.includes(p.id)),matched=previews.find(p=>p.id===newMatch&&matches.includes(p.id));
 async function mutateFriend(op:'accept'|'decline'|'cancel'|'remove',id:string){const ctrl=life.current;if(!ctrl||lock.current)throw Error('Дождитесь завершения запроса.');generation.current++;background.current?.abort();lock.current=true;setBusy(true);setError('');try{const f=await modules.social.mutateFriend(op,id,ctrl.signal);if(ctrl.signal.aborted)throw Error('Аккаунт изменился.');setFriends(f);setRelationRevision(v=>v+1);}finally{lock.current=false;if(!ctrl.signal.aborted)setBusy(false);}}
 function invitationFor(id:string){return invitations?.find(i=>i.targetUserId===id);}
 function updateInvitation(i:MatchInvitation,a:MatchInvitationAction){
  void act(async s=>{try{
   const next=await modules.social.invitation(i.targetUserId,i.version,a,s);
   if(!s.aborted)setInvitations(old=>[...(old??[]).filter(x=>x.targetUserId!==next.targetUserId),next]);
  }catch(e){if(!s.aborted){try{const latest=await modules.social.invitations(s);if(!s.aborted)setInvitations(latest);}catch{/* Keep the confirmed state. */}}throw e;}});
 }
 function gateChat(id:string){
  if(invitations===null){setError('Сначала обновите приглашения.');return false;}
  const i=invitationFor(id);
  if(i&&i.status!=='accepted'){setMode('people');setSection('matches');setNewMatch(id);setTarget('');return false;}
  return true;
 }
 function openConsentedChat(id:string){if(gateChat(id))openChat(id);}
 function matchAction(id:string,closeModal=false){
  if(invitations===null)return <p role="status">Проверяем приглашение…</p>;
  const i=invitationFor(id);
  const chat=()=>{if(closeModal)setNewMatch(null);openConsentedChat(id);};
  return i?<StageMatchInvitation key={i.version} showGuide={closeModal} modules={modules} uid={account.uid} invitation={i} busy={busy} onAction={a=>updateInvitation(i,a)} onChat={chat}/>:<button type="button" className="sb-elite-action" disabled={busy} onClick={chat}><MessageCircle size={18}/> Начать общение</button>;
 }

 function loadNearby(){setNearby(null);void act(async s=>{const r=await modules.social.nearby(s);if(!s.aborted)setNearby(r);});}
 function changePeopleMode(value:PeopleMode){if(busy||value==='map')return;setPeopleMode(value);setDetail(false);if(value==='nearby')loadNearby();}
 function friend(op:'send'|'accept'|'decline'|'cancel'|'remove',id:string){void act(async s=>{const f=await modules.social.mutateFriend(op,id,s);if(!s.aborted){setFriends(f);setRelationRevision(v=>v+1);}});}
 async function history(id:string,s:AbortSignal,before:string|null=null){let r=await modules.messaging.history(id,before,s);if(s.aborted)return;setChatId(r.chatId);if(!before&&document.visibilityState==='visible'){const last=r.messages.find(m=>m.senderId!==account.uid&&!m.deletedAt&&!m.readAt);if(last){try{await modules.messaging.read(id,last.id,s);if(s.aborted)return;r=await modules.messaging.history(id,null,s);}catch{/* Keep the fetched history; manual read remains available. */}}}if(s.aborted)return;setMessages(old=>before?[...new Map([...old,...r.messages].map(m=>[m.id,m])).values()]:r.messages);setCursor(r.nextCursor);}
 async function openPushIntent(intent:PushDestination,s:AbortSignal){
  if(intent.kind==='direct_message'){
   const list=await modules.messaging.list(s);if(s.aborted)return;const found=list.find(x=>x.chatId===intent.id);
   if(!found){setError('Диалог больше недоступен.');return;}
   setTarget(found.targetUserId);await history(found.targetUserId,s);return;
  }
  if(intent.kind==='training_message'){
   const [active,archive]=await Promise.all([modules.trainings.inbox(false,s),modules.trainings.inbox(true,s)]);if(s.aborted)return;
   const found=[...active.groups,...archive.groups].find(x=>x.id===intent.id);if(found)setGroup(trainingEntry(found,account.uid));else setError('Групповой чат больше недоступен.');return;
  }
  if(intent.kind==='city_message'){
   const [active,archive]=await Promise.all([modules.cityMeetings.inbox(s),modules.cityMeetings.archive(s)]);if(s.aborted)return;
   const found=[...active.meetings,...archive.meetings].find(x=>x.id===intent.id);if(found)setGroup(cityEntry(found,account.uid));else setError('Групповой чат больше недоступен.');
  }
 }
 async function loadInbox(s:AbortSignal){const [list,notes,graph,relations,invites]=await Promise.all([modules.messaging.list(s),modules.messaging.notifications(s),modules.social.friends(s),modules.social.matchState(s),modules.social.invitations(s)]);if(!s.aborted){setMatches(relations.matchIds);setLiked(relations.likedUserIds);setInvitations(invites);setChats(list);setNotificationUnread(notes.filter(n=>!n.readAt).length);setFriends(graph);setRelationRevision(v=>v+1);setLoaded(true);}}
 function openChat(id:string){if(lock.current||!gateChat(id))return;if(pending.current&&pending.current.target!==id){setError('Сначала подтвердите отправку предыдущего сообщения.');return;}setMode('messages');setTarget(id);setChatId('');setMessages([]);setCursor(null);setDraft(pending.current?.text??'');setReplyId(pending.current?.replyToId??null);setDeleteTarget(null);setReportOpen(false);setRefreshError(false);setHistoryDenied(false);void act(s=>history(id,s));}
 function inbox(){if(lock.current||pending.current){setError('Сначала подтвердите отправку сообщения.');return;}if(draft.trim()&&!window.confirm('Выйти из диалога без сохранения сообщения?'))return;setLoaded(false);setMode('messages');setTarget('');setChatId('');setMessages([]);setCursor(null);setDraft('');setReplyId(null);setDeleteTarget(null);setReportOpen(false);setRefreshError(false);setHistoryDenied(false);void act(loadInbox);}
 function send(){if(historyDenied||lock.current||!chatId||!target||!draft.trim())return;const existing=pending.current;if(existing&&(existing.target!==target||existing.text!==draft.trim()||existing.replyToId!==(replyId??undefined))){setError('Повторите отправку исходного сообщения.');return;}const payload=existing??{target,requestId:crypto.randomUUID(),text:draft.trim(),...(replyId?{replyToId:replyId}:{})};pending.current=payload;void act(async s=>{try{await modules.messaging.send(payload.target,{requestId:payload.requestId,text:payload.text,...(payload.replyToId?{replyToId:payload.replyToId}:{})},s);}catch(e){if(!s.aborted&&rejectedSend(e))pending.current=null;if(!s.aborted&&deniedChat(e)){pending.current=null;setDraft('');setReplyId(null);setMessages([]);setChatId('');setCursor(null);setHistoryDenied(true);setRefreshError(true);}throw e;}if(s.aborted)return;pending.current=null;setDraft('');setReplyId(null);typing.input('');await history(payload.target,s);});}
 useStageVisibleRefresh(mode==='messages'&&loaded&&!group,modules.scopeKey+':'+target,target?5000:15000,async outer=>{
  if(lock.current||pending.current||reportOpen||historyDenied)return;
  if(target&&(messages.length>50||scrollRef.current&&scrollRef.current.scrollHeight-scrollRef.current.scrollTop-scrollRef.current.clientHeight>=96))return;
  const g=generation.current,c=new AbortController();background.current=c;
  const abort=()=>c.abort();if(outer.aborted)abort();else outer.addEventListener('abort',abort,{once:true});
  const current=()=>!c.signal.aborted&&generation.current===g&&!lock.current;
  try{
   if(target){
    let r=await modules.messaging.history(target,null,c.signal);if(!current())return;
    const unread=r.messages.find(m=>m.senderId!==account.uid&&!m.deletedAt&&!m.readAt);
    if(unread&&document.visibilityState==='visible'){await modules.messaging.read(target,unread.id,c.signal);if(!current())return;r=await modules.messaging.history(target,null,c.signal);}
    if(!current())return;
    const box=scrollRef.current,nearBottom=!!box&&box.scrollHeight-box.scrollTop-box.clientHeight<96;
    setMessages(r.messages);setCursor(r.nextCursor);
    if(nearBottom)requestAnimationFrame(()=>{if(generation.current===g&&scrollRef.current===box&&box)box.scrollTop=box.scrollHeight;});
    setChatId(r.chatId);
   }else{
    const [list,notes,relations,invites]=await Promise.all([modules.messaging.list(c.signal),modules.messaging.notifications(c.signal),modules.social.matchState(c.signal),modules.social.invitations(c.signal)]);
    if(!current())return;setChats(list);setInvitations(invites);setMatches(relations.matchIds);setLiked(relations.likedUserIds);setNotificationUnread(notes.filter(n=>!n.readAt).length);
   }
   if(current())setRefreshError(false);
  }catch(e){if(current()){if(deniedChat(e)&&target){setMessages([]);setChatId('');setCursor(null);setHistoryDenied(true);setReportOpen(false);setReplyId(null);setDraft('');}setRefreshError(true);}}
  finally{outer.removeEventListener('abort',abort);if(background.current===c)background.current=null;}
 });
 const chatOwner={id:account.uid,friendIds:[...new Set([...(friends?.friendIds??[]),...chats.filter(c=>c.isFriend).map(c=>c.targetUserId)])],matchIds:[...new Set([...matches,...chats.filter(c=>c.isMatch).map(c=>c.targetUserId)])]};
 const chatPeople=previews.map(p=>({id:p.id,name:p.name,sports:p.sports,avatar:p.avatar,locationName:p.locationName}));
 useEffect(()=>{
  if(mode!=='messages'||target||group)return;
  const ctrl=new AbortController();setGroups([]);setGroupsError('');setGroupsMore(false);
  void loadGroups(ctrl.signal,showArchive);
  return()=>ctrl.abort();
 },[modules,mode,target,group,showArchive]);
 const groupLoadVersion=useRef(0);
 useStageVisibleRefresh(mode==='messages'&&!target&&!group&&!showArchive,modules.scopeKey+':groups',20000,async s=>{if(!lock.current)await loadGroups(s,false);});
 async function loadGroups(s:AbortSignal,archive:boolean){
  const version=++groupLoadVersion.current;
  const [t,g]=await Promise.allSettled([modules.trainings.inbox(archive,s),archive?modules.cityMeetings.archive(s):modules.cityMeetings.inbox(s)]);
  if(s.aborted||version!==groupLoadVersion.current)return;
  setGroups([...t.status==='fulfilled'?t.value.groups.map(x=>trainingEntry(x,account.uid)):[],...g.status==='fulfilled'?g.value.meetings.map(x=>cityEntry(x,account.uid)):[]].sort((a,b)=>b.thread.lastMessageAt-a.thread.lastMessageAt));
  setGroupsError(t.status==='rejected'||g.status==='rejected'?'Не удалось загрузить часть групповых чатов.':'');
  setGroupsMore(t.status==='fulfilled'&&t.value.hasMore||g.status==='fulfilled'&&g.value.hasMore);
 }
 const allThreads=[...(showArchive?[]:chats.map(c=>directThread(c,account.uid))),...groups.map(g=>g.thread)];
 const query=chatSearch.trim().toLocaleLowerCase('ru-RU');
 const filteredThreads=allThreads.filter(t=>{if(!chatThreadInFilter(chatOwner,t,chatFilter))return false;const p=chatPeople.find(p=>p.id===t.companionId);return !query||[p?.name,p?.sports.join(' '),t.trainingTitle,t.trainingSport,t.eventTitle,t.eventSport,t.lastMessage?.text].filter(Boolean).join(' ').toLocaleLowerCase('ru-RU').includes(query);});
 function openThread(t:typeof allThreads[number]){const g=groups.find(g=>g.thread.id===t.id);if(g){if(lock.current||pending.current)return;generation.current++;background.current?.abort();setGroup(g);}else openChat(t.companionId);}
 const companion=chatPeople.find(p=>p.id===target),thread=conversationThread(chatId,account.uid,target,messages,allThreads.find(t=>t.companionId===target)),replyTarget=thread.messages.find(m=>m.id===replyId&&!m.deletedAt)??null;
 // A warning is derived only from the latest incoming chat message in memory; no upload, automatic sanction or blocked sending.
 const incoming=thread.messages.filter(m=>m.senderId!==account.uid&&!m.deletedAt).at(-1);
 const safetyWarningKey=incoming&&checkMessageForUnsafeSuggestion(incoming.text)?chatId+':'+incoming.id:'';
 const safetyWarning=safetyWarningKey&&safetyWarningKey!==dismissedSafety?getUnsafeWarningText():null;
 function deleteMessage(m:ChatMessage){if(lock.current||pending.current)return;void act(async s=>{await modules.messaging.remove(target,m.id,s);if(!s.aborted){setDeleteTarget(null);if(replyId===m.id)setReplyId(null);await history(target,s);}});}
 function discoverPeople(requests=false){if(lock.current||pending.current){setError('Сначала подтвердите отправку сообщения.');return;}if(target&&draft.trim()&&!window.confirm('Выйти из диалога без сохранения сообщения?'))return;setDraft('');setReplyId(null);setLoaded(false);setMode('people');setTarget('');setChatId('');setSection(requests?'friends':'search');void act(refresh);}

 useBackLayer(!group&&(!!target||!!openProfile||detail||showNotifications||showArchive||section!=='search'&&mode==='people'||(initialMessages&&mode==='people')||(!initialMessages&&mode==='messages')),()=>{if(target){inbox();return;}if(openProfile){setOpenProfile(null);return;}if(detail){setDetail(false);return;}if(showNotifications){setShowNotifications(false);return;}if(showArchive){setShowArchive(false);return;}if(busy)return;if(section!=='search'){setSection('search');return;}if(initialMessages&&mode==='people')inbox();else if(!initialMessages&&mode==='messages')discoverPeople();},20);
 if(group)return <StageGroupConversation key={group.thread.id} entry={group} uid={account.uid} modules={modules} onBack={()=>setGroup(null)} onUnread={n=>setGroups(old=>old.map(g=>g.thread.id===group.thread.id?{...g,thread:{...g.thread,unreadCount:{[account.uid]:n}}}:g))}/>;
 return <section className={mode==='people'?'sb-people space-y-3':'panel'}><div className="tabs"><button disabled={busy} aria-pressed={mode==='people'} onClick={()=>discoverPeople()}>Люди</button><button disabled={busy} aria-pressed={mode==='messages'} onClick={inbox}>Сообщения</button></div>{!target&&<StageMeetings modules={modules} uid={account.uid} names={Object.fromEntries(previews.map(p=>[p.id,p.name]))}/>}{error&&<p role="alert">{error}</p>}{matchLimit&&<button className="sb-elite-action" disabled={busy} onClick={onGoPremium}>Возможности Premium</button>}{mode==='messages'&&refreshError&&<p className="sb-chat-note" role="status">{historyDenied?'Доступ к переписке изменился. Вернитесь к списку диалогов.':'Автоматическое обновление временно недоступно.'}</p>}
 {mode==='people'?<><ElitePeopleNav section={section} onChange={v=>{if(!busy){setSection(v);setDetail(false);}}} matchCount={matches.length} requestCount={friends?.friendRequestsReceived.length??0}/><button disabled={busy} onClick={()=>void act(refresh)}>Обновить</button>
 {section==='search'&&<MeetingSafetyNotice compact/>}{section==='search'&&<StageGuide id="people"/>}{section==='search'&&<ElitePeopleControls sports={[...new Set(['Все',...catalogSports.filter(s=>s!=='Активный отдых'),...(sport?[sport]:[])])]} sport={sport} mode={peopleMode} enabledModes={['cards','nearby']} onMode={changePeopleMode} onSport={s=>{if(!busy){setSport(s);setDetail(false);}}}/>}
 {section==='search'&&peopleMode==='nearby'&&<div className="sb-elite-card p-3 space-y-2"><p className="sb-elite-muted text-sm">По району, указанному в вашем профиле. Это не текущее GPS-местоположение.</p>{nearby?.districtId&&<strong>{districtLabel(nearby.districtId)}</strong>}{nearby&&!nearby.districtId&&<p>Укажите район в своём профиле.</p>}{nearby?.hasMore&&<p className="sb-elite-muted text-xs">Первые 100 анкет района.</p>}<button disabled={busy} onClick={loadNearby}>Обновить</button></div>}
 {section==='search'&&(candidate?<><Candidate key={candidate.id} person={candidate} modules={modules} busy={busy} onSkip={()=>{setSkipped(x=>[...x,candidate.id]);setDetail(false);}} onOpen={()=>setDetail(x=>!x)} onLike={()=>void act(async s=>{const r=await modules.social.match('like',candidate.id,s);if(!s.aborted){setInvitations(null);setLiked(r.likedUserIds);setMatches(r.matchIds);setDetail(false);setRelationRevision(v=>v+1);if(r.isNewMatch)setNewMatch(candidate.id);const invites=await modules.social.invitations(s);if(!s.aborted)setInvitations(invites);}})}/>{detail&&<div className="sb-elite-card p-4 space-y-3" key={candidate.id} aria-label="Подробная анкета"><h3>{str(candidate as Record<string,unknown>,'name')||'Спортсмен'}</h3><p>{str(candidate as Record<string,unknown>,'bio')}</p><PublicPortfolio person={candidate} modules={modules}/><button disabled={busy||!friends||[...friends.friendIds,...friends.friendRequestsSent,...friends.friendRequestsReceived].includes(candidate.id)} onClick={()=>friend('send',candidate.id)}>Добавить в друзья</button></div>}</>:loaded&&<ElitePeopleEmpty title="Нет доступных анкет" description={peopleMode==='nearby'?'Пока нет доступных анкет по указанному району и выбранному виду спорта.':sport==='Все'?'Показываем только анкеты с действующим согласием.':'Нет доступных анкет по выбранному виду спорта.'} action={sport==='Все'?'Обновить':'Все виды спорта'} disabled={busy} onAction={()=>sport==='Все'?(peopleMode==='nearby'?loadNearby():void act(refresh)):setSport('Все')}/>)}
 {section!=='search'&&relatedError&&<p role="alert" className="sb-people-note">Не удалось загрузить часть анкет. <button disabled={busy||relatedBusy} onClick={()=>setRelationRevision(v=>v+1)}>Повторить</button></p>}
 {section==='matches'&&<><StageGuide id="matches"/><EliteMatchesView matches={matchPreviews} loading={busy&&!loaded||relatedBusy} onSearch={()=>setSection('search')} onOpen={p=>setOpenProfile(p.id)} onChat={p=>openConsentedChat(p.id)} isPremium={isPremium} image={p=>p.avatar} busy={busy} renderAction={p=>matchAction(p.id)}/>{!relatedBusy&&matches.length>matchPreviews.length&&<p className="sb-people-note">Часть анкет недоступна или пока не загружена. Обновите список.</p>}</>}
 {section==='friends'&&<StageGuide id="friends"/>}{section==='friends'&&relatedBusy&&<p role="status" className="sb-people-note">Загружаем анкеты друзей…</p>}
 {section==='friends'&&friends&&<FriendsSectionView graph={friends} people={previews} isPremium={isPremium} freeAccess elite storageKey={'sb78_stage_friends_open:'+account.uid} onMutate={mutateFriend} onOpenProfile={p=>setOpenProfile(p.id)} onOpenChat={p=>openConsentedChat(p.id)} onGoPremium={onGoPremium} disabled={busy}/>}
 {opened&&<article className="sb-elite-card p-4 space-y-3"><button onClick={()=>setOpenProfile(null)}>Закрыть анкету</button><h2>{name(opened.id)}</h2><p>{arr((opened as Record<string,unknown>).sports).join(' · ')}</p><p>{str(opened as Record<string,unknown>,'bio')}</p><PublicPortfolio person={opened} modules={modules}/><button disabled={busy||!friends||[...friends.friendIds,...friends.friendRequestsSent,...friends.friendRequestsReceived].includes(opened.id)} onClick={()=>friend('send',opened.id)}>Добавить в друзья</button></article>}
 <Modal variant="elite" portal isOpen={!!newMatch&&!!matched} onClose={()=>{if(!busy)setNewMatch(null);}} title="ВЫ НА ОДНОЙ ВОЛНЕ!" subtitle="Общие интересы. Новые знакомства" footer={<div className="sb-match-actions"><button type="button" disabled={busy} onClick={()=>setNewMatch(null)}>Продолжить поиск</button></div>}>{matched&&<><EliteMatchView user={{id:account.uid,name:'Ваш профиль',sports:ownSports}} match={matched} isPremium={isPremium} freeChat invitationFirst={!!invitationFor(matched.id)}/>{matchAction(matched.id,true)}</>}</Modal>

 </>:!target?<><StageGuide id="messages"/>{!showArchive&&!!invitations?.some(i=>i.status!=='declined'&&!chats.some(c=>c.targetUserId===i.targetUserId))&&<section className="stage-match-inbox"><h3>Приглашения на встречу</h3>{previews.filter(p=>invitations.some(i=>i.targetUserId===p.id&&i.status!=='declined')&&!chats.some(c=>c.targetUserId===p.id)).map(p=><article className="sb-elite-card p-3" key={p.id}><strong>{p.name}</strong>{matchAction(p.id)}</article>)}</section>}{loaded?<EliteChatList user={chatOwner} users={chatPeople} allThreads={allThreads} threads={filteredThreads} filter={chatFilter} onFilter={setChatFilter} search={chatSearch} onSearch={setChatSearch} onOpen={openThread} onDiscover={()=>discoverPeople()} onRequests={()=>discoverPeople(true)} onNotifications={()=>setShowNotifications(v=>!v)} notificationsUnread={notificationUnread} requestCount={friends?.friendRequestsReceived.length??0} allowUnknownCompanion premium={isPremium} disabled={busy}/>:<p role="status" className="sb-chat-note">{error?'Не удалось загрузить диалоги. Обновите список.':'Загружаем диалоги…'}</p>}{showNotifications&&<StageDirectNotifications nativePush={nativePush} modules={modules} onUnread={setNotificationUnread}/>}<button disabled={busy} aria-pressed={showArchive} onClick={()=>setShowArchive(v=>!v)}>{showArchive?'Активные диалоги':'Архив групповых чатов'}</button>{groupsError&&<p role="alert">{groupsError}</p>}{groupsMore&&<p className="sb-chat-note">Показаны до 100 групп каждого типа.</p>}<button disabled={busy} onClick={()=>void act(async s=>{await loadInbox(s);await loadGroups(s,showArchive);})}>Обновить</button>{busy&&<p role="status">Загружаем диалоги…</p>}</>:<>{!chatId?<><button disabled={busy} onClick={inbox}>К диалогам</button><button disabled={busy} onClick={()=>{setHistoryDenied(false);void act(s=>history(target,s));}}>Загрузить переписку</button></>:<><EliteChatConversation key={chatId} thread={thread} user={chatOwner} users={chatPeople} companion={companion} scrollRef={scrollRef} offline={refreshError} safetyWarning={safetyWarning} meetingSafety typingNames={typing.typing?[companion?.name??'Собеседник']:[]} draft={draft} sending={busy} draftLocked={!!pending.current||historyDenied} replyTarget={replyTarget} deleteTarget={deleteTarget} trainings={[]} allowInvitations={false} receiptFor={m=>m.read?'прочитано':'отправлено'} allowReportWithoutProfile onBack={inbox} onReport={()=>setReportOpen(true)} onDraft={v=>{if(!pending.current&&!lock.current){setDraft(v);typing.input(v);}}} onSend={send} onReply={m=>{if(!pending.current&&!lock.current)setReplyId(m?.id??null);}} onDeleteTarget={setDeleteTarget} onDelete={deleteMessage} onDismissWarning={()=>setDismissedSafety(safetyWarningKey)} onTraining={()=>{}}/>{reportOpen&&<Modal variant="elite" isOpen onClose={()=>setReportOpen(false)} title="Пожаловаться на диалог"><StageDirectReport key={modules.scopeKey+':'+chatId} modules={modules} target={target} chatId={chatId} initialOpen/></Modal>}</>}{messages.length>50&&<p className="sb-chat-note">Просмотр ранней истории. Обновите переписку, чтобы вернуться к последним сообщениям.</p>}{cursor&&<button disabled={busy||!!pending.current} onClick={()=>void act(s=>history(target,s,cursor))}>Ранние сообщения</button>}<button disabled={busy||!!pending.current} onClick={()=>void act(s=>history(target,s))}>Обновить переписку</button>{pending.current&&<div className="sb-elite-card p-3 space-y-2" role="status"><p>Отправка не подтверждена. Сообщение могло уже поступить собеседнику. Повторите отправку — дубликат не создастся.</p><button className="sb-profile-outline" disabled={busy} onClick={send}>Повторить отправку</button></div>}</>}

 </section>;
}
