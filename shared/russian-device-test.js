// Proposed dedicated private VPN hostname, not a deployed DNS record.
export const DEVICE_TEST_ORIGIN='https://device-test.sportbuddy78.pro';
export const DEVICE_WEBVIEW_ORIGIN='https://localhost';
export const DEVICE_TEST_PROXY_PORT=3015;
export const devicePublicImagePath=path=>typeof path==='string'&&(/^\/catalog-photos\/asset-[a-f0-9]{64}\.webp$/.test(path)||/^\/campaign-images\/[A-Za-z0-9_-]{1,180}\/[a-f0-9]{64}\.webp$/.test(path));
export function deviceApiUrl(path,connected=false){
 if(typeof path!=='string'||!/^\/[a-zA-Z0-9/_:-]+$/.test(path)||path.includes('//'))throw Error('Некорректный маршрут.');
 return (connected?DEVICE_TEST_ORIGIN:'')+'/stage-api'+path;
}
export function devicePublicImage(path,connected=false){
 return connected&&devicePublicImagePath(path)?DEVICE_TEST_ORIGIN+path:path;
}
