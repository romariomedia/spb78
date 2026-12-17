import type {RussianTransport} from '../services/russianSessionTransport';

// Device stage only: leave capacity for preflights, catalog assets and health
// checks. A queued aborted request must never reach the API. Never replay a
// request automatically: a lost response may follow a committed mutation.
export function limitDeviceTransport(send:RussianTransport,maximum=3,queueLimit=32):RussianTransport{
 if(!Number.isInteger(maximum)||maximum<1||!Number.isInteger(queueLimit)||queueLimit<1)throw Error('Invalid device transport limits');
 type Job={path:string;init:RequestInit;resolve:(r:Response)=>void;reject:(e:unknown)=>void;abort:()=>void};
 let active=0;
 const queue:Job[]=[];
 const cancelled=()=>new DOMException('Запрос отменён','AbortError');
 function drain(){
  while(active<maximum&&queue.length){
   const job=queue.shift()!;
   job.init.signal?.removeEventListener('abort',job.abort);
   if(job.init.signal?.aborted){job.reject(cancelled());continue;}
   active++;
   void Promise.resolve().then(()=>{
    if(job.init.signal?.aborted)throw cancelled();
    return send(job.path,job.init);
   }).then(job.resolve,job.reject).finally(()=>{active--;drain();});
  }
 }
 return (path,init)=>new Promise<Response>((resolve,reject)=>{
  if(init.signal?.aborted){reject(cancelled());return;}
  if(queue.length>=queueLimit){reject(Error('Много запросов. Обновите раздел немного позже.'));return;}
  const job:Job={path,init,resolve,reject,abort:()=>{
   const index=queue.indexOf(job);
   if(index>=0){queue.splice(index,1);init.signal?.removeEventListener('abort',job.abort);reject(cancelled());}
  }};
  queue.push(job);init.signal?.addEventListener('abort',job.abort,{once:true});drain();
 });
}
