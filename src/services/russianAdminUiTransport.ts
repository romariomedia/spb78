import type {RussianTransport} from './russianSessionTransport';
/** Private stage only. No admin stage key is ever passed to the browser. */
export function createRussianAdminUiTransport():RussianTransport{
 return (path,init)=>{
  if(!/^\/[A-Za-z0-9_/-]{1,240}$/.test(path)||path.includes('//'))throw Error('Некорректный административный маршрут.');
  const headers=new Headers(init.headers);
  if(headers.has('x-sb78-admin-stage-key')||headers.has('x-sb78-stage-key'))throw Error('Недопустимый заголовок.');
  headers.set('X-SB78-Admin-UI','1');
  return fetch('/admin-stage-api'+path,{...init,headers,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
 };
}
