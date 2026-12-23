import {Capacitor,registerPlugin} from '@capacitor/core';
import {allowedCheckoutUrl} from '../../shared/checkout-handoff.js';
const native=registerPlugin<{open(input:{url:string}):Promise<void>}>('SB78CheckoutBrowser');
export async function openCheckoutBrowser(url:string){
 if(!allowedCheckoutUrl(url))throw Error('Недопустимый адрес оплаты.');
 if(Capacitor.isNativePlatform()){
  if(Capacitor.getPlatform()!=='android')throw Error('Оплата доступна в веб-версии.');
  await native.open({url});return;
 }
 // Only invoked by an explicit second click on the prepared order.
 window.open(url,'_blank','noopener,noreferrer');
}
