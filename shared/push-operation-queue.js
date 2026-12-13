/** Serializes ownership changes; invalidation is synchronous even while a registration awaits I/O. */
export function createPushOperationQueue(){
  let generation=0,tail=Promise.resolve();
  return {
    get generation(){return generation;},
    invalidate(){generation++;},
    enqueue(task){const result=tail.then(task,task);tail=result.catch(()=>{});return result;}
  };
}
