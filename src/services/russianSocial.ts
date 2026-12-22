import {getDistrict} from '../../shared/districts.js';
import {uuid} from './russianSportId';
import {createRussianSessionTransport} from './russianSessionTransport';
import {FEED_RETENTION_DAYS,FEED_RETENTION_NOTICE,FEED_RETENTION_MS} from '../../shared/feed-retention.js';
export {FEED_RETENTION_DAYS,FEED_RETENTION_NOTICE};
import {FEED_PUBLICATION_CONSENT_VERSION} from '../../shared/feed-publication.js';
import {PUBLIC_CONSENT_GROUP_IDS,PUBLIC_DISSEMINATION_VERSION} from '../../shared/public-consent-policy.js';
import {object,string,identifier,boolean,number,count,timestamp,array,uniqueIds,safePhoto,invalidSocial,type RussianClientOptions} from './russianSocialValues';
export type MatchInvitation={targetUserId:string;version:string;status:'choice'|'pending'|'accepted'|'declined';kind:'training'|'leisure'|null;inviterId:string|null;place:{kind:'venue'|'destination'|'rink'|'event';id:string;city:'spb'|'khb';title:string;address:string;detail:string;suggestedBy:string}|null};
export type MatchInvitationAction={operation:'training'|'leisure'|'accept'|'decline'}|{operation:'place';kind:'venue'|'destination'|'rink'|'event';placeId:string;city:'spb'|'khb'};
function matchInvitation(v:unknown,uid:string):MatchInvitation{
 const r=object(v),targetUserId=identifier(r.targetUserId),version=uuid(r.version),status=r.status,kind=r.kind,inviterId=r.inviterId===null?null:identifier(r.inviterId);
 if(targetUserId===uid||status!=='choice'&&status!=='pending'&&status!=='accepted'&&status!=='declined'||kind!==null&&kind!=='training'&&kind!=='leisure'||inviterId!==null&&inviterId!==uid&&inviterId!==targetUserId)throw invalidSocial();
 if((kind===null)!==(inviterId===null)||status==='choice'&&kind!==null||(status==='pending'||status==='accepted')&&kind===null)throw invalidSocial();
 let place:MatchInvitation['place']=null;
 if(r.place!==null){const p=object(r.place);if(status!=='accepted'||(p.kind!=='venue'&&p.kind!=='destination'&&p.kind!=='rink'&&p.kind!=='event')||p.city!=='spb'&&p.city!=='khb'||kind==='training'&&p.kind!=='venue'||kind==='leisure'&&p.kind==='venue')throw invalidSocial();const id=string(p.id,180),suggestedBy=identifier(p.suggestedBy);if(!/^[A-Za-z0-9_:-]+$/.test(id)||suggestedBy!==uid&&suggestedBy!==targetUserId)throw invalidSocial();place={kind:p.kind,id,city:p.city,title:string(p.title,180),address:string(p.address,300,true),detail:string(p.detail??'',500,true),suggestedBy};}
 return {targetUserId,version,status,kind,inviterId,place};
}
export type MeetingAction={operation:'propose';id:string;version:string;targetUserId:string;startsAt:string}|{operation:'confirm'|'cancel'|'attend';id:string}|{operation:'report'|'respond'|'appeal';id:string;text:string};
export type ConfirmedMeeting={id:string;version:string;targetUserId:string;proposedBy:string;place:NonNullable<MatchInvitation['place']>;startsAt:string;status:'proposed'|'confirmed'|'cancelled'|'completed'|'reported';confirmedAt:string|null;cancelledAt:string|null;cancelledBy:string|null;attended:boolean;canConfirm:boolean;canCancel:boolean;canAttend:boolean;canReport:boolean;canRespond:boolean;canAppeal:boolean;report:{status:'new'|'reviewing'|'resolved'|'dismissed';accused:boolean;response:string;appeal:string;level:number|null;decision:string}|null};
function meetingRow(v:unknown,uid:string):ConfirmedMeeting{
 const r=object(v),id=uuid(r.id),version=uuid(r.version),targetUserId=identifier(r.targetUserId),proposedBy=identifier(r.proposedBy),status=r.status;
 if(targetUserId===uid||![uid,targetUserId].includes(proposedBy)||status!=='proposed'&&status!=='confirmed'&&status!=='cancelled'&&status!=='completed'&&status!=='reported')throw invalidSocial();
 const p=object(r.place),kind=p.kind,city=p.city,suggestedBy=identifier(p.suggestedBy),placeId=string(p.id,180);
 if(kind!=='venue'&&kind!=='destination'&&kind!=='rink'&&kind!=='event'||city!=='spb'&&city!=='khb'||![uid,targetUserId].includes(suggestedBy)||!/^[A-Za-z0-9_:-]+$/.test(placeId))throw invalidSocial();
 const cancelledBy=r.cancelledBy===null?null:identifier(r.cancelledBy);if(cancelledBy!==null&&![uid,targetUserId].includes(cancelledBy))throw invalidSocial();
 let report:ConfirmedMeeting['report']=null;
 if(r.report!==null){const x=object(r.report);if(x.status!=='new'&&x.status!=='reviewing'&&x.status!=='resolved'&&x.status!=='dismissed')throw invalidSocial();report={status:x.status,accused:boolean(x.accused),response:string(x.response,500,true),appeal:string(x.appeal,500,true),level:x.level===null?null:count(x.level),decision:string(x.decision??'',500,true)};}
 return {id,version,targetUserId,proposedBy,place:{id:placeId,kind,city,suggestedBy,title:string(p.title,180),address:string(p.address,300,true),detail:string(p.detail??'',500,true)},startsAt:timestamp(r.startsAt),status,confirmedAt:r.confirmedAt===null?null:timestamp(r.confirmedAt),cancelledAt:r.cancelledAt===null?null:timestamp(r.cancelledAt),cancelledBy,attended:boolean(r.attended),canConfirm:boolean(r.canConfirm),canCancel:boolean(r.canCancel),canAttend:boolean(r.canAttend),canReport:boolean(r.canReport),canRespond:boolean(r.canRespond),canAppeal:boolean(r.canAppeal),report};
}
export type MeetingReliability={count:number;blockedUntil:string|null};
export type ProfilePatch={bio?:string;sports?:string[];trainingLevel?:''|'beginner'|'amateur'|'advanced'|'pro';trainingTimes?:('morning'|'day'|'evening'|'weekend')[];activeLooking?:boolean;themeAccent?:string;themeSurface?:string;cityId?:'spb'|'khb';districtId?:string;birthDate?:string;hideBirthDate?:boolean;phone?:string;hidePhone?:boolean};
const editable=['bio','sports','trainingLevel','trainingTimes','activeLooking','themeAccent','themeSurface','cityId','districtId','birthDate','hideBirthDate','phone','hidePhone'] as const;
const groups=new Set<string>(PUBLIC_CONSENT_GROUP_IDS);
const stringArray=(v:unknown,max:number,len:number)=>array(v,max,x=>string(x,len));
const postId=(v:unknown)=>{const s=identifier(v,180);if(!/^post_[a-f0-9-]{36}$/.test(s))throw invalidSocial();return s;};
function profileFields(r:Record<string,unknown>){
 // Only expressly supported public data; never copy unknown properties.
 const out:Record<string,unknown>={};
 for(const [key,max] of Object.entries({name:180,bio:1000,trainingLevel:20,districtId:120,locationName:220,medalTier:40,lastSeenAt:64,lastGeoAt:64})){
  if(r[key]!=null)out[key]=string(r[key],max,true);
 }
 if(r.gender!=null){if(r.gender!=='male'&&r.gender!=='female')throw invalidSocial();out.gender=r.gender;}
 if(r.age!=null)out.age=number(r.age,18,100);
 if(r.avatar!=null)out.avatar=safePhoto(r.avatar);
 if(r.avatarAssetId!=null)out.avatarAssetId=uuid(r.avatarAssetId);
 if(r.portfolioAssetIds!=null){const ids=array(r.portfolioAssetIds,5,uuid);if(new Set(ids).size!==ids.length)throw invalidSocial();out.portfolioAssetIds=ids;}
 if(r.photoPortfolio!=null)out.photoPortfolio=array(r.photoPortfolio,5,safePhoto);
 if(r.sports!=null)out.sports=stringArray(r.sports,20,80);
 if(r.trainingTimes!=null)out.trainingTimes=stringArray(r.trainingTimes,4,20);
 for(const key of ['activeLooking','hasUsedGeolocation','isVerified'])if(r[key]!=null)out[key]=boolean(r[key]);
 if(r.rating!=null)out.rating=number(r.rating,0,5);
 for(const key of ['ratingCount','totalWorkouts','totalDailyMedals'])if(r[key]!=null)out[key]=count(r[key]);
 // Precise coordinates are intentionally not consumed in this client.
 return out;
}
function own(v:unknown,uid:string){
 const r=object(v);if(r.id!==uid)throw invalidSocial();
 const out=profileFields(r);
 for(const [key,max] of Object.entries({email:320,phone:40,birthDate:10,themeAccent:40,themeSurface:40,subscriptionPlan:40,provider:40})){
  if(r[key]!=null)out[key]=string(r[key],max,true);
 }
 for(const key of ['adultConfirmed','genderSet','hideBirthDate','hidePhone','hasRealPhoto','publicationEligible'])if(r[key]!=null)out[key]=boolean(r[key]);
 for(const key of ['premiumUntil','trialPremiumEndsAt','welcomeTrialGrantedAt','registeredAt'])if(r[key]!=null)out[key]=timestamp(r[key]);
 for(const key of ['friendIds','likedUserIds','matchIds'])if(r[key]!=null)out[key]=uniqueIds(r[key]);
 if(r.dailyMedalStreak!=null)out.dailyMedalStreak=count(r.dailyMedalStreak);
 if(r.cityId!=='spb'&&r.cityId!=='khb')throw invalidSocial();
 return {...out,id:uid,name:string(r.name,180),cityId:r.cityId as 'spb'|'khb',bio:typeof out.bio==='string'?out.bio:'',...(r.matchIds!=null?{matchIds:uniqueIds(r.matchIds)}:{}),...(r.likedUserIds!=null?{likedUserIds:uniqueIds(r.likedUserIds)}:{})};
}
function consent(v:unknown){
 const r=object(v),selected=stringArray(r.groups,7,30),active=boolean(r.active),version=string(r.version,100,true);
 if(selected.some(x=>!groups.has(x))||new Set(selected).size!==selected.length||active&&(version!==PUBLIC_DISSEMINATION_VERSION||!selected.length))throw invalidSocial();
 return {active,version,groups:selected,grantedAt:r.grantedAt===''?'':timestamp(r.grantedAt),revokedAt:r.revokedAt===''?'':timestamp(r.revokedAt)};
}
function comment(v:unknown,expected:string){
 const r=object(v);if(r.postId!==expected)throw invalidSocial();
 return {id:identifier(r.id,180),postId:expected,authorId:identifier(r.authorId),authorName:string(r.authorName,180),authorAvatar:safePhoto(r.authorAvatar),content:string(r.content,500),createdAt:timestamp(r.createdAt)};
}
function post(v:unknown,uid:string){
 const r=object(v);if(r.mediaAssetId&&r.mediaType!==undefined&&r.mediaType!=='image'&&r.mediaType!=='video')throw invalidSocial();
 const id=postId(r.id),summary=r.format==='summary',commentsCount=count(r.commentsCount),comments=summary?[]:array(r.comments,10000,x=>comment(x,id));
 if(r.format!==undefined&&!summary||!summary&&(comments.length!==commentsCount||new Set(comments.map(c=>c.id)).size!==comments.length))throw invalidSocial();
 const legacyLikes=summary?[]:uniqueIds(r.likes),likedByViewer=summary?boolean(r.likedByViewer):legacyLikes.includes(uid),likes=summary?(likedByViewer?[uid]:[]):legacyLikes,likesCount=summary?count(r.likesCount):likes.length;
 if(likedByViewer&&likesCount===0||summary&&(r.likes!==undefined||r.comments!==undefined))throw invalidSocial();
 return {id,authorId:identifier(r.authorId),authorName:string(r.authorName,180),authorAvatar:safePhoto(r.authorAvatar),authorPlan:string(r.authorPlan,40),sportTag:string(r.sportTag,120,true),content:string(r.content,2000,true),...(r.mediaAssetId?{mediaAssetId:uuid(r.mediaAssetId),mediaType:r.mediaType==='video'?'video' as const:'image' as const}:{}),createdAt:timestamp(r.createdAt),expiresAt:new Date(Date.parse(timestamp(r.createdAt))+FEED_RETENTION_MS).toISOString(),likes,likesCount,likedByViewer,comments,commentsCount,summary};
}
export function createRussianSocialClient(options:RussianClientOptions){
 const {uid,sessionId}=options,api=createRussianSessionTransport(options);
 const get=async(path:string,signal?:AbortSignal)=>object(await api.get(uid,sessionId,path,signal));
 const send=async(path:string,body:Record<string,unknown>,signal?:AbortSignal)=>object(await api.post(uid,sessionId,path,body,signal));
 const target=(v:string)=>{if(identifier(v)===uid)throw invalidSocial();return v;};
 const friends=(r:Record<string,unknown>)=>({friendIds:uniqueIds(r.friendIds),friendRequestsSent:uniqueIds(r.friendRequestsSent),friendRequestsReceived:uniqueIds(r.friendRequestsReceived)});
 const publication=(confirmed:boolean)=>{if(confirmed!==true)throw Error('Подтвердите публикацию данных.');return {publicConsentConfirmed:true,publicConsentVersion:FEED_PUBLICATION_CONSENT_VERSION};};
 return Object.freeze({
  async profile(signal?:AbortSignal){return own((await get('/profile/me',signal)).profile,uid);},
  async updateProfile(updates:ProfilePatch,signal?:AbortSignal){
   if(!updates||typeof updates!=='object'||Array.isArray(updates)||Object.keys(updates).some(k=>!editable.includes(k as typeof editable[number])))throw Error('Это поле нельзя изменить.');
   return own((await send('/profile/update',{updates},signal)).profile,uid);
  },
  async consent(signal?:AbortSignal){const r=await send('/profile/consent',{operation:'get'},signal);if(r.version!==PUBLIC_DISSEMINATION_VERSION)throw invalidSocial();return consent(r.consent);},
  async grantConsent(selected:string[],confirmed:boolean,signal?:AbortSignal){
   if(confirmed!==true||!Array.isArray(selected)||!selected.length||selected.some(x=>!groups.has(x))||new Set(selected).size!==selected.length)throw Error('Выберите категории и подтвердите согласие.');
   const r=await send('/profile/consent',{operation:'grant',confirmed:true,version:PUBLIC_DISSEMINATION_VERSION,groups:selected},signal),c=consent(r.consent);
   if(r.ok!==true||!c.active||c.groups.length!==selected.length||selected.some(x=>!c.groups.includes(x)))throw invalidSocial();return c;
  },
  async revokeConsent(signal?:AbortSignal){const r=await send('/profile/consent',{operation:'revoke'},signal),c=consent(r.consent);if(r.ok!==true||c.active)throw invalidSocial();return c;},
  async discover(city:'spb'|'khb',signal?:AbortSignal){
   if(city!=='spb'&&city!=='khb')throw invalidSocial();
   const r=await send('/profiles/discover',{city},signal);
   const profiles=array(r.profiles,100,v=>{const p=object(v),id=target(identifier(p.id));if(p.publicConsentVersion!==PUBLIC_DISSEMINATION_VERSION)throw invalidSocial();return {...profileFields(p),id,publicConsentVersion:PUBLIC_DISSEMINATION_VERSION};});
   if(new Set(profiles.map(x=>x.id)).size!==profiles.length)throw invalidSocial();return profiles;
  },
  async nearby(signal?:AbortSignal){
   const r=await send('/profiles/nearby',{},signal),districtId=r.districtId===null?null:string(r.districtId,120),hasMore=boolean(r.hasMore);
   if(districtId!==null&&!getDistrict(districtId))throw invalidSocial();
   const profiles=array(r.profiles,100,v=>{const p=object(v),id=target(identifier(p.id));if(!districtId||p.districtId!==districtId||p.publicConsentVersion!==PUBLIC_DISSEMINATION_VERSION||typeof p.name!=='string')throw invalidSocial();const fields=profileFields(p);delete fields.lastGeoAt;delete fields.hasUsedGeolocation;return {...fields,id,publicConsentVersion:PUBLIC_DISSEMINATION_VERSION};});
   if(new Set(profiles.map(x=>x.id)).size!==profiles.length||districtId===null&&hasMore)throw invalidSocial();
   return {districtId,profiles,hasMore};
  },
  async relatedProfiles(ids:string[],signal?:AbortSignal){
   const requested=uniqueIds(ids,100);requested.forEach(target);
   if(!requested.length)return [];
   const r=await send('/profiles/related',{ids:requested},signal);
   const profiles=array(r.profiles,100,v=>{const p=object(v),id=target(identifier(p.id));if(!requested.includes(id)||p.publicConsentVersion!==PUBLIC_DISSEMINATION_VERSION)throw invalidSocial();return {...profileFields(p),id,publicConsentVersion:PUBLIC_DISSEMINATION_VERSION};});
   if(new Set(profiles.map(x=>x.id)).size!==profiles.length)throw invalidSocial();return profiles;
  },
  async feed(cursor:string|null=null,signal?:AbortSignal){
   const r=await send('/feed/list',{cursor:cursor===null?null:postId(cursor),summary:true},signal),posts=array(r.posts,50,x=>post(x,uid)),nextCursor=r.nextCursor===null?null:postId(r.nextCursor);
   if(new Set(posts.map(p=>p.id)).size!==posts.length||nextCursor&&(nextCursor!==posts.at(-1)?.id||nextCursor===cursor))throw invalidSocial();if(r.retentionDays!==undefined&&r.retentionDays!==FEED_RETENTION_DAYS)throw invalidSocial();return {posts,nextCursor,retentionDays:FEED_RETENTION_DAYS,retentionNotice:FEED_RETENTION_NOTICE};
  },
  async feedComments(id:string,cursor:string|null=null,signal?:AbortSignal){
   const expected=postId(id),r=await send('/feed/comments',{postId:expected,cursor:cursor===null?null:identifier(cursor,180)},signal);
   const comments=array(r.comments,50,x=>comment(x,expected)),nextCursor=r.nextCursor===null?null:identifier(r.nextCursor,180);
   if(r.postId!==expected||new Set(comments.map(x=>x.id)).size!==comments.length||nextCursor&&(nextCursor!==comments.at(-1)?.id||nextCursor===cursor)||comments.some((x,i)=>i>0&&Date.parse(x.createdAt)>Date.parse(comments[i-1]!.createdAt)))throw invalidSocial();return {postId:expected,comments,nextCursor};
  },
  async createPost(content:string,sportTag:string,confirmed:boolean,signal?:AbortSignal){
   const r=await send('/feed/create',{content:string(content.trim(),2000),sportTag:string(sportTag.trim(),120,true),...publication(confirmed),summary:true},signal),p=post(r.post,uid);
   if(r.ok!==true||p.authorId!==uid)throw invalidSocial();return p;
  },
  async createImagePost(input:{content:string;sportTag:string;mediaAssetId:string;confirmed:boolean},signal?:AbortSignal){
   const r=await send('/feed/create',{content:string(input.content.trim(),2000,true),sportTag:string(input.sportTag.trim(),120,true),mediaAssetId:uuid(input.mediaAssetId),...publication(input.confirmed),summary:true},signal),p=post(r.post,uid);
   if(r.ok!==true||p.authorId!==uid||p.mediaAssetId!==input.mediaAssetId||p.mediaType!=='image')throw invalidSocial();return p;
  },
  async createVideoPost(input:{content:string;sportTag:string;mediaAssetId:string;confirmed:boolean},signal?:AbortSignal){
   const r=await send('/feed/create',{content:string(input.content.trim(),2000,true),sportTag:string(input.sportTag.trim(),120,true),mediaAssetId:uuid(input.mediaAssetId),...publication(input.confirmed),summary:true},signal),p=post(r.post,uid);
   if(r.ok!==true||p.authorId!==uid||p.mediaAssetId!==input.mediaAssetId||p.mediaType!=='video')throw invalidSocial();return p;
  },
  async toggleLike(id:string,signal?:AbortSignal){
   const r=await send('/feed/mutate',{operation:'like',postId:postId(id),summary:true},signal),p=post(r.post,uid),liked=boolean(r.liked);
   if(p.id!==id||p.likedByViewer!==liked)throw invalidSocial();return {post:p,liked};
  },
  async comment(id:string,content:string,confirmed:boolean,signal?:AbortSignal){
   const r=await send('/feed/mutate',{operation:'comment',postId:postId(id),content:string(content.trim(),500),...publication(confirmed),summary:true},signal),p=post(r.post,uid),c=comment(r.comment,id);
   if(p.id!==id||c.authorId!==uid||!p.summary&&!p.comments.some(x=>x.id===c.id))throw invalidSocial();return {post:p,comment:c};
  },
  async removePost(id:string,signal?:AbortSignal){const r=await send('/feed/mutate',{operation:'remove',postId:postId(id)},signal);if(r.ok!==true)throw invalidSocial();},
  async friends(signal?:AbortSignal){return friends(await get('/friends/list',signal));},
  async mutateFriend(operation:'send'|'accept'|'decline'|'cancel'|'remove',targetUserId:string,signal?:AbortSignal){
   if(!['send','accept','decline','cancel','remove'].includes(operation))throw invalidSocial();return friends(await send('/friends/mutate',{operation,targetUserId:target(targetUserId)},signal));
  },
  async meetings(signal?:AbortSignal){const r=await get('/matches/meetings',signal),items=array(r.meetings,100,v=>meetingRow(v,uid)),p=object(r.reliability);return {meetings:items,reliability:{count:count(p.count),blockedUntil:p.blockedUntil===null?null:timestamp(p.blockedUntil)} as MeetingReliability};},
  async meeting(action:MeetingAction,signal?:AbortSignal){const r=await send('/matches/meetings',action,signal),item=meetingRow(r.meeting,uid);if(item.id!==action.id)throw invalidSocial();return item;},
  async invitations(signal?:AbortSignal){const r=await get('/matches/invitations',signal),items=array(r.invitations,10000,v=>matchInvitation(v,uid));if(new Set(items.map(x=>x.targetUserId)).size!==items.length)throw invalidSocial();return items;},
  async invitation(id:string,version:string,action:MatchInvitationAction,signal?:AbortSignal){const r=await send('/matches/invitations',{targetUserId:target(id),version:uuid(version),...action},signal),item=matchInvitation(r.invitation,uid);if(item.targetUserId!==id||item.version!==version)throw invalidSocial();return item;},
  async matchState(signal?:AbortSignal){const r=await get('/matches/state',signal);return {likedUserIds:uniqueIds(r.likedUserIds),matchIds:uniqueIds(r.matchIds)};},
  async match(operation:'like'|'remove',targetUserId:string,signal?:AbortSignal){
   if(!['like','remove'].includes(operation))throw invalidSocial();
   const r=await send('/matches/mutate',{operation,targetUserId:target(targetUserId)},signal),likedUserIds=uniqueIds(r.likedUserIds),matchIds=uniqueIds(r.matchIds),isLiked=boolean(r.isLiked),isMatch=boolean(r.isMatch),isNewMatch=boolean(r.isNewMatch);
   if(isLiked!==likedUserIds.includes(targetUserId)||isMatch!==matchIds.includes(targetUserId)||isNewMatch&&!isMatch)throw invalidSocial();return {likedUserIds,matchIds,isLiked,isMatch,isNewMatch};
  }
 });
}
