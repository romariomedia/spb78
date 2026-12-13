export interface CachedChatLike {
  kind?: string;
}

export interface GroupChatPruneOptions {
  liveIds?: string[];
  removedIds?: string[];
  authoritative?: boolean;
}

export function isGroupChatThread(thread?: CachedChatLike): boolean;

export function pruneUnavailableGroupThreads<T extends CachedChatLike>(
  threads: Record<string,T>,
  options?: GroupChatPruneOptions
): Record<string,T>;

export function mergeChatReadResult<T extends {messages:any[];readAt?:Record<string,number>;unreadCount?:Record<string,number>;lastMessageAt:number}>(
  thread:T,uid:string,result:{readAt:number;unreadCount:number;lastMessageAt?:number}
):T;

export function mergeChatSendResult<T extends {messages:any[];lastMessageAt:number}>(
  cached:T|undefined,incoming:T,message:T['messages'][number],uid?:string
):T;
export function mergeChatHistoryResult<T extends {id:string;timestamp:number;senderId?:string;read?:boolean;deletedAt?:unknown}>(cached:T[],incoming:T[],uid?:string,readAt?:number):T[];
export function mergeRealtimeChatThread<T extends {messages:any[];lastMessageAt:number;readAt?:Record<string,number>;unreadCount?:Record<string,number>}>(cached:T|undefined,incoming:T,uid:string):T;
export function canApplyGroupResponse(cached:unknown,revoked:boolean):boolean;
