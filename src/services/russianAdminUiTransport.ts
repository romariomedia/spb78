import type {RussianTransport} from './russianSessionTransport';
/** Private stage only. No admin stage key is ever passed to the browser. */
export function createRussianAdminUiTransport(request:typeof fetch=fetch):RussianTransport{
 const maxActive=3,maxPending=32;
 let active=0;
 type Job={start:()=>void;cancel:()=>void};
 const queue:Job[]=[];
 const pump=()=>{while(active<maxActive&&queue.length){const job=queue.shift();job?.start();}};
 return (path,init)=>{
  if(!/^\/[A-Za-z0-9_/-]{1,240}$/.test(path)||path.includes('//'))return Promise.reject(Error('Некорректный административный маршрут.'));
  const headers=new Headers(init.headers);
  if(headers.has('x-sb78-admin-stage-key')||headers.has('x-sb78-stage-key'))return Promise.reject(Error('Недопустимый заголовок.'));
  headers.set('X-SB78-Admin-UI','1');
  const signal=init.signal,aborted=()=>new DOMException('Запрос отменён','AbortError');
  if(signal?.aborted)return Promise.reject(aborted());
  if(queue.length>=maxPending)return Promise.reject(Error('Очередь запросов заполнена. Повторите операцию.'));
  return new Promise<Response>((resolve,reject)=>{
   const job:Job={
    cancel:()=>{const index=queue.indexOf(job);if(index>=0){queue.splice(index,1);signal?.removeEventListener('abort',job.cancel);reject(aborted());}},
    start:()=>{signal?.removeEventListener('abort',job.cancel);if(signal?.aborted){reject(aborted());return;}active++;
     Promise.resolve().then(()=>request('/admin-stage-api'+path,{...init,headers,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})).then(resolve,reject).finally(()=>{active--;pump();});
    }
   };
   queue.push(job);signal?.addEventListener('abort',job.cancel,{once:true});pump();
  });
 };
}
