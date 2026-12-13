export function isGroupChatThread(thread={}) {
  return thread?.kind === 'training' || thread?.kind === 'event';
}

/**
 * Removes group chats that the authenticated participant can no longer see.
 *
 * removedIds is used only for server-confirmed Firestore "removed" changes.
 * authoritative=true additionally reconciles stale localStorage entries against
 * a server-backed query snapshot. Direct chats are deliberately preserved:
 * relationship/profile refreshes must not erase real conversations.
 */
export function pruneUnavailableGroupThreads(
  threads={},
  {liveIds=[],removedIds=[],authoritative=false}={}
) {
  const next={...threads};
  const removed=new Set(removedIds);
  const live=new Set(liveIds);

  for(const [id,thread] of Object.entries(next)){
    if(!isGroupChatThread(thread))continue;
    if(authoritative&&(removed.has(id)||!live.has(id)))delete next[id];
  }
  return next;
}

/** Ignore counts from a response older than a realtime message or another read. */
export function mergeChatReadResult(thread,uid,result){
  const previous=Number(thread.readAt?.[uid]||0);
  const readAt=Math.max(previous,Number(result.readAt||0));
  const current=Number.isFinite(result.lastMessageAt)&&
    Number(thread.lastMessageAt||0)<=result.lastMessageAt&&previous<=Number(result.readAt||0);
  return {...thread,
    messages:thread.messages.map(message=>({...message,read:message.senderId===uid||message.timestamp<=readAt})),
    readAt:{...thread.readAt,[uid]:readAt},
    unreadCount:current?{...thread.unreadCount,[uid]:Math.max(0,Number(result.unreadCount||0))}:thread.unreadCount
  };
}

/** A delayed send response must not overwrite newer realtime metadata or tombstones. */
export function mergeChatSendResult(cached, incoming, message,uid){
  if(!cached)return incoming;
  if(uid)return mergeRealtimeChatThread(cached,{...incoming,messages:mergeChatHistoryResult(incoming.messages||incoming.recentMessages||[],[message],uid,Number(incoming.readAt?.[uid]||0))},uid);
  const newer=Number(cached.lastMessageAt||0)>=Number(incoming.lastMessageAt||0);
  const messages=new Map();
  for(const item of [...(incoming.messages||incoming.recentMessages||[]),message,...(cached.messages||[])]){
    if(!item?.id)continue;
    const previous=messages.get(item.id);
    if(!previous?.deletedAt||item.deletedAt)messages.set(item.id,item);
  }
  return {...(newer?incoming:cached),...(newer?cached:incoming),messages:[...messages.values()].sort((a,b)=>a.timestamp-b.timestamp).slice(-200)};
}

/** Merge delayed message pages without losing live messages, local read flags or deletion tombstones. */
export function mergeChatHistoryResult(cached=[],incoming=[],uid='',readAt=0){
 const messages=new Map();
 for(const item of [...cached,...incoming]){
  if(!item?.id)continue;const previous=messages.get(item.id);
  const chosen=previous?.deletedAt&&!item.deletedAt?previous:item;
  const read=(!!uid&&chosen.senderId===uid)||Number(chosen.timestamp)<=readAt||previous?.read===true||item.read===true;
  messages.set(item.id,read||uid||'read' in chosen?{...chosen,read:!!read}:chosen);
 }
 return [...messages.values()].sort((a,b)=>Number(a.timestamp)-Number(b.timestamp)||a.id.localeCompare(b.id)).slice(-200);
}
export function mergeRealtimeChatThread(cached,incoming,uid){
 if(!cached)return {...incoming,messages:mergeChatHistoryResult([],incoming.messages||[],uid,Number(incoming.readAt?.[uid]||0))};
 const readAt={...cached.readAt,...incoming.readAt};for(const id of Object.keys(cached.readAt||{}))readAt[id]=Math.max(Number(cached.readAt[id]||0),Number(readAt[id]||0));
 const cachedNewer=Number(cached.lastMessageAt||0)>Number(incoming.lastMessageAt||0),staleRead=Number(cached.readAt?.[uid]||0)>Number(incoming.readAt?.[uid]||0);
 const latest=cachedNewer?cached:incoming;
 const messages=mergeChatHistoryResult(cached.messages||[],incoming.messages||[],uid,Number(readAt[uid]||0));
 const last=messages.find(m=>m.id===latest.lastMessage?.id)||latest.lastMessage;
 return {...cached,...incoming,lastMessage:last,lastMessageAt:Math.max(Number(cached.lastMessageAt||0),Number(incoming.lastMessageAt||0)),readAt,
  unreadCount:cachedNewer||staleRead?{...incoming.unreadCount,[uid]:cached.unreadCount?.[uid]??incoming.unreadCount?.[uid]}:incoming.unreadCount,messages};
}
/** A realtime revocation cannot be undone by a late send response. */
export function canApplyGroupResponse(cached,revoked){return !revoked&&!!cached;}
