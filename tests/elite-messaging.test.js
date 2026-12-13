import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const out=await build({entryPoints:['src/lib/eliteMessaging.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {chatCategoryFor,visibleConversationThreads,threadUnread,chatReceipt,trainingInvitation,trainingInvitationText,invitationDisplayText,visibleNotifications,appendConfirmedMessage}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
const user={id:'me',friendIds:['friend','both'],matchIds:['match','both','blocked'],blockedUserIds:['blocked']};
const thread=(id,companionId,extra={})=>({id,companionId,participantIds:['me',companionId],messages:[],lastMessageAt:1,...extra});
const message=(id,extra={})=>({id,text:'Привет',timestamp:10,senderId:'other',read:false,...extra});
test('all conversations include only the signed-in member and authorized local relationship categories',()=>{
 const rows=[thread('f','friend'),thread('m','match'),thread('b','both'),thread('blocked','blocked'),thread('foreign','other',{participantIds:['other','x']}),thread('no-relation','other'),thread('event','',{kind:'event',participantIds:['me','x']}),thread('trainer','other',{trainerBookingApproved:true})];
 assert.deepEqual(visibleConversationThreads(user,rows,'all','',[]).map(t=>t.id),['f','m','b','event','trainer']);
 assert.deepEqual(visibleConversationThreads(user,rows,'matches','',[]).map(t=>t.id),['m','b']);
 assert.equal(chatCategoryFor(user,rows[6]),'events');
});
test('search finds earlier loaded messages while excluding deleted content and preserves unread metadata',()=>{
 const t=thread('m','match',{messages:[message('old',{text:'Бег на Елагином'}),message('deleted',{text:'секрет',deletedAt:20}),message('last')],unreadCount:{me:9}});
 assert.equal(visibleConversationThreads(user,[t],'all','Елагином',[]).length,1);
 assert.equal(visibleConversationThreads(user,[t],'all','секрет',[]).length,0);
 assert.equal(threadUnread(t,'me'),9);
 assert.equal(threadUnread({...t,unreadCount:undefined},'me'),2);
});
test('event and training receipts use actual group readers without a direct companion',()=>{
 const m=message('mine',{senderId:'me'});
 const t=thread('e','',{kind:'event',participantIds:['me','a','b'],readAt:{a:10,b:9}});
 assert.equal(chatReceipt(t,m,'me'),'прочитали 1/2');
 assert.equal(chatReceipt({...t,kind:'training'},m,'me'),'прочитали 1/2');
 assert.equal(chatReceipt(thread('f','friend',{readAt:{friend:11}}),m,'me'),'прочитано');
});
test('invitation cards accept only exact SportBuddy training URLs and real locally visible training ids',()=>{
 const t={id:'t-123',title:'Бег',sport:'Бег',locationName:'Парк',dateLabel:'13 декабря'};
 assert.equal(trainingInvitation(trainingInvitationText(t),[t]),t);
 assert.ok(!invitationDisplayText(trainingInvitationText(t),t).includes('https://'));
 for(const url of ['https://sportbuddy78.pro.evil.test/share/training/t-123','https://evil.test/?x=https://sportbuddy78.pro/share/training/t-123','https://sportbuddy78.pro/share/training/missing','https://sportbuddy78.pro/share/training/t-123%2Fbad','https://sportbuddy78.pro/share/leisure/t-123'])assert.equal(trainingInvitation(url,[t]),null);
 assert.equal(trainingInvitation(trainingInvitationText(t),[{...t,isOfficial:true,officialStatus:'draft'}]),null);
});
test('server-confirmed messages deduplicate by id, keep newer last message and never downgrade unread notification filters',()=>{
 const latest=message('latest',{timestamp:30});const t=thread('m','match',{messages:[latest],lastMessage:latest,lastMessageAt:30});
 const added=appendConfirmedMessage(t,message('older',{timestamp:20}));
 assert.deepEqual(added.messages.map(m=>m.id),['older','latest']);assert.equal(added.lastMessage.id,'latest');
 assert.equal(appendConfirmedMessage(added,message('older',{timestamp:20})).messages.length,2);
 assert.deepEqual(visibleNotifications([{id:'a',read:true},{id:'b',read:false}],true).map(n=>n.id),['b']);
});

test('late send and delete results never write an earlier chat into another account cache',async()=>{
 const mocks={name:'chat-account-fixtures',setup(b){
   b.onResolve({filter:/^(firebase\/firestore|\.\/serverApi|\.\/firebaseAuth|\.\.\/lib\/firebase|\.\/repository)$/},args=>({path:args.path,namespace:'chat-account'}));
   b.onLoad({filter:/.*/,namespace:'chat-account'},args=>({loader:'js',contents:({
     'firebase/firestore':'export const collection=()=>{},onSnapshot=()=>{},query=()=>{},where=()=>{};',
     './serverApi':'export const callServer=(...args)=>globalThis.__chatRequest(...args);',
     '../lib/firebase':'export const db={};',
     './firebaseAuth':'export const auth={get currentUser(){return {uid:globalThis.__chatUid||"a"}}};',
     './repository':'export let CURRENT_USER_ID="a";globalThis.__switchChatAccount=id=>{CURRENT_USER_ID=id;globalThis.__chatUid=id;};'
   })[args.path]}));
 }};
 const bundled=await build({entryPoints:['src/services/chats.ts'],bundle:true,write:false,format:'esm',platform:'node',plugins:[mocks]});
 const {sendChatMessage,sendGroupMessage,deleteChatMessage}=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'));
 const memory=new Map();globalThis.localStorage={getItem:key=>memory.get(key)||null,setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)};
 const m=message('m',{senderId:'a'});const result={message:m,thread:{id:'test',participantIds:['a','x'],messages:[m]}};
 for(const send of [()=>sendChatMessage('test','x','hello'),()=>sendGroupMessage('test','hello'),()=>deleteChatMessage('test','m')]){
   globalThis.__switchChatAccount('a');let resolve;globalThis.__chatRequest=()=>new Promise(r=>{resolve=r;});const pending=send();globalThis.__switchChatAccount('b');resolve(result);await pending;
   assert.equal(memory.has('sportbuddy_chats_spb_v2:b'),false);
 }
});
