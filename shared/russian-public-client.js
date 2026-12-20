import {devicePublicImagePath} from './russian-image-path.js';
// Replaces the private transport at build time. No private origin can match.
export const DEVICE_TEST_ORIGIN=null;
const origin='https://sportbuddy78.pro';
export function deviceApiUrl(path,connected=false){
 if(connected||typeof path!=='string'||!/^\/[a-zA-Z0-9/_:-]+$/.test(path)||path.includes('//'))throw Error('Некорректный маршрут.');
 return 'https://sportbuddy78.pro/api'+path;
}
export function devicePublicImage(path,connected=false){
 if(connected)throw Error('PRODUCTION_NETWORK_MISMATCH');
 return devicePublicImagePath(path)?origin+path:path;
}
