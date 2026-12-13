import { collection, onSnapshot, query, where, Unsubscribe } from 'firebase/firestore';
import {auth} from './firebaseAuth';
import { callServer } from './serverApi';
import { db } from '../lib/firebase';
import { ChatMessage, ChatThread, UserProfile } from '../lib/types';
import { CURRENT_USER_ID } from './repository';
import { mergeChatReadResult, mergeChatSendResult, pruneUnavailableGroupThreads, mergeChatHistoryResult, mergeRealtimeChatThread, canApplyGroupResponse, isGroupChatThread } from '../../shared/chat-cache-policy.js';

const revokedGroups=new Map<string,Set<string>>();
export function isRevokedChat(uid:string,id:string){return revokedGroups.get(uid)?.has(id)===true;}
function isCurrent(uid:string){return CURRENT_USER_ID===uid&&auth.currentUser?.uid===uid;}
const CHATS_STORAGE_KEY = 'sportbuddy_chats_spb_v2';
const storageKey = (userId = CURRENT_USER_ID) => `${CHATS_STORAGE_KEY}:${userId || 'anonymous'}`;
export function buildChatId(userA: string, userB: string): string {
  return `chat_${[userA, userB].sort().join('__')}`;
}

function readAllThreads(userId = CURRENT_USER_ID): Record<string, ChatThread> {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    return raw ? (JSON.parse(raw) as Record<string, ChatThread>) : {};
  } catch {
    return {};
  }
}

/** Preserve live conversations when localStorage is unavailable or identities refresh. */
export function mergeKnownChatThreads(userId: string, cached: ChatThread[], live: ChatThread[]): ChatThread[] {
  const merged=new Map<string,ChatThread>();
  for(const thread of [...cached,...live])if(thread.participantIds?.includes(userId)&&!isRevokedChat(userId,thread.id))merged.set(thread.id,mergeRealtimeChatThread(merged.get(thread.id),thread,userId));
  return [...merged.values()].sort((a,b)=>b.lastMessageAt-a.lastMessageAt);
}
export function chatThreadsForCategory(user: UserProfile, category: 'matches'|'friends'|'trainings'|'events'|'trainers', threads: ChatThread[]): ChatThread[] {
  const ids=category==='friends' ? user.friendIds || [] : user.matchIds || [];
  return threads.filter(thread=>thread.participantIds?.includes(user.id) && (category==='trainers' ? thread.trainerBookingApproved===true : category==='trainings'
    ? thread.kind==='training' : category==='events' ? thread.kind==='event'
    : thread.kind!=='training' && thread.kind!=='event' && ids.includes(thread.companionId)));
}

/** All categories are retained when public identity data changes. */
export function loadCachedChatThreads(userId: string): ChatThread[] {
  return Object.values(readAllThreads(userId))
    .filter(thread => Array.isArray(thread.participantIds) && thread.participantIds.includes(userId))
    .sort((a,b)=>b.lastMessageAt-a.lastMessageAt);
}

/**
 * Returns only conversations where at least one message was exchanged.
 * Used by the safety complaint flow — an athlete cannot report a person they
 * never actually chatted with.
 */
export function getReportableChatThreads(userId: string): ChatThread[] {
  return Object.values(readAllThreads(userId))
    .filter((thread) => thread.participantIds.includes(userId))
    .filter((thread) => thread.kind !== 'training' && thread.kind !== 'event')
    .filter((thread) => thread.messages.length > 0)
    .sort((a, b) => b.lastMessageAt - a.lastMessageAt);
}

function writeAllThreads(threads: Record<string, ChatThread>, userId = CURRENT_USER_ID): void {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(threads));
  } catch {
    /* quota exceeded — ignore */
  }
}

export function clearChatCache(userId: string): void {
  revokedGroups.delete(userId);
  try { localStorage.removeItem(storageKey(userId)); } catch { /* storage unavailable */ }
}

export function removeChatFromCache(chatId: string, userId = CURRENT_USER_ID): void {
  const threads=readAllThreads(userId);
  if(!threads[chatId])return;
  delete threads[chatId];
  writeAllThreads(threads,userId);
}

export function formatTimeLabel(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'только что';
  if (minutes < 60) return `${minutes} мин назад`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ч назад`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'вчера';
  return `${days} дн. назад`;
}

/**
 * No pre-written conversations: every chat starts empty.
 * A thread is created only after a real mutual like or friendship.
 */
function createEmptyThread(currentUserId: string, companion: Pick<UserProfile, 'id'>): ChatThread {
  const chatId = buildChatId(currentUserId, companion.id);
  const now = Date.now();
  return {
    id: chatId,
    participantIds: [currentUserId, companion.id],
    companionId: companion.id,
    messages: [],
    lastMessageAt: now,
    createdAt: new Date(now).toISOString()
  };
}

/**
 * Returns one thread per mutual match OR mutual friend, creating them on first open.
 * Pass `category` to filter: 'matches' | 'friends'.
 */
export function loadChatThreads(
  currentUser: UserProfile,
  _allUsers: UserProfile[],
  category: 'matches' | 'friends' | 'trainings' | 'events' | 'trainers' = 'matches'
): ChatThread[] {
  const stored = readAllThreads(currentUser.id);
  let changed = false;

  if(category==='trainers')return Object.values(stored).filter(thread=>thread.trainerBookingApproved&&thread.participantIds.includes(currentUser.id)).map(thread=>({...thread,companionId:thread.participantIds.find(id=>id!==currentUser.id)||''})).sort((a,b)=>b.lastMessageAt-a.lastMessageAt);
  if(category==='trainings'||category==='events'){
    const kind=category==='trainings'?'training':'event';
    return Object.values(stored)
      .filter(thread=>thread.kind===kind&&thread.participantIds.includes(currentUser.id))
      .map(thread=>({...thread,messages:thread.messages.map(message=>({...message,createdAt:formatTimeLabel(message.timestamp)}))}))
      .sort((a,b)=>b.lastMessageAt-a.lastMessageAt);
  }

  const ids = category === 'friends'
    ? (currentUser.friendIds || [])
    : currentUser.matchIds;

  // A missing display profile must not erase a real relationship/conversation.
  const companionIds = [...new Set(Array.isArray(ids) ? ids : [])]
    .filter(id => typeof id === 'string' && id && id !== currentUser.id);
  const threads: ChatThread[] = companionIds.map(id => {
    const companion = {id};
    const chatId = buildChatId(currentUser.id, companion.id);
    const existing = stored[chatId];
    if (existing) {
      // keep relative time labels fresh
      existing.messages = existing.messages.map((m) => ({ ...m, createdAt: formatTimeLabel(m.timestamp) }));
      existing.companionId = companion.id;
      return existing;
    }
    const fresh = createEmptyThread(currentUser.id, companion);
    stored[chatId] = fresh;
    changed = true;
    return fresh;
  });

  if (changed) writeAllThreads(stored,currentUser.id);

  return threads.sort((a, b) => b.lastMessageAt - a.lastMessageAt);
}

/**
 * Realtime messages from Firestore. The callback receives only threads from
 * the selected Chats tab (Мэтчи or Друзья); Storage remains an offline cache.
 */
export function subscribeChatThreads(
  currentUser: UserProfile,
  category: 'matches' | 'friends' | 'trainings' | 'events' | 'trainers',
  onChange: (threads: ChatThread[]) => void,
  onAllChange?: (threads: ChatThread[]) => void
): Unsubscribe {
  const companionIds = new Set(
    category === 'friends' ? (currentUser.friendIds || []) : category === 'matches' ? currentUser.matchIds : []
  );

  return onSnapshot(
    query(collection(db, 'chats'), where('participantIds', 'array-contains', currentUser.id)),
    {includeMetadataChanges:true},
    (snapshot) => {
      if(!isCurrent(currentUser.id))return;
      const liveIds=snapshot.docs.map(chatDoc=>chatDoc.id);
      const removedIds=snapshot.docChanges().filter(change=>change.type==='removed').map(change=>change.doc.id);
      const previous=readAllThreads(currentUser.id);
      if(!snapshot.metadata.fromCache){const revoked=revokedGroups.get(currentUser.id)||new Set<string>();const live=new Set(liveIds);
        for(const [id,thread] of Object.entries(previous))if(isGroupChatThread(thread)&&!live.has(id))revoked.add(id);
        for(const id of removedIds)if(id.startsWith('training_')||id.startsWith('event_')||isGroupChatThread(previous[id]))revoked.add(id);
        for(const id of liveIds)revoked.delete(id);revokedGroups.set(currentUser.id,revoked);
      }
      const stored = pruneUnavailableGroupThreads(previous,{
        liveIds,
        removedIds,
        authoritative:snapshot.metadata.fromCache===false
      }) as Record<string,ChatThread>;
      snapshot.docs.forEach((chatDoc) => {
        const data = chatDoc.data() as ChatThread & { readAt?: Record<string, number> };
        const isGroup=data.kind==='training'||data.kind==='event';
        const companionId = isGroup ? '' : (data.participantIds.find((id) => id !== currentUser.id) || '');
        if (!isGroup && !companionId) return;
        const sourceMessages = data.recentMessages || data.messages || [];
        if(isRevokedChat(currentUser.id,chatDoc.id))return;
        const incoming={...data,id:chatDoc.id,companionId,messages:sourceMessages.map(message=>({...message,read:message.senderId===currentUser.id||message.timestamp<=Number(data.readAt?.[currentUser.id]||0),createdAt:formatTimeLabel(message.timestamp)}))} as ChatThread;
        stored[chatDoc.id]=mergeRealtimeChatThread(stored[chatDoc.id],incoming,currentUser.id);
      });
      writeAllThreads(stored,currentUser.id);

      const allThreads = Object.values(stored)
        .filter((thread) => thread.participantIds.includes(currentUser.id))
        .sort((a, b) => b.lastMessageAt - a.lastMessageAt);
      onAllChange?.(allThreads);
      onChange(category==='trainers' ? allThreads.filter(thread=>thread.trainerBookingApproved===true) : category==='trainings'
        ? allThreads.filter(thread=>thread.kind==='training')
        : category==='events'
          ? allThreads.filter(thread=>thread.kind==='event')
          : allThreads.filter((thread) => thread.kind!=='training' && thread.kind!=='event' && companionIds.has(thread.companionId)));
    },
    () => {
      // Offline cache remains active; no UI error needed.
    }
  );
}


export async function loadChatHistory(chatId: string, userId: string): Promise<ChatMessage[]> {
  const data=await callServer<{messages:ChatMessage[]}>('/api/sportbuddy-mutation',{action:'chat',operation:'history',chatId},userId);
  if(!isCurrent(userId)||isRevokedChat(userId,chatId))throw Error('Доступ к чату изменился');
  const threads=readAllThreads(userId);
  const cached=threads[chatId];
  const readAt=Number(cached?.readAt?.[userId]||0);
  const messages=(Array.isArray(data.messages)?data.messages:[]).map(message=>({
    ...message,
    read:message.senderId===userId||message.timestamp<=readAt,
    createdAt:formatTimeLabel(message.timestamp)
  })).sort((a,b)=>a.timestamp-b.timestamp).slice(-200);
  const merged=mergeChatHistoryResult(cached?.messages||[],messages,userId,readAt);
  if(cached){
    threads[chatId]={...cached,messages:merged};
    writeAllThreads(threads,userId);
  }
  return merged;
}

export async function ensureTrainingGroupChat(trainingId:string):Promise<{chatId:string;archived:boolean}>{
  return callServer('/api/sportbuddy-mutation',{action:'training',operation:'ensureGroupChat',trainingId});
}

export async function ensureEventGroupChat(eventId:string):Promise<{chatId:string}>{
  return callServer('/api/sportbuddy-mutation',{action:'event',operation:'ensureGroupChat',eventId});
}

export async function sendGroupMessage(chatId:string,text:string,replyToMessageId?:string):Promise<ChatMessage>{
  const uid=CURRENT_USER_ID;
  const result=await callServer<{message:ChatMessage;thread:ChatThread}>('/api/sportbuddy-mutation',{
    action:'chat',operation:'sendGroup',chatId,text,...(replyToMessageId?{replyToMessageId}:{})
  },uid);
  if(!isCurrent(uid)||isRevokedChat(uid,chatId))return result.message;
  const threads=readAllThreads(uid);
  if(!canApplyGroupResponse(threads[chatId],isRevokedChat(uid,chatId)))return result.message;
  threads[chatId]=mergeChatSendResult(threads[chatId],result.thread,result.message,uid);
  writeAllThreads(threads,uid);
  return result.message;
}

export const sendTrainingGroupMessage=sendGroupMessage;

export async function sendChatMessage(chatId: string, companionId: string, text: string, replyToMessageId?: string): Promise<ChatMessage> {
  const uid=CURRENT_USER_ID;
  const result = await callServer<{message:ChatMessage;thread:ChatThread}>('/api/sportbuddy-mutation', {
    action:'chat', chatId, companionId, text, ...(replyToMessageId?{replyToMessageId}:{})
  },uid);
  if(!isCurrent(uid))return result.message;
  const threads=readAllThreads(uid); threads[chatId]=mergeChatSendResult(threads[chatId],{...result.thread,companionId},result.message,uid); writeAllThreads(threads,uid); return result.message;
}

export async function setChatTyping(chatId:string, active:boolean):Promise<void>{
  await callServer('/api/sportbuddy-mutation',{action:'chat',operation:'typing',chatId,active});
}

export async function deleteChatMessage(chatId:string,messageId:string):Promise<ChatMessage>{
  const uid=CURRENT_USER_ID;
  const result=await callServer<{message:ChatMessage}>('/api/sportbuddy-mutation',{action:'chat',operation:'deleteMessage',chatId,messageId},uid);
  if(!isCurrent(uid)||isRevokedChat(uid,chatId))return result.message;
  const threads=readAllThreads(uid),thread=threads[chatId];
  if(thread){
    thread.messages=thread.messages.map(message=>message.id===messageId?result.message:message);
    if(thread.lastMessage?.id===messageId)thread.lastMessage=result.message;
    writeAllThreads(threads,uid);
  }
  return result.message;
}

export async function markThreadAsRead(chatId: string): Promise<void> {
  const uid = CURRENT_USER_ID;
  const thread = readAllThreads(uid)[chatId];
  if (!thread || !thread.participantIds.includes(uid)) return;
  const result = await callServer<{readAt:number;unreadCount:number;lastMessageAt:number}>('/api/sportbuddy-mutation', {
    action:'chat', operation:'read', chatId, throughTimestamp:thread.lastMessageAt
  },uid);
  if (!isCurrent(uid)||isRevokedChat(uid,chatId)) return;
  const threads=readAllThreads(uid), latest=threads[chatId];
  if (!latest) return;
  threads[chatId]=mergeChatReadResult(latest,uid,result);
  writeAllThreads(threads,uid);
}

export function countUnread(threads: ChatThread[]): number {
  return threads.reduce((sum, thread) => {
    const metadata = Number(thread.unreadCount?.[CURRENT_USER_ID]);
    if (Number.isFinite(metadata)) return sum + metadata;
    return sum + thread.messages.filter((m) => !m.deletedAt && !m.read && m.senderId !== CURRENT_USER_ID).length;
  }, 0);
}
