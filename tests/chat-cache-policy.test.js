import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeChatReadResult,mergeChatSendResult,pruneUnavailableGroupThreads,mergeChatHistoryResult,mergeRealtimeChatThread,canApplyGroupResponse} from '../shared/chat-cache-policy.js';

test('removed training chat is deleted from local cache while direct chat stays',()=>{
  const source={
    training_t1:{id:'training_t1',kind:'training',participantIds:['u1','u2']},
    chat_u1__u2:{id:'chat_u1__u2',participantIds:['u1','u2']}
  };
  const next=pruneUnavailableGroupThreads(source,{
    liveIds:['chat_u1__u2'],
    removedIds:['training_t1'],
    authoritative:true
  });
  assert.equal(next.training_t1,undefined);
  assert.ok(next.chat_u1__u2);
  assert.ok(source.training_t1,'input must stay immutable');
});

test('authoritative snapshot prunes stale group chats that no longer contain user',()=>{
  const source={
    training_old:{id:'training_old',kind:'training',participantIds:['u1','u2']},
    event_live:{id:'event_live',kind:'event',participantIds:['u1','u3']},
    chat_u1__u4:{id:'chat_u1__u4',participantIds:['u1','u4']}
  };
  const next=pruneUnavailableGroupThreads(source,{
    liveIds:['event_live','chat_u1__u4'],
    authoritative:true
  });
  assert.equal(next.training_old,undefined);
  assert.ok(next.event_live);
  assert.ok(next.chat_u1__u4);
});

test('cache-only snapshot does not purge unseen group chats',()=>{
  const source={training_t1:{id:'training_t1',kind:'training',participantIds:['u1']}};
  const next=pruneUnavailableGroupThreads(source,{liveIds:[],removedIds:['training_t1'],authoritative:false});
  assert.ok(next.training_t1);
});

test('late read responses preserve newer messages and read boundaries',()=>{
 const thread={messages:[{senderId:'other',timestamp:300}],lastMessageAt:300,readAt:{me:100},unreadCount:{me:2}};
 const stale=mergeChatReadResult(thread,'me',{readAt:200,unreadCount:0,lastMessageAt:200});
 assert.equal(stale.unreadCount.me,2);assert.equal(stale.messages[0].read,false);
 const newerRead={...thread,readAt:{me:300},unreadCount:{me:0}};
 const result=mergeChatReadResult(newerRead,'me',{readAt:200,unreadCount:1,lastMessageAt:300});
 assert.equal(result.readAt.me,300);assert.equal(result.unreadCount.me,0);
 const fresh=mergeChatReadResult(thread,'me',{readAt:300,unreadCount:0,lastMessageAt:300});
 assert.equal(fresh.unreadCount.me,0);assert.equal(fresh.messages[0].read,true);
});

test('delayed send preserves newer realtime messages, unread metadata and deletion',()=>{
 const sent={id:'a',timestamp:100,text:'sent'};
 const deleted={...sent,text:'Сообщение удалено',deletedAt:150};
 const latest={id:'b',timestamp:200,text:'reply'};
 const cached={lastMessageAt:200,lastMessage:latest,unreadCount:{me:1},messages:[deleted,latest]};
 const incoming={lastMessageAt:100,lastMessage:sent,unreadCount:{me:0},messages:[sent]};
 const merged=mergeChatSendResult(cached,incoming,sent);
 assert.deepEqual(merged.messages,[deleted,latest]);
 assert.equal(merged.lastMessage.id,'b');assert.equal(merged.unreadCount.me,1);
 assert.deepEqual(cached.messages,[deleted,latest]);
});
test('fresh send retains older cached history and deduplicates messages',()=>{
 const old={id:'a',timestamp:100,text:'old'},sent={id:'b',timestamp:200,text:'new'};
 const incoming={lastMessageAt:200,lastMessage:sent,messages:[sent]};
 const merged=mergeChatSendResult({lastMessageAt:100,messages:[old]},incoming,sent);
 assert.deepEqual(merged.messages,[old,sent]);assert.equal(merged.lastMessage.id,'b');
 assert.deepEqual(mergeChatSendResult(undefined,incoming,sent),incoming);
});

test('delayed history preserves live messages, read flags and tombstones',()=>{
 const old={id:'a',senderId:'other',timestamp:100,text:'old'};
 const deleted={id:'b',senderId:'other',timestamp:200,text:'deleted',deletedAt:300,read:true};
 const latest={id:'c',senderId:'other',timestamp:400,text:'new'};
 const merged=mergeChatHistoryResult([deleted,latest],[old,{...deleted,text:'stale',deletedAt:undefined,read:false}],'me',200);
 assert.deepEqual(merged,[{...old,read:true},deleted,{...latest,read:false}]);
});

test('stale realtime thread cannot regress local read boundary or newest message',()=>{
 const latest={id:'b',senderId:'other',timestamp:400,read:true};
 const old={id:'a',senderId:'other',timestamp:100};
 const cached={messages:[latest],lastMessage:latest,lastMessageAt:400,readAt:{me:400},unreadCount:{me:0}};
 const incoming={messages:[old],lastMessage:old,lastMessageAt:100,readAt:{me:50},unreadCount:{me:1}};
 const result=mergeRealtimeChatThread(cached,incoming,'me');
 assert.equal(result.lastMessage.id,'b');assert.equal(result.readAt.me,400);assert.equal(result.unreadCount.me,0);
 assert.deepEqual(result.messages,[{...old,read:true},latest]);
 assert.equal(canApplyGroupResponse(undefined,false),false);assert.equal(canApplyGroupResponse(cached,true),false);
});
