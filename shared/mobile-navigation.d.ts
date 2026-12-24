export const MOBILE_TABS: readonly ['discover', 'trainings', 'leisure', 'chats', 'feed', 'profile'];
export function swipeStep(dx: number, dy: number, elapsed: number): number;
export function createBackStack(): { add(close: () => void, priority?: number): () => void; hasLayers(): boolean; closeTop(): boolean };
export function isStageBackSwipe(startX:number,width:number,dx:number,dy:number,elapsed:number,nativeAndroid:boolean):boolean;
