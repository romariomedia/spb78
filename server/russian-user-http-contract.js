const jsonPosts=new Set(['/business/applications','/checkout/start','/analytics/pulse','/referrals/code','/referrals/recheck','/referrals/apply','/business/ad-requests/create','/business/cards/save','/stories/create','/stories/remove','/auth/recover','/auth/reset','/auth/register','/auth/confirm','/auth/login','/auth/refresh','/auth/logout','/profile/update','/profile/consent','/feed/list','/feed/comments','/feed/create','/feed/mutate','/images/profile','/profiles/discover','/profiles/nearby','/profiles/related','/matches/mutate','/matches/invitations','/matches/meetings','/friends/mutate','/chats/direct/history','/chats/direct/send','/chats/direct/read','/chats/direct/remove','/chats/direct/typing','/chats/direct/typing-status','/complaints','/notifications/read','/notifications/settings','/notifications/devices/register','/notifications/devices/revoke','/trainings/list','/trainings/home','/trainings/create','/trainings/update','/trainings/membership','/trainings/checkin-challenge','/trainings/checkin','/trainings/complete','/trainings/cancel','/trainings/credit','/trainings/rate','/trainings/messages','/trainings/inbox','/trainings/read','/trainings/report','/trainings/send-message','/places/list','/city/catalog','/city/meetings/inbox','/city/meetings/archive','/city/meetings/list','/city/meetings/create','/city/meetings/attend','/city/meetings/membership','/city/meetings/cancel','/city/meetings/history','/city/meetings/read','/city/meetings/send','/city/meetings/report','/business/event','/sport-id/profile','/sport-id/claim','/sport-id/ascent/claim','/sport-id/redeem','/sport-id/verification/request','/sport-id/publication','/run/personal','/sport-id/trainers','/sport-id/trainer/save','/sport-id/trainer/submit','/sport-id/trainer/cancel','/sport-id/trainer/services','/sport-id/trainer/bookings/list','/sport-id/trainer/bookings/mutate','/sport-id/trainer/bookings/notifications/read','/rewards/partner-analytics','/rewards/redeem','/rewards/fulfillment','/rewards/usage','/rewards/box','/business/dashboard','/business/legal-profile','/business/contracts','/business/contracts/download']);
const jsonGets=new Set(['/business/applications','/presentation','/auth/offer','/referrals/state','/business/ad-requests','/business/cards','/stories/list','/partners/feed','/auth/me','/profile/me','/images/profile','/friends/list','/chats/direct/list','/notifications/list','/notifications/settings','/matches/state','/matches/invitations','/matches/meetings','/sport-id/state','/sport-id/rewards','/sport-id/verification/requests','/run/courses','/sport-id/trainer','/sport-id/trainer/bookings/notifications','/premium/state','/rewards/state','/rewards/promos','/business/state','/business/legal-profile','/trainings/weekly-credits']);
const unauth=new Set(['/presentation','/auth/offer','/auth/recover','/auth/reset','/auth/register','/auth/confirm','/auth/login','/auth/refresh']);
const read=/^\/(?:images|videos)\/read\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const partnerVideoUpload=/^\/business\/videos\/upload\/(?:venue|massage)\/[A-Za-z0-9_:-]{1,180}$/;
const campaignVideoRead=/^\/partners\/campaign-videos\/[A-Za-z0-9_-]{1,180}\/[a-f0-9]{64}$/;
const publishedPartnerVideo=/^\/places\/videos\/read\/(?:venue|massage)\/[A-Za-z0-9_:-]{1,180}\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const partnerVideoList=/^\/business\/videos\/list\/(?:venue|massage)\/[A-Za-z0-9_:-]{1,180}$/;
const partnerVideoPreview=/^\/business\/videos\/preview\/(?:venue|massage)\/[A-Za-z0-9_:-]{1,180}\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const partnerUpload=/^\/business\/photos\/upload\/(?:venue|massage)\/[A-Za-z0-9_:-]{1,180}$/;
const partnerPhotoList=/^\/business\/photos\/list\/(?:venue|massage)\/[A-Za-z0-9_:-]{1,180}$/;
const partnerPreview=/^\/business\/photos\/preview\/(?:venue|massage)\/[A-Za-z0-9_:-]{1,180}\/[a-f0-9]{64}$/;
export const uploads=/^\/images\/upload\/(?:avatar|portfolio|feed-image|story-image)$/;
export function allowedMethod(path,method){
 return method==='GET'&&(jsonGets.has(path)||read.test(path)||partnerPreview.test(path)||partnerPhotoList.test(path)||partnerVideoPreview.test(path)||partnerVideoList.test(path)||publishedPartnerVideo.test(path)||campaignVideoRead.test(path))||method==='POST'&&(jsonPosts.has(path)||path==='/videos/upload'||path==='/videos/story-upload'||partnerVideoUpload.test(path)||uploads.test(path)||partnerUpload.test(path)||path==='/sport-id/verification/evidence');
}
export const anonymousUserRoute=path=>unauth.has(path);
export function publicAssetUpstream(path){
 let m=/^\/catalog-photos\/asset-([a-f0-9]{64})\.webp$/.exec(path);
 if(m)return '/catalog/photos/'+m[1];
 m=/^\/campaign-images\/([A-Za-z0-9_-]{1,180})\/([a-f0-9]{64})\.webp$/.exec(path);
 return m?'/partners/campaign-images/'+m[1]+'/'+m[2]:null;
}
export function publicApiRoute(path,method){
 return allowedMethod(path,method)||method==='GET'&&( /^\/catalog\/photos\/[a-f0-9]{64}$/.test(path)||/^\/partners\/campaign-images\/[A-Za-z0-9_-]{1,180}\/[a-f0-9]{64}$/.test(path));
}
export function userBodyKind(path,method){
 if(method!=='POST')return null;
 if(path==='/videos/upload'||path==='/videos/story-upload'||partnerVideoUpload.test(path))return 'video';
 if(uploads.test(path)||partnerUpload.test(path)||path==='/sport-id/verification/evidence')return 'image';
 return path==='/run/personal'?'track':'json';
}
