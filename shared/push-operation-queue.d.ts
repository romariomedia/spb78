export function createPushOperationQueue(): {
  readonly generation:number;
  invalidate():void;
  enqueue<T>(task:()=>Promise<T>):Promise<T>;
};
