import test from 'node:test';
import assert from 'node:assert/strict';
import {createPushOperationQueue} from '../shared/push-operation-queue.js';

test('logout invalidates outstanding account registration and serializes cleanup before next account',async()=>{
 const operations=createPushOperationQueue(),log=[];
 let release;const delayed=new Promise(resolve=>{release=resolve;});
 const expected=operations.generation;
 const first=operations.enqueue(async()=>{log.push('old-register');await delayed;if(operations.generation!==expected)log.push('old-rollback');});
 await Promise.resolve();operations.invalidate();
 const cleanup=operations.enqueue(async()=>{log.push('logout');});
 const second=operations.enqueue(async()=>{log.push('new-register');});
 release();await Promise.all([first,cleanup,second]);
 assert.deepEqual(log,['old-register','old-rollback','logout','new-register']);
});
test('failed registration never blocks subsequent cleanup',async()=>{
 const operations=createPushOperationQueue();
 await assert.rejects(operations.enqueue(async()=>{throw Error('network');}));
 assert.equal(await operations.enqueue(async()=>42),42);
});
