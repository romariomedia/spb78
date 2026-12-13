import { withoutLegacyLoginAvatar } from '../server/avatar-policy.js';
import { eventStart } from '../shared/event-time.js';
import { publicProfile } from '../server/public-profile.js';
import { projectActivity } from '../server/public-activities.js';
import {publicFeedPost} from '../server/public-feed.js';
import { validateProfileInput } from '../server/profile-input.js';
import { validateDistrictId } from '../shared/districts.js';
import { enqueueNotification } from '../server/notification-policy.js';
import { isBetaActive, hasPremiumAccess } from '../shared/access-policy.js';
import { photoVerificationPatch } from '../server/profile-verification.js';
import { isValidCoords, protectedCoords } from '../shared/geo-privacy.js';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { createHash, randomUUID } from 'node:crypto';
import { readUserStatus } from '../server/user-status.js';
import { chooseCanonicalPersonName } from '../shared/identity-policy.js';
import {
  assertChatParticipants,assertChatRateLimit,assertChatRelationship,assertMessageDeleteAllowed,
  buildRecentMessages,nextChatTimestamp,nextUnreadCounts,replyPreview,sanitizeChatText,tombstoneMessage,unreadCountAfterTimestamp
} from '../server/chat-policy.js';

function init() {
  if (getApps().length) return;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT_KEY is not configured');
  initializeApp({ credential: cert(JSON.parse(raw)) });
}
const premiumActive = hasPremiumAccess;
function dayKey() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
function cleanArray(v) { return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; }
async function verifyCaller(req) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) throw Object.assign(new Error('Требуется авторизация'), { status: 401 });
  return getAuth().verifyIdToken(token);
}


async function bootstrapProfile(db, uid, incoming, claims = {}) {
  const ref = db.collection('users').doc(uid);
  const privateRef = db.collection('usersPrivate').doc(uid);
  const authUser = await getAuth().getUser(uid);
  const createdAt = authUser.metadata.creationTime ? new Date(authUser.metadata.creationTime) : new Date();
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const privateSnap = await tx.get(privateRef);
    const now = new Date();
    const trialEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    if (snap.exists) {
      const user = snap.data();
      const existingPremium = user.premiumUntil?.toDate ? user.premiumUntil.toDate().getTime() : Date.parse(String(user.premiumUntil || ''));
      const registeredAt = user.registeredAt?.toDate ? user.registeredAt.toDate().getTime() : Date.parse(String(user.registeredAt || ''));
      const freshWithin24h = Number.isFinite(registeredAt) && Math.abs(Date.now() - registeredAt) <= 24 * 60 * 60 * 1000 && Number(user.totalWorkouts || 0) === 0 && Number(user.totalDailyMedals || 0) === 0;
      if (!user.welcomeTrialGrantedAt && (!Number.isFinite(existingPremium) || existingPremium <= Date.now()) && freshWithin24h) {
        tx.update(ref, { subscriptionPlan:'premium', premiumUntil:Timestamp.fromDate(trialEnd), trialPremiumEndsAt:trialEnd.toISOString(), rewardPremiumEndsAt:trialEnd.toISOString(), welcomeTrialGrantedAt:now.toISOString() });
        return { created:false, premiumGranted:true, profile:{ id:uid, ...user, ...(privateSnap.exists ? privateSnap.data() : {}), subscriptionPlan:'premium', premiumUntil:trialEnd.toISOString(), trialPremiumEndsAt:trialEnd.toISOString(), rewardPremiumEndsAt:trialEnd.toISOString(), welcomeTrialGrantedAt:now.toISOString() } };
      }
      return { created:false, premiumGranted:false, profile:{ id:uid, ...user, ...(privateSnap.exists ? privateSnap.data() : {}) } };
    }
    const body = validateProfileInput(incoming ?? {});
    const gender = body.gender === 'female' ? 'female' : 'male';
    const cleanString=(v,max=500)=>String(v??'').trim().slice(0,max);
    const cleanArray=(v,max=20)=>Array.isArray(v)?v.filter(x=>typeof x==='string').map(x=>x.trim()).filter(Boolean).slice(0,max):[];
    const isVk = claims.vkVerified === true;
    // Точные координаты не храним: в публичный профиль идёт только защищённая точка.
    const startCoords = protectedCoords(Number(body.lat), Number(body.lng), uid) ?? { lat: 59.9386, lng: 30.3141 };
    const canonicalName = chooseCanonicalPersonName({
      currentName: '',
      firebaseName: authUser.displayName,
      candidateName: body.name,
      email: authUser.email || body.email || ''
    });
    const profile = {
      id:uid, name:canonicalName, age:Number.isFinite(Number(body.age))?Math.max(18,Math.min(100,Number(body.age))):25,
      gender, genderSet:body.genderSet===true, avatar:cleanString(body.avatar,2000), bio:cleanString(body.bio,1000), sports:cleanArray(body.sports,10),
      ...(body.districtId !== undefined ? {districtId:validateDistrictId(body.districtId)} : {}),
      locationName:cleanString(body.locationName,200)||'Санкт-Петербург', lat:startCoords.lat, lng:startCoords.lng,
      rating:0,ratingSum:0,ratingCount:0,totalWorkouts:0,totalDailyMedals:0,dailyMedalStreak:0,medalTier:'bronze',activeLooking:true,
      likedUserIds:[],matchIds:[],matchHistory:[],friendIds:[],friendRequestsSent:[],friendRequestsReceived:[],subscriptionPlan:'premium',
      premiumUntil:Timestamp.fromDate(trialEnd),trialPremiumEndsAt:trialEnd.toISOString(),rewardPremiumEndsAt:trialEnd.toISOString(),welcomeTrialGrantedAt:now.toISOString(),
      registeredAt:createdAt.toISOString(),claimedBoxTiers:[],rewardItems:[],photoPortfolio:[],redeemedPromoCodes:[],
      isVerified:isVk, hasRealPhoto:isVk || body.hasRealPhoto===true, verifiedAt:isVk?now.toISOString():undefined, provider:isVk?'vk':'email'
    };
    Object.keys(profile).forEach(k=>profile[k]===undefined&&delete profile[k]);
    // VK may have already persisted trusted provider data before bootstrap.
    // Preserve it and atomically merge instead of creating an existing document.
    const existingPrivate = privateSnap.exists ? privateSnap.data() || {} : {};
    const privateData = {
      ...existingPrivate, uid,
      email: String(authUser.email || existingPrivate.email || '').trim().toLowerCase() || undefined,
      phone: typeof body.phone === 'string' ? body.phone.trim() : existingPrivate.phone,
      birthDate: typeof body.birthDate === 'string' ? body.birthDate : existingPrivate.birthDate,
      hideBirthDate: typeof body.hideBirthDate === 'boolean' ? body.hideBirthDate : existingPrivate.hideBirthDate === true,
      hidePhone: typeof body.hidePhone === 'boolean' ? body.hidePhone : existingPrivate.hidePhone === true,
      deviceId: typeof body.deviceId === 'string' ? body.deviceId : existingPrivate.deviceId
    };
    Object.keys(privateData).forEach(k=>privateData[k]===undefined&&delete privateData[k]);
    tx.create(ref,profile); tx.set(privateRef,privateData,{merge:true});
    return {created:true,premiumGranted:true,profile:{...profile,...privateData,premiumUntil:trialEnd.toISOString()}};
  });
}

async function syncIdentity(db, uid, candidateName) {
  const ref=db.collection('users').doc(uid),privateRef=db.collection('usersPrivate').doc(uid);
  const authUser=await getAuth().getUser(uid);
  return db.runTransaction(async tx=>{
    const [snap,privateSnap]=await Promise.all([tx.get(ref),tx.get(privateRef)]);
    if(!snap.exists)return {profile:null,repaired:false};
    const user=snap.data()||{};
    const email=String(authUser.email||privateSnap.data()?.email||'').trim().toLowerCase();
    const canonicalName=chooseCanonicalPersonName({
      currentName:user.name,
      firebaseName:authUser.displayName,
      candidateName,
      email
    });
    const patch={};
    let repaired=false;
    if(canonicalName!==String(user.name||'')){
      patch.name=canonicalName;
      repaired=true;
      tx.update(ref,{name:canonicalName});
    }
    const privateData=privateSnap.exists?privateSnap.data()||{}:{};
    if(email && email!==String(privateData.email||'').trim().toLowerCase()){
      tx.set(privateRef,{uid,...privateData,email},{merge:true});
      repaired=true;
    }
    return {profile:{id:uid,...user,...patch,...privateData,...(email?{email}:{})},repaired};
  });
}

async function profileMutation(db, uid, updates) {
  updates = validateProfileInput(withoutLegacyLoginAvatar(updates));
  const publicAllowed = new Set(['age','gender','genderSet','bio','sports','districtId','locationName','lat','lng','activeLooking','avatar','photoPortfolio','legalAcceptedAt','themeAccent','themeSurface','hasUsedGeolocation','lastSeenAt','lastGeoAt']);
  const privateAllowed = new Set(['phone','hidePhone','birthDate','hideBirthDate','deviceId']);
  const pub={}, priv={};
  for (const [k,v] of Object.entries(updates||{})) { if(publicAllowed.has(k)) pub[k]=v; if(privateAllowed.has(k)) priv[k]=v; }
  if ('districtId' in pub) pub.districtId = validateDistrictId(pub.districtId);
  if ('lat' in pub || 'lng' in pub) {
    if (!isValidCoords(pub.lat, pub.lng)) {
      throw Object.assign(new Error('Некорректные координаты'), {status:400});
    }
    // Персистим только защищённую точку: точное местонахождение пользователя не хранится.
    const safeCoords = protectedCoords(pub.lat, pub.lng, uid);
    if (!safeCoords) throw Object.assign(new Error('Некорректные координаты'), {status:400});
    pub.lat = safeCoords.lat;
    pub.lng = safeCoords.lng;
    pub.lastGeoAt = Date.now();
    pub.lastSeenAt = Date.now();
    pub.hasUsedGeolocation = true;
  } else {
    delete pub.lastGeoAt;
    delete pub.hasUsedGeolocation;
  }
  if (pub.gender && !['male','female'].includes(pub.gender)) throw Object.assign(new Error('Некорректный пол'),{status:400});
  if (Object.keys(pub).length===0 && Object.keys(priv).length===0) return {profile:null};
  return db.runTransaction(async tx=>{
    const ref=db.collection('users').doc(uid), privateRef=db.collection('usersPrivate').doc(uid); const snap=await tx.get(ref), ps=await tx.get(privateRef);
    if(!snap.exists) throw Object.assign(new Error('Профиль не найден'),{status:404});
    const verifiedPatch = photoVerificationPatch({ ...snap.data(), ...pub });
    if (verifiedPatch.premiumUntil) verifiedPatch.premiumUntil = Timestamp.fromDate(new Date(verifiedPatch.premiumUntil));
    Object.assign(pub, verifiedPatch);
    if(Object.keys(pub).length) tx.update(ref,pub); if(Object.keys(priv).length) tx.set(privateRef,{uid,...(ps.exists?ps.data():{}),...priv},{merge:true});
    return {profile:{id:uid,...snap.data(),...pub,...(ps.exists?ps.data():{}),...priv}};
  });
}

async function friendMutation(db, uid, body) {
  const op=String(body.operation||''), target=String(body.targetUserId||''); if(!target||target===uid) throw Object.assign(new Error('Некорректный пользователь'),{status:400});
  const requestVersion = randomUUID();
  const meRef=db.collection('users').doc(uid), targetRef=db.collection('users').doc(target), reqRef=db.collection('friendRequests').doc(`${uid}__${target}`), reverseRef=db.collection('friendRequests').doc(`${target}__${uid}`), friendshipRef=db.collection('friendships').doc([uid,target].sort().join('__'));
  return db.runTransaction(async tx=>{
    const meS=await tx.get(meRef), tarS=await tx.get(targetRef), reqS=await tx.get(reqRef), revS=await tx.get(reverseRef), frS=await tx.get(friendshipRef);
    if(!meS.exists||!tarS.exists) throw Object.assign(new Error('Пользователь не найден'),{status:404});
    const me=meS.data(), tar=tarS.data(), friends=cleanArray(me.friendIds), sent=cleanArray(me.friendRequestsSent), received=cleanArray(me.friendRequestsReceived), targetFriends=cleanArray(tar.friendIds);
    const now=Date.now();
    if (['send','accept'].includes(op) && !premiumActive(me)) throw Object.assign(new Error('Добавление в друзья доступно с Premium'), {status:403});
    if (['send','accept'].includes(op) && (cleanArray(me.blockedUserIds).includes(target) || cleanArray(tar.blockedUserIds).includes(uid))) throw Object.assign(new Error('Добавление в друзья недоступно'), {status:403});
    if(op==='send'){
      if(frS.exists || (reqS.exists && reqS.data().status === 'pending')) return {friendIds:friends,friendRequestsSent:sent,friendRequestsReceived:received};
      if(revS.exists && revS.data().status==='pending'){
        const nf=[...new Set([...friends,target])], nt=[...new Set([...targetFriends,uid])];
        tx.update(meRef,{friendIds:nf,friendRequestsReceived:received.filter(x=>x!==target),friendRequestsSent:sent.filter(x=>x!==target)});
        tx.update(targetRef,{friendIds:nt,friendRequestsReceived:cleanArray(tar.friendRequestsReceived).filter(x=>x!==uid),friendRequestsSent:cleanArray(tar.friendRequestsSent).filter(x=>x!==uid)});
        enqueueNotification(tx,db,{id:`friend-accepted:${reverseRef.id}:${revS.data().requestVersion || revS.data().createdAt}`,actorId:uid,recipients:[target],category:'friends',kind:'friend_accepted',title:'Заявка принята',message:`${String(me.name || 'Спортсмен').slice(0,80)} принял(а) вашу заявку в друзья.`,link:'#profile-friends'});
      tx.update(reverseRef,{status:'accepted',updatedAt:now}); tx.create(friendshipRef,{participantIds:[uid,target],createdAt:now});
        return {friendIds:nf,friendRequestsSent:sent.filter(x=>x!==target),friendRequestsReceived:received.filter(x=>x!==target)};
      }
      enqueueNotification(tx,db,{id:`friend-request:${reqRef.id}:${requestVersion}`,entityId:reqRef.id,requestVersion,actorId:uid,recipients:[target],category:'friends',kind:'friend_request',title:'Новая заявка в друзья',message:`${String(me.name || 'Спортсмен').slice(0,80)} хочет добавить вас в друзья.`,link:'#profile-friends'});
      tx.set(reqRef,{id:reqRef.id,fromId:uid,toId:target,status:'pending',createdAt:now,requestVersion});
      const ns=[...new Set([...sent,target])]; tx.update(meRef,{friendRequestsSent:ns});
      const nr=[...new Set([...cleanArray(tar.friendRequestsReceived),uid])]; tx.update(targetRef,{friendRequestsReceived:nr});
      return {friendIds:friends,friendRequestsSent:ns,friendRequestsReceived:received};
    }
    if(op==='accept'){
      if (frS.exists) return {friendIds:friends,friendRequestsSent:sent,friendRequestsReceived:received};
      if(!revS.exists||revS.data().status!=='pending') throw Object.assign(new Error('Заявка не найдена'),{status:404});
      const nf=[...new Set([...friends,target])], nt=[...new Set([...targetFriends,uid])];
      enqueueNotification(tx,db,{id:`friend-accepted:${reverseRef.id}:${revS.data().requestVersion || revS.data().createdAt}`,actorId:uid,recipients:[target],category:'friends',kind:'friend_accepted',title:'Заявка принята',message:`${String(me.name || 'Спортсмен').slice(0,80)} принял(а) вашу заявку в друзья.`,link:'#profile-friends'});
      tx.update(reverseRef,{status:'accepted',updatedAt:now}); if(reqS.exists) tx.update(reqRef,{status:'accepted',updatedAt:now});
      tx.set(friendshipRef,{participantIds:[uid,target],createdAt:frS.exists?frS.data().createdAt:now},{merge:true});
      tx.update(meRef,{friendIds:nf,friendRequestsReceived:received.filter(x=>x!==target)}); tx.update(targetRef,{friendIds:nt,friendRequestsSent:cleanArray(tar.friendRequestsSent).filter(x=>x!==uid)});
      return {friendIds:nf,friendRequestsSent:sent,friendRequestsReceived:received.filter(x=>x!==target)};
    }
    if(op==='decline'||op==='cancel'){
      const r=op==='decline'?revS:reqS; if(r.exists) tx.update(r.ref,{status:'declined',updatedAt:now});
      if(op==='decline') { tx.update(meRef,{friendRequestsReceived:received.filter(x=>x!==target)}); tx.update(targetRef,{friendRequestsSent:cleanArray(tar.friendRequestsSent).filter(x=>x!==uid)}); } else { tx.update(meRef,{friendRequestsSent:sent.filter(x=>x!==target)}); tx.update(targetRef,{friendRequestsReceived:cleanArray(tar.friendRequestsReceived).filter(x=>x!==uid)}); }
      return {friendIds:friends,friendRequestsSent:op==='cancel'?sent.filter(x=>x!==target):sent,friendRequestsReceived:op==='decline'?received.filter(x=>x!==target):received};
    }
    if(op==='remove'){
      const nf=friends.filter(x=>x!==target), nt=targetFriends.filter(x=>x!==uid);
      if(reqS.exists) tx.delete(reqRef); if(revS.exists) tx.delete(reverseRef); if(frS.exists) tx.delete(friendshipRef);
      const ns=sent.filter(x=>x!==target), nr=received.filter(x=>x!==target);
      tx.update(meRef,{friendIds:nf,friendRequestsSent:ns,friendRequestsReceived:nr});
      tx.update(targetRef,{friendIds:nt,friendRequestsSent:cleanArray(tar.friendRequestsSent).filter(x=>x!==uid),friendRequestsReceived:cleanArray(tar.friendRequestsReceived).filter(x=>x!==uid)});
      return {friendIds:nf,friendRequestsSent:ns,friendRequestsReceived:nr};
    }
    throw Object.assign(new Error('Неизвестная операция друзей'),{status:400});
  });
}

async function eventMutation(db, uid, body) {
  const eventId=String(body.eventId||'');
  if(!eventId) throw Object.assign(new Error('Мероприятие не найдено'),{status:400});
  const ref=db.collection('events').doc(eventId),chatRef=db.collection('chats').doc(`event_${eventId}`);
  return db.runTransaction(async tx=>{
    const snap=await tx.get(ref), user=await tx.get(db.collection('users').doc(uid)), chatSnap=await tx.get(chatRef);
    if(!snap.exists || !user.exists) throw Object.assign(new Error('Мероприятие или профиль не найдены'),{status:404});
    const event={...snap.data(),id:eventId}, ids=cleanArray(event.participantIds);
    if(event.status!=='published'||event.adminHidden===true) throw Object.assign(new Error('Регистрация на мероприятие закрыта'),{status:409});
    if(body.operation==='ensureGroupChat'){
      if(!ids.includes(uid))throw Object.assign(new Error('Чат доступен только тем, кто идёт на событие'),{status:403});
      if(!chatSnap.exists){
        tx.create(chatRef,{
          id:`event_${eventId}`,kind:'event',eventId,
          eventTitle:String(event.title||'Спортивное событие').slice(0,120),
          eventSport:String(event.sport||'').slice(0,80),
          participantIds:ids,createdAt:new Date().toISOString(),readAt:{},
          unreadCount:Object.fromEntries(ids.map(id=>[id,0])),messageCount:0,recentMessages:[],messages:[]
        });
      }else tx.set(chatRef,{participantIds:ids},{merge:true});
      return {event,registered:true,chatId:`event_${eventId}`};
    }
    if(body.registered !== undefined && typeof body.registered !== 'boolean')
      throw Object.assign(new Error('Некорректный статус участия'),{status:400});
    if(typeof body.registered === 'boolean' && body.registered === ids.includes(uid))
      return {registered:body.registered,event,chatId:`event_${eventId}`};
    if(ids.includes(uid)) {
      const next=ids.filter(id=>id!==uid);tx.update(ref,{participantIds:next});
      if(chatSnap.exists)tx.set(chatRef,{participantIds:next},{merge:true});
      return {registered:false,event:{...event,participantIds:next},chatId:`event_${eventId}`};
    }
    const startsAt = eventStart(event);
    if (!Number.isFinite(startsAt)) throw Object.assign(new Error('Организатор ещё не указал точную дату события. Запись временно закрыта.'), {status:409});
    if (startsAt <= Date.now()) throw Object.assign(new Error('Событие уже началось. Новая запись закрыта.'), {status:409});
    const max=Number(event.participantsMax);
    if(!Number.isInteger(max)||max<1||ids.length>=max) throw Object.assign(new Error('Нет доступных мест'),{status:409});
    const next=[...ids,uid];tx.update(ref,{participantIds:next});
    const base=chatSnap.exists?chatSnap.data():{
      id:`event_${eventId}`,kind:'event',eventId,
      eventTitle:String(event.title||'Спортивное событие').slice(0,120),
      eventSport:String(event.sport||'').slice(0,80),
      participantIds:[],createdAt:new Date().toISOString(),readAt:{},unreadCount:{},
      messageCount:0,recentMessages:[],messages:[]
    };
    tx.set(chatRef,{
      ...base,participantIds:next,
      unreadCount:{...(base.unreadCount||{}),...Object.fromEntries(next.map(id=>[id,Number(base.unreadCount?.[id]||0)]))}
    },{merge:true});
    return {registered:true,event:{...event,participantIds:next},chatId:`event_${eventId}`};
  });
}

async function feedMutation(db, uid, body) {
  const postId=String(body.postId||''); const ref=db.collection('feed').doc(postId);
  if(!postId) throw Object.assign(new Error('Пост не найден'),{status:400});
  return db.runTransaction(async tx=>{const snap=await tx.get(ref);if(!snap.exists)throw Object.assign(new Error('Пост не найден'),{status:404});const post=snap.data();if(post.isHidden===true)throw Object.assign(new Error('Пост недоступен'),{status:404});const likes=cleanArray(post.likes), comments=Array.isArray(post.comments)?post.comments:[];
    if(body.operation==='like'){const liked=likes.includes(uid), next=liked?likes.filter(x=>x!==uid):[...likes,uid];tx.update(ref,{likes:next});return {liked:!liked,post:publicFeedPost(postId,{...post,likes:next})};}
    if(body.operation==='comment'){const content=String(body.content||'').trim().slice(0,500);if(content.length<1)throw Object.assign(new Error('Комментарий пуст'),{status:400});const user=(await tx.get(db.collection('users').doc(uid))).data()||{};const c={id:`c_${randomUUID()}`,postId,authorId:uid,authorName:String(user.name||'Спортсмен'),authorAvatar:String(user.avatar||''),content,createdAt:new Date().toISOString()};const next=[...comments,c];tx.update(ref,{comments:next,commentsCount:next.length});return {comment:c,post:publicFeedPost(postId,{...post,comments:next,commentsCount:next.length})};}
    throw Object.assign(new Error('Неизвестная операция ленты'),{status:400});
  });
}

const trainingChatId = trainingId => `training_${String(trainingId || '')}`;
const trainingChatBase = training => ({
  id: trainingChatId(training.id),
  kind: 'training',
  trainingId: String(training.id),
  trainingTitle: String(training.title || 'Тренировка').slice(0,120),
  trainingSport: String(training.sport || '').slice(0,80),
  organizerId: String(training.createdBy || ''),
  participantIds: cleanArray(training.participantIds),
  createdAt: String(training.createdAt || new Date().toISOString()),
  readAt: {},
  unreadCount: Object.fromEntries(cleanArray(training.participantIds).map(id => [id, 0])),
  messageCount: 0,
  recentMessages: [],
  messages: []
});

function isTrainingThread(thread) {
  return thread?.kind === 'training' && typeof thread.trainingId === 'string';
}
function isEventThread(thread) {
  return thread?.kind === 'event' && typeof thread.eventId === 'string';
}
function isGroupThread(thread) {
  return isTrainingThread(thread) || isEventThread(thread);
}

async function assertTrainingThreadActive(db, uid, thread) {
  if (!isTrainingThread(thread)) throw Object.assign(new Error('Некорректный групповой чат'), { status: 400 });
  if (!cleanArray(thread.participantIds).includes(uid)) throw Object.assign(new Error('Вы больше не участник этой группы'), { status: 403 });
  if (thread.archivedAt) throw Object.assign(new Error('Чат тренировки находится в архиве'), { status: 409, code: 'CHAT_ARCHIVED' });
  const trainingSnap = await db.collection('trainings').doc(String(thread.trainingId)).get();
  if (!trainingSnap.exists) throw Object.assign(new Error('Тренировка не найдена'), { status: 404 });
  const training = trainingSnap.data() || {};
  if (training.isCompleted) throw Object.assign(new Error('Чат тренировки находится в архиве'), { status: 409, code: 'CHAT_ARCHIVED' });
  if (!cleanArray(training.participantIds).includes(uid)) throw Object.assign(new Error('Вы больше не участник тренировки'), { status: 403 });
  return training;
}

async function assertEventThreadActive(db, uid, thread) {
  if (!isEventThread(thread)) throw Object.assign(new Error('Некорректный чат события'), { status: 400 });
  if (!cleanArray(thread.participantIds).includes(uid)) throw Object.assign(new Error('Вы больше не участник события'), { status: 403 });
  if (thread.archivedAt) throw Object.assign(new Error('Чат события находится в архиве'), { status: 409, code: 'CHAT_ARCHIVED' });
  const eventSnap=await db.collection('events').doc(String(thread.eventId)).get();
  if(!eventSnap.exists)throw Object.assign(new Error('Событие не найдено'),{status:404});
  const event=eventSnap.data()||{};
  if(event.status!=='published'||event.adminHidden===true)throw Object.assign(new Error('Чат события находится в архиве'),{status:409,code:'CHAT_ARCHIVED'});
  if(!cleanArray(event.participantIds).includes(uid))throw Object.assign(new Error('Вы больше не участник события'),{status:403});
  return event;
}

async function chatMutation(db, uid, body) {
  const chatId=String(body.chatId||'');
  if(!chatId || chatId.includes('/')) throw Object.assign(new Error('Некорректный чат'),{status:400});
  const chatRef=db.collection('chats').doc(chatId);

  if(body.operation==='history') {
    const snap=await chatRef.get();
    if(!snap.exists) return {messages:[]};
    const thread=snap.data()||{};
    if(!cleanArray(thread.participantIds).includes(uid)) throw Object.assign(new Error('Нет доступа к чату'),{status:403});
    if(isGroupThread(thread)){
      const entity=await db.collection(isTrainingThread(thread)?'trainings':'events').doc(String(isTrainingThread(thread)?thread.trainingId:thread.eventId)).get();
      if(!entity.exists||!cleanArray(entity.data()?.participantIds).includes(uid))throw Object.assign(new Error('Нет доступа к чату'),{status:403});
    }else{
      const otherId=cleanArray(thread.participantIds).find(id=>id!==uid);
      if(!otherId) throw Object.assign(new Error('Некорректный чат'),{status:400});
      const [meS,otherS]=await Promise.all([db.collection('users').doc(uid).get(),db.collection('users').doc(otherId).get()]);
      if(!meS.exists||!otherS.exists) throw Object.assign(new Error('Пользователь не найден'),{status:404});
      assertChatRelationship(meS.data()||{},otherS.data()||{},otherId,uid,thread);
    }
    let messages=Array.isArray(thread.recentMessages)?thread.recentMessages:(Array.isArray(thread.messages)?thread.messages:[]);
    if(Number(thread.messageStorageVersion||0)>=2){
      const history=await chatRef.collection('messages').orderBy('timestamp','desc').limit(200).get().catch(()=>null);
      if(history?.docs?.length)messages=history.docs.map(doc=>({id:doc.id,...doc.data()})).sort((a,b)=>Number(a.timestamp||0)-Number(b.timestamp||0));
    }
    return {messages:messages.slice(-200).map(message=>{
      const {moderationText,...safe}=message||{};
      return safe;
    })};
  }

  if(body.operation==='typing') {
    const snap=await chatRef.get();
    if(!snap.exists) return {typingAt:0};
    const thread=snap.data()||{},participants=cleanArray(thread.participantIds);
    if(!participants.includes(uid)) throw Object.assign(new Error('Нет доступа к чату'),{status:403});
    if(isTrainingThread(thread)){
      await assertTrainingThreadActive(db,uid,thread);
    } else if(isEventThread(thread)){
      await assertEventThreadActive(db,uid,thread);
    } else {
      const otherId=participants.find(id=>id!==uid);
      if(!otherId) throw Object.assign(new Error('Некорректный чат'),{status:400});
      const [meS,otherS]=await Promise.all([db.collection('users').doc(uid).get(),db.collection('users').doc(otherId).get()]);
      if(!meS.exists||!otherS.exists) throw Object.assign(new Error('Пользователь не найден'),{status:404});
      assertChatRelationship(meS.data()||{},otherS.data()||{},otherId,uid,thread);
    }
    const active=body.active===true,now=Date.now(),previous=Number(thread.typingAt?.[uid]||0);
    if(active && previous>0 && now-previous<1200)return {typingAt:previous};
    const typingAt=active?now:0;
    await chatRef.set({typingAt:{...(thread.typingAt||{}),[uid]:typingAt}},{merge:true});
    return {typingAt};
  }

  if(body.operation==='deleteMessage') {
    const messageId=String(body.messageId||'');
    if(!messageId||messageId.includes('/')) throw Object.assign(new Error('Некорректное сообщение'),{status:400});
    return db.runTransaction(async tx=>{
      const chatS=await tx.get(chatRef);
      if(!chatS.exists) throw Object.assign(new Error('Диалог не найден'),{status:404});
      const current=chatS.data()||{},participants=cleanArray(current.participantIds);
      if(!participants.includes(uid)) throw Object.assign(new Error('Нет доступа к чату'),{status:403});
      let otherId='';
      if(isGroupThread(current)){
        if(current.archivedAt) throw Object.assign(new Error('Архивный чат доступен только для чтения'),{status:409,code:'CHAT_ARCHIVED'});
      } else {
        otherId=participants.find(id=>id!==uid)||'';
        if(!otherId) throw Object.assign(new Error('Некорректный чат'),{status:400});
        const meS=await tx.get(db.collection('users').doc(uid)),otherS=await tx.get(db.collection('users').doc(otherId));
        if(!meS.exists||!otherS.exists) throw Object.assign(new Error('Пользователь не найден'),{status:404});
        assertChatRelationship(meS.data()||{},otherS.data()||{},otherId,uid,current);
      }
      const legacy=Array.isArray(current.recentMessages)?current.recentMessages:(Array.isArray(current.messages)?current.messages:[]);
      const messageRef=chatRef.collection('messages').doc(messageId);
      const stored=await tx.get(messageRef);
      const original=stored.exists?stored.data():legacy.find(item=>item?.id===messageId);
      if(!original) throw Object.assign(new Error('Сообщение не найдено'),{status:404});
      const now=Date.now();
      assertMessageDeleteAllowed(original,uid,now);
      if(Number(current.messageStorageVersion||0)<2){
        for(const oldMessage of legacy.slice(-60)){
          if(oldMessage?.id&&oldMessage?.senderId&&Number.isFinite(Number(oldMessage?.timestamp))){
            tx.set(chatRef.collection('messages').doc(String(oldMessage.id)),oldMessage,{merge:true});
          }
        }
      }
      const tombstone=tombstoneMessage(original,uid,now);
      tx.set(messageRef,{...tombstone,moderationText:String(original.text||'').slice(0,2000)},{merge:true});
      const replace=item=>item?.id===messageId?tombstone:item;
      const recentMessages=legacy.map(replace);
      const unreadCount=current.unreadCount&&typeof current.unreadCount==='object'
        ? {...current.unreadCount}
        : Object.fromEntries(participants.map(participantId=>[
            participantId,
            legacy.filter(item=>!item?.deletedAt&&item?.senderId!==participantId&&Number(item?.timestamp||0)>Number(current.readAt?.[participantId]||0)).length
          ]));
      const affectedRecipients=isGroupThread(current)?participants.filter(id=>id!==uid):[otherId];
      for(const recipientId of affectedRecipients){
        if(Number(current.readAt?.[recipientId]||0)<Number(original.timestamp||0)&&Number(unreadCount[recipientId]||0)>0){
          unreadCount[recipientId]=Math.max(0,Number(unreadCount[recipientId])-1);
        }
      }
      tx.update(chatRef,{
        messages:recentMessages,recentMessages,unreadCount,
        lastMessage:current.lastMessage?.id===messageId?tombstone:current.lastMessage
      });
      return {message:tombstone};
    });
  }

  if(body.operation==='read') {
    return db.runTransaction(async tx=>{
      const snap=await tx.get(chatRef);
      if(!snap.exists) return {readAt:0};
      const thread=snap.data()||{};
      if(!cleanArray(thread.participantIds).includes(uid)) throw Object.assign(new Error('Нет доступа к чату'),{status:403});
      const through=Number(body.throughTimestamp);
      if(!Number.isFinite(through)||through<0) throw Object.assign(new Error('Некорректная отметка прочтения'),{status:400});
      const readAt=Math.max(Number(thread.readAt?.[uid]||0),Math.min(through,Number(thread.lastMessageAt||0)));
      const unreadCount=await unreadCountAfterTimestamp(thread,uid,readAt,tx,chatRef);
      tx.update(chatRef,{
        readAt:{...(thread.readAt||{}),[uid]:readAt},
        unreadCount:{...(thread.unreadCount||{}),[uid]:unreadCount}
      });
      return {readAt,unreadCount,lastMessageAt:Number(thread.lastMessageAt||0)};
    });
  }

  if(body.operation==='sendTraining' || body.operation==='sendGroup') {
    const text=sanitizeChatText(body.text);
    return db.runTransaction(async tx=>{
      const chatS=await tx.get(chatRef);
      if(!chatS.exists) throw Object.assign(new Error('Групповой чат ещё не создан'),{status:404});
      const current=chatS.data()||{},participants=cleanArray(current.participantIds);
      if(!isGroupThread(current)) throw Object.assign(new Error('Некорректный групповой чат'),{status:400});
      if(!participants.includes(uid)) throw Object.assign(new Error('Вы не участник этой группы'),{status:403});
      if(current.archivedAt) throw Object.assign(new Error('Групповой чат находится в архиве'),{status:409,code:'CHAT_ARCHIVED'});
      let groupEntity;
      if(isTrainingThread(current)){
        const trainingS=await tx.get(db.collection('trainings').doc(String(current.trainingId)));
        if(!trainingS.exists) throw Object.assign(new Error('Тренировка не найдена'),{status:404});
        groupEntity=trainingS.data()||{};
        if(groupEntity.isCompleted) throw Object.assign(new Error('Чат тренировки находится в архиве'),{status:409,code:'CHAT_ARCHIVED'});
        if(!cleanArray(groupEntity.participantIds).includes(uid)) throw Object.assign(new Error('Вы больше не участник тренировки'),{status:403});
      }else{
        const eventS=await tx.get(db.collection('events').doc(String(current.eventId)));
        if(!eventS.exists) throw Object.assign(new Error('Событие не найдено'),{status:404});
        groupEntity=eventS.data()||{};
        if(groupEntity.status!=='published') throw Object.assign(new Error('Чат события находится в архиве'),{status:409,code:'CHAT_ARCHIVED'});
        if(!cleanArray(groupEntity.participantIds).includes(uid)) throw Object.assign(new Error('Вы больше не участник события'),{status:403});
      }
      const userS=await tx.get(db.collection('users').doc(uid));
      if(!userS.exists) throw Object.assign(new Error('Профиль не найден'),{status:404});
      if(!premiumActive(userS.data()||{})) throw Object.assign(new Error('Переписка доступна только Premium'),{status:403});

      const currentParticipants=cleanArray(groupEntity.participantIds);
      const now=Date.now();
      assertChatRateLimit(current,uid,now);
      const legacy=Array.isArray(current.recentMessages)?current.recentMessages:(Array.isArray(current.messages)?current.messages:[]);
      let replyTo;
      const replyMessageId=String(body.replyToMessageId||'');
      if(replyMessageId){
        if(replyMessageId.includes('/'))throw Object.assign(new Error('Некорректное сообщение для ответа'),{status:400});
        const replySnap=await tx.get(chatRef.collection('messages').doc(replyMessageId));
        const source=replySnap.exists?replySnap.data():legacy.find(item=>item?.id===replyMessageId);
        if(!source)throw Object.assign(new Error('Сообщение для ответа не найдено'),{status:404});
        replyTo=replyPreview(source);
      }
      const ts=nextChatTimestamp(current.lastMessageAt,now);
      const message={id:`msg_${randomUUID()}`,chatId,senderId:uid,text,timestamp:ts,createdAt:new Date(ts).toISOString(),read:false,...(replyTo?{replyTo}:{})};
      const messageRef=chatRef.collection('messages').doc(message.id);
      if(Number(current.messageStorageVersion||0)<2){
        for(const oldMessage of legacy.slice(-60)){
          if(oldMessage?.id&&oldMessage?.senderId&&Number.isFinite(Number(oldMessage?.timestamp))){
            tx.set(chatRef.collection('messages').doc(String(oldMessage.id)),oldMessage,{merge:true});
          }
        }
      }
      const baseUnread=current.unreadCount&&typeof current.unreadCount==='object'?{...current.unreadCount}:Object.fromEntries(currentParticipants.map(id=>[id,0]));
      for(const recipientId of currentParticipants){
        if(recipientId!==uid)baseUnread[recipientId]=Math.min(999,Number(baseUnread[recipientId]||0)+1);
      }
      baseUnread[uid]=Number(baseUnread[uid]||0);
      const recentMessages=buildRecentMessages(current,message);
      const thread={...current,participantIds:currentParticipants,messages:recentMessages,recentMessages,lastMessage:message,lastMessageAt:ts,
        messageCount:Number(current.messageCount||legacy.length)+1,messageStorageVersion:2,unreadCount:baseUnread,
        typingAt:{...(current.typingAt||{}),[uid]:0},lastSenderAt:{...(current.lastSenderAt||{}),[uid]:now}};
      const recipients=currentParticipants.filter(id=>id!==uid);
      if(recipients.length)enqueueNotification(tx,db,{id:message.id,actorId:uid,recipients,category:'messages',kind:'message',title:`Чат: ${String(groupEntity.title||'Группа SportBuddy78').slice(0,80)}`,message:isEventThread(current)?'Новое сообщение в группе события.':'Новое сообщение в группе тренировки.',link:'#chat='+encodeURIComponent(chatId)});
      tx.set(messageRef,message);tx.set(chatRef,thread,{merge:true});
      return {message,thread};
    });
  }

    if(body.operation && body.operation!=='send') throw Object.assign(new Error('Неизвестная операция чата'),{status:400});
  const companionId=String(body.companionId||'');
  assertChatParticipants({uid,companionId,chatId});
  const text=sanitizeChatText(body.text);

  return db.runTransaction(async tx=>{
    const meRef=db.collection('users').doc(uid),otherRef=db.collection('users').doc(companionId);
    const meS=await tx.get(meRef),otherS=await tx.get(otherRef),chatS=await tx.get(chatRef);
    if(!meS.exists||!otherS.exists) throw Object.assign(new Error('Пользователь не найден'),{status:404});
    const me=meS.data()||{},other=otherS.data()||{};
    if(!premiumActive(me)) throw Object.assign(new Error('Переписка доступна только Premium'),{status:403});
    assertChatRelationship(me,other,companionId,uid,chatS.exists?chatS.data():{});

    const current=chatS.exists?chatS.data():{
      id:chatId,participantIds:[uid,companionId],createdAt:new Date().toISOString(),
      readAt:{},unreadCount:{[uid]:0,[companionId]:0},messageCount:0,recentMessages:[]
    };
    const participants=cleanArray(current.participantIds);
    if(participants.length!==2||!participants.includes(uid)||!participants.includes(companionId)) {
      throw Object.assign(new Error('Нет доступа к чату'),{status:403});
    }

    const now=Date.now();
    assertChatRateLimit(current,uid,now);
    const legacy=Array.isArray(current.recentMessages)?current.recentMessages:(Array.isArray(current.messages)?current.messages:[]);
    let replyTo;
    const replyMessageId=String(body.replyToMessageId||'');
    if(replyMessageId){
      if(replyMessageId.includes('/'))throw Object.assign(new Error('Некорректное сообщение для ответа'),{status:400});
      const replyRef=chatRef.collection('messages').doc(replyMessageId);
      const replySnap=await tx.get(replyRef);
      const source=replySnap.exists?replySnap.data():legacy.find(item=>item?.id===replyMessageId);
      if(!source)throw Object.assign(new Error('Сообщение для ответа не найдено'),{status:404});
      replyTo=replyPreview(source);
    }
    const ts=nextChatTimestamp(current.lastMessageAt,now);
    const message={id:`msg_${randomUUID()}`,chatId,senderId:uid,text,timestamp:ts,createdAt:new Date(ts).toISOString(),read:false,...(replyTo?{replyTo}:{})};
    const messageRef=chatRef.collection('messages').doc(message.id);
    if(Number(current.messageStorageVersion||0)<2){
      for(const oldMessage of legacy.slice(-60)){
        if(oldMessage?.id&&oldMessage?.senderId&&Number.isFinite(Number(oldMessage?.timestamp))){
          tx.set(chatRef.collection('messages').doc(String(oldMessage.id)),oldMessage,{merge:true});
        }
      }
    }
    const baseUnread=current.unreadCount&&typeof current.unreadCount==='object'
      ? current.unreadCount
      : Object.fromEntries(participants.map(participantId=>[
          participantId,
          legacy.filter(item=>item?.senderId!==participantId&&Number(item?.timestamp||0)>Number(current.readAt?.[participantId]||0)).length
        ]));
    const recentMessages=buildRecentMessages(current,message);
    const unreadCount=nextUnreadCounts({...current,unreadCount:baseUnread},uid,companionId);
    const baseMessageCount=Number.isFinite(Number(current.messageCount))?Number(current.messageCount):legacy.length;
    const thread={
      ...current,id:chatId,participantIds:[uid,companionId],
      messages:recentMessages,recentMessages,
      lastMessage:message,lastMessageAt:ts,
      messageCount:baseMessageCount+1,
      messageStorageVersion:2,
      unreadCount,
      typingAt:{...(current.typingAt||{}),[uid]:0},
      lastSenderAt:{...(current.lastSenderAt||{}),[uid]:now}
    };
    enqueueNotification(tx,db,{id:message.id,actorId:uid,recipients:[companionId],category:'messages',kind:'message',title:'Новое сообщение',message:'Вам написали в SportBuddy78.',link:'#chat='+encodeURIComponent(chatId)});
    tx.set(messageRef,message);
    tx.set(chatRef,thread,{merge:true});
    return {message,thread};
  });
}

async function matchMutation(db, uid, targetUserId) {
  if (!targetUserId || targetUserId === uid) throw Object.assign(new Error('Некорректный пользователь'), { status: 400 });
  const configSnap = await db.collection('appConfig').doc('main').get().catch(() => null);
  const product = configSnap?.exists ? (configSnap.data()?.product || {}) : {};
  const freeMatchLimit = Number.isInteger(Number(product.freeMatches)) && Number(product.freeMatches) >= 0 && Number(product.freeMatches) <= 100 ? Number(product.freeMatches) : 5;
  const matchWindowDays = Number.isInteger(Number(product.matchWindowDays)) && Number(product.matchWindowDays) >= 1 && Number(product.matchWindowDays) <= 365 ? Number(product.matchWindowDays) : 7;
  const meRef = db.collection('users').doc(uid), targetRef = db.collection('users').doc(targetUserId);
  return db.runTransaction(async tx => {
    const meSnap = await tx.get(meRef); const targetSnap = await tx.get(targetRef);
    if (!meSnap.exists || !targetSnap.exists) throw Object.assign(new Error('Пользователь не найден'), { status: 404 });
    const me = meSnap.data(), target = targetSnap.data();
    const liked = cleanArray(me.likedUserIds), targetLiked = cleanArray(target.likedUserIds);
    const myMatches = cleanArray(me.matchIds), targetMatches = cleanArray(target.matchIds);
    const now = Date.now(), cutoff = now - matchWindowDays * 24 * 60 * 60 * 1000;
    const history = (Array.isArray(me.matchHistory) ? me.matchHistory : []).filter(x => x && typeof x.userId === 'string' && Number(x.at) > cutoff);
    const targetHistory = (Array.isArray(target.matchHistory) ? target.matchHistory : []).filter(x => x && typeof x.userId === 'string' && Number(x.at) > cutoff);
    if (liked.includes(targetUserId)) {
      const nextLiked = liked.filter(id => id !== targetUserId);
      tx.update(meRef, { likedUserIds: nextLiked, matchHistory: history });
      return { isLiked: false, isMatch: myMatches.includes(targetUserId), matchIds: myMatches, likedUserIds: nextLiked };
    }
    const mutual = targetLiked.includes(uid);
    if (mutual && !myMatches.includes(targetUserId) && !premiumActive(me) && history.length >= freeMatchLimit) {
      throw Object.assign(new Error(`Бесплатный тариф: максимум ${freeMatchLimit} совпадений за ${matchWindowDays} дней`), { status: 409, code: 'MATCH_LIMIT' });
    }
    if (mutual && !targetMatches.includes(uid) && !premiumActive(target) && targetHistory.length >= freeMatchLimit) {
      throw Object.assign(new Error(`У второго участника исчерпан лимит совпадений за ${matchWindowDays} дней`), { status: 409, code: 'MATCH_LIMIT' });
    }
    const nextLiked = [...liked, targetUserId];
    if (!mutual) {
      tx.update(meRef, { likedUserIds: nextLiked, matchHistory: history });
      return { isLiked: true, isMatch: false, matchIds: myMatches, likedUserIds: nextLiked };
    }
    const nextMyMatches = myMatches.includes(targetUserId) ? myMatches : [...myMatches, targetUserId];
    const nextTargetMatches = targetMatches.includes(uid) ? targetMatches : [...targetMatches, uid];
    const nextHistory = history.some(x => x.userId === targetUserId) ? history : [...history, { userId: targetUserId, at: now }];
    const nextTargetHistory = targetHistory.some(x => x.userId === uid) ? targetHistory : [...targetHistory, { userId: uid, at: now }];
    tx.update(meRef, { likedUserIds: nextLiked, matchIds: nextMyMatches, matchHistory: nextHistory });
    tx.update(targetRef, { matchIds: nextTargetMatches, matchHistory: nextTargetHistory });
    return { isLiked: true, isMatch: true, matchIds: nextMyMatches, likedUserIds: nextLiked };
  });
}

async function trainingMutation(db, uid, body) {
  if (body.operation === 'createTraining') {
    const userSnap = await db.collection('users').doc(uid).get();
    if (!userSnap.exists) throw Object.assign(new Error('Профиль не найден'), { status: 404 });
    const data = body.training || {}, max = Number(data.participantsMax);
    const participantGender = data.participantGender === undefined ? 'any' : data.participantGender;
    if (!['any','male','female'].includes(participantGender)) throw Object.assign(new Error('Некорректный фильтр пола участников'), { status: 400 });
    if (typeof data.title !== 'string' || data.title.trim().length < 2 || data.title.length > 120) throw Object.assign(new Error('Некорректное название тренировки'), { status: 400 });
    if (!Number.isInteger(max) || max < 2 || max > 100) throw Object.assign(new Error('Некорректный лимит участников'), { status: 400 });
    const requestId = body.requestId;
    if(requestId !== undefined && (typeof requestId!=='string'|| !/^[a-zA-Z0-9_-]{8,100}$/.test(requestId))) throw Object.assign(new Error('Некорректный идентификатор запроса'),{status:400});
    const id = requestId ? `tr_${createHash('sha256').update(uid+':'+requestId).digest('hex').slice(0,40)}` : `tr_${randomUUID()}`;
    const lat=Number(data.lat), lng=Number(data.lng), dateKey=String(data.dateKey || ''), time=String(data.time || '');
    if (typeof data.lat!=='number' || typeof data.lng!=='number' || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180) throw Object.assign(new Error('Некорректные координаты'),{status:400});
    const parsedDate = new Date(dateKey + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0,10)!==dateKey || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Object.assign(new Error('Некорректная дата или время тренировки'),{status:400});
    const venueId = typeof data.venueId === 'string' ? data.venueId.trim().slice(0,120) : '';
    const venueName = typeof data.venueName === 'string' ? data.venueName.trim().slice(0,160) : '';
    const venueRentalConfirmed = data.venueRentalConfirmed === true;
    if (venueId && !venueRentalConfirmed) throw Object.assign(new Error('Подтвердите условия посещения выбранной площадки'), { status: 400 });
    const districtId = data.districtId === undefined ? '' : validateDistrictId(data.districtId);
    const training = { id, districtId, participantGender, title:data.title.trim(), sport:String(data.sport || ''), dateKey, time,
      dateLabel:String(data.dateLabel || dateKey), locationName:String(data.locationName || ''), address:String(data.address || ''),
      lat, lng, level:['amateur','semi-pro','pro'].includes(data.level)?data.level:'amateur', participantsMax:max,
      description:String(data.description || '').slice(0,2000),
      ...(venueId ? { venueId, venueName: venueName || String(data.address || '').slice(0,160), venueRentalConfirmed:true } : {}),
      createdBy:uid, participantIds:[uid],
      isCompleted:false, checkedInUserIds:[], ratedParticipantIds:[], organizerRatedByParticipantIds:[], createdAt:new Date().toISOString() };
    const fingerprint=createHash('sha256').update(JSON.stringify({...training,id:undefined,createdAt:undefined})).digest('hex');
    const saved = await db.runTransaction(async tx=>{
      const ref=db.collection('trainings').doc(id),previous=await tx.get(ref);
      if(previous.exists){
        const value=previous.data();
        if(value.requestFingerprint!==fingerprint)throw Object.assign(new Error('Этот запрос уже использован для другой тренировки'),{status:409});
        return value;
      }
      const startsAt=Date.parse(`${dateKey}T${time}:00+03:00`);
      if(startsAt<=Date.now())throw Object.assign(new Error('Выберите будущее время тренировки (МСК)'),{status:400});
      const current=await tx.get(db.collection('users').doc(uid));
      if(!current.exists||current.data().isSuspended===true||!premiumActive(current.data()))throw Object.assign(new Error('Создание тренировки недоступно'),{status:403});
      const value={...training,requestFingerprint:fingerprint};
      tx.create(ref,value);
      tx.create(db.collection('chats').doc(trainingChatId(id)),trainingChatBase(training));
      enqueueNotification(tx,db,{id:`training-new:${id}`,actorId:uid,broadcast:true,category:'trainings',kind:'training_new',entityId:id,title:training.sport==='Походы'?'Новый поход рядом':'Новая тренировка рядом',message:training.title,link:'#training='+encodeURIComponent(id)});
      return value;
    });
    return { training:saved };
  }
  if(body.operation==='ensureGroupChat'){
    const trainingId=String(body.trainingId||'');
    if(!trainingId)throw Object.assign(new Error('Не указана тренировка'),{status:400});
    const trainingRef=db.collection('trainings').doc(trainingId),chatRef=db.collection('chats').doc(trainingChatId(trainingId));
    return db.runTransaction(async tx=>{
      const trainingS=await tx.get(trainingRef),chatS=await tx.get(chatRef);
      if(!trainingS.exists)throw Object.assign(new Error('Тренировка не найдена'),{status:404});
      const training=trainingS.data()||{},participants=cleanArray(training.participantIds);
      if(!participants.includes(uid))throw Object.assign(new Error('Чат доступен только участникам тренировки'),{status:403});
      const base=trainingChatBase({...training,id:trainingId});
      if(chatS.exists){
        const current=chatS.data()||{};
        tx.set(chatRef,{...base,...current,participantIds:participants,
          ...(training.isCompleted?{archivedAt:current.archivedAt||training.completedAt||new Date().toISOString()}:{})},{merge:true});
      }else{
        tx.create(chatRef,{...base,...(training.isCompleted?{archivedAt:training.completedAt||new Date().toISOString()}:{})});
      }
      return {chatId:chatRef.id,archived:training.isCompleted===true};
    });
  }

    if (!['toggleJoinTraining','setTrainingMembership'].includes(body.operation)) throw Object.assign(new Error('Неизвестная операция тренировки'),{status:400});
  if(body.operation==='setTrainingMembership' && typeof body.joined!=='boolean')throw Object.assign(new Error('Укажите действие записи'),{status:400});
  const trainingId = String(body.trainingId || '');
  if (!trainingId) throw Object.assign(new Error('Не указана тренировка'), { status: 400 });
  const ref = db.collection('trainings').doc(trainingId);
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw Object.assign(new Error('Тренировка не найдена'), { status: 404 });
    const t = snap.data(), participants = cleanArray(t.participantIds), joined = participants.includes(uid);
    const groupRef=db.collection('chats').doc(trainingChatId(trainingId));
    const groupSnap=await tx.get(groupRef);
    if(body.operation==='setTrainingMembership' && body.joined===joined)return {joined,participantIds:participants};
    if (t.isCompleted || t.officialStatus==='completed') throw Object.assign(new Error('Тренировка уже завершена'),{status:409});
    if (t.cancelledAt || t.officialStatus==='cancelled') throw Object.assign(new Error('Тренировка отменена'),{status:409});
    if (joined) {
      if (t.createdBy === uid) throw Object.assign(new Error('Организатор не может выйти из собственной тренировки'), { status: 409 });
      const next = participants.filter(id => id !== uid);
      tx.update(ref,{participantIds:next});
      if(groupSnap.exists)tx.update(groupRef,{participantIds:next,updatedAt:new Date().toISOString()});
      return {joined:false,participantIds:next};
    }
    const dateKey=String(t.dateKey||''), time=String(t.time||'');
    const parsedDate=new Date(`${dateKey}T00:00:00Z`);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)||!Number.isFinite(parsedDate.getTime())||parsedDate.toISOString().slice(0,10)!==dateKey||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Object.assign(new Error('Некорректная дата или время тренировки'),{status:409});
    const startsAt=Date.parse(`${dateKey}T${time}:00+03:00`);
    if(!Number.isFinite(startsAt)||startsAt<=Date.now())throw Object.assign(new Error('Запись на начавшуюся тренировку закрыта'),{status:409});
    const userSnap=await tx.get(db.collection('users').doc(uid));
    const user=userSnap.exists?userSnap.data():null;
    let owner=null;
    if(t.isOfficial!==true){
      const ownerSnap=await tx.get(db.collection('users').doc(t.createdBy));
      owner=ownerSnap.exists?ownerSnap.data():null;
    }
    if(!user||user.isSuspended===true)throw Object.assign(new Error('Запись на тренировку недоступна'),{status:403});
    if(t.isOfficial===true){
      if(t.officialStatus!=='published')throw Object.assign(new Error('Запись на эту официальную тренировку закрыта'),{status:409});
    }else if(!owner||owner.isSuspended===true||cleanArray(user.blockedUserIds).includes(t.createdBy)||cleanArray(owner.blockedUserIds).includes(uid)){
      throw Object.assign(new Error('Запись на тренировку недоступна'),{status:403});
    }
    if (t.participantGender && t.participantGender !== 'any') {
      if (!user?.gender || user.genderSet === false) throw Object.assign(new Error('Укажите пол в профиле для записи'), { status: 403 });
      if (user.gender !== t.participantGender) throw Object.assign(new Error(t.participantGender === 'female' ? 'На эту тренировку могут записаться только женщины' : 'На эту тренировку могут записаться только мужчины'), { status: 403 });
    }
    const max=Number(t.participantsMax);
    if (!Number.isInteger(max)||max<1||participants.length>=max) throw Object.assign(new Error('Все места уже заняты'), { status: 409 });
    const next = [...participants, uid];
    if(t.isOfficial!==true)enqueueNotification(tx,db,{id:`training-join:${trainingId}:${uid}:${randomUUID()}`,actorId:uid,recipients:[t.createdBy],category:'trainings',kind:'training_join',title:'Новый участник тренировки',message:String(t.title||'К вашей тренировке присоединились.'),link:'#training='+encodeURIComponent(trainingId)});
    tx.update(ref,{participantIds:next});
    if(groupSnap.exists)tx.set(groupRef,{...groupSnap.data(),participantIds:next,updatedAt:new Date().toISOString()},{merge:true});
    else tx.create(groupRef,{...trainingChatBase({...t,id:trainingId,participantIds:next}),participantIds:next});
    return {joined:true,participantIds:next};
  });
}

async function workoutCredit(db, uid, body) {
  const trainingId = String(body.trainingId || ''), source = body.source === 'organizer-completion' ? 'organizer-completion' : 'participant-completion';
  const userRef = db.collection('users').doc(uid), trainingRef = db.collection('trainings').doc(trainingId), creditRef = db.collection('workoutCredits').doc(`${uid}_${dayKey()}`);
  return db.runTransaction(async tx => {
    const userSnap = await tx.get(userRef), trainingSnap = await tx.get(trainingRef), creditSnap = await tx.get(creditRef);
    if (!userSnap.exists || !trainingSnap.exists) throw Object.assign(new Error('Данные тренировки не найдены'), { status: 404 });
    if (creditSnap.exists) throw Object.assign(new Error('Сегодня тренировка уже засчитана'), { status: 409, code: 'ALREADY_CREDITED' });
    const user = userSnap.data(), training = trainingSnap.data();
    const dateKey = String(training.dateKey || '');
    if (dateKey !== dayKey()) throw Object.assign(new Error('Тренировка не относится к сегодняшнему дню'), { status: 409 });
    if (training.isCompleted !== true) throw Object.assign(new Error('Тренировка ещё не завершена'), { status: 409 });
    if (source === 'organizer-completion' && training.createdBy !== uid) throw Object.assign(new Error('Только организатор может получить это начисление'), { status: 403 });
    if (source === 'participant-completion') {
      if (!cleanArray(training.participantIds).includes(uid) || training.createdBy === uid) throw Object.assign(new Error('Вы не являетесь участником этой тренировки'), { status: 403 });
      const checkinSnap = await db.collection('checkins').where('trainingId', '==', trainingId).where('userId', '==', uid).limit(1).get();
      if (checkinSnap.empty || checkinSnap.docs[0].data().verified !== true) throw Object.assign(new Error('Сначала подтвердите присутствие на тренировке'), { status: 403 });
    }
    const total = Number(user.totalWorkouts || 0) + 1;
    const credit = { id: creditRef.id, userId: uid, dayKey: dayKey(), timestamp: Date.now(), source, trainingId, trainingTitle: String(training.title || ''), sport: String(training.sport || '') };
    const mp = user.medalProgress ? { ...user.medalProgress, cycleWorkouts: Number(user.medalProgress.cycleWorkouts || 0) + 1, lastWorkoutDayKey: dayKey(), hasWorkoutEver: true } : null;
    tx.create(creditRef, credit); tx.update(userRef, { totalWorkouts: total, ...(mp ? { medalProgress: mp } : {}) });
    return { total, credit };
  });
}

async function dailyMedal(db, uid) {
  const ref = db.collection('users').doc(uid);
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref); if (!snap.exists) throw Object.assign(new Error('Профиль не найден'), { status: 404 });
    const user = snap.data(), today = dayKey();
    const p = user.medalProgress || { tier: 'bronze', cycleDays: 0, cycleWorkouts: 0, totals: { bronze: 0, silver: 0, gold: 0 }, cyclesCompleted: { bronze: 0, silver: 0, gold: 0 }, lastClaimDayKey: null, lastClaimTimestamp: null, hasWorkoutEver: Number(user.totalWorkouts || 0) > 0 };
    if (p.lastClaimDayKey === today) return { progress:p, medals:Object.values(p.totals).reduce((a,b)=>a+Number(b || 0),0), streak:p.cycleDays, rewardGiven:false, promoted:false, newTier:p.tier, promo:null };
    const yesterday = new Date(Date.parse(today + 'T00:00:00Z') - 86400000).toISOString().slice(0,10);
    const base = !p.lastClaimDayKey || p.lastClaimDayKey === yesterday ? { ...p } : { ...p, cycleDays: 0, cycleWorkouts: p.lastWorkoutDayKey === today ? 1 : 0 };
    const tierEarned = base.tier;
    const cfgs = { bronze: { days: 7, workouts: 0, rewardDays: 5 }, silver: { days: 7, workouts: 3, rewardDays: 7 }, gold: { days: 7, workouts: 5, rewardDays: 30 } };
    const cfg = cfgs[base.tier] || cfgs.bronze;
    const next = { ...base, cycleDays: Number(base.cycleDays || 0) + 1, lastClaimDayKey: today, lastClaimTimestamp: Date.now(), totals: { ...base.totals, [base.tier]: Number(base.totals?.[base.tier] || 0) + 1 }, hasWorkoutEver: base.hasWorkoutEver || Number(user.totalWorkouts || 0) > 0 };
    let promoted = false, newTier = next.tier, promo = null;
    if (next.cycleDays >= cfg.days && next.cycleWorkouts >= cfg.workouts) {
      next.cyclesCompleted = { ...next.cyclesCompleted, [next.tier]: Number(next.cyclesCompleted?.[next.tier] || 0) + 1 };
      if (next.tier === 'bronze' && next.hasWorkoutEver) { newTier = 'silver'; promoted = true; } else if (next.tier === 'silver') { newTier = 'gold'; promoted = true; }
      const code = `SB-${randomUUID().replace(/-/g,'').slice(0,16).toUpperCase()}`;
      promo = { code, days: cfg.rewardDays, source: 'streak', title: `Цикл «${next.tier}» — ${cfg.days} дней подряд`, createdAt: new Date().toISOString(), ownerId: uid };
      tx.create(db.collection('promoCodes').doc(code), promo); next.tier = newTier; next.cycleDays = 0; next.cycleWorkouts = 0;
    }
    const totalMedals = Object.values(next.totals).reduce((a,b) => a + Number(b || 0), 0);
    tx.update(ref, { medalProgress: next, totalDailyMedals: totalMedals, dailyMedalStreak: next.cycleDays, medalTier: next.tier, lastClaimedDate: today, lastLoginTimestamp: Date.now() });
    return { medals: totalMedals, streak: next.cycleDays, rewardGiven: true, progress: next, tierEarned, promoted, newTier, promo };
  });
}

async function checkinMutation(db, uid, body) {
  const trainingId=String(body.trainingId||''), lat=body.lat, lng=body.lng; if(!trainingId||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)throw Object.assign(new Error('Некорректные координаты'),{status:400});
  const trainingRef=db.collection('trainings').doc(trainingId),checkRef=db.collection('checkins').doc(`chk_${trainingId}_${uid}`);
  return db.runTransaction(async tx=>{const tSnap=await tx.get(trainingRef),cSnap=await tx.get(checkRef);if(!tSnap.exists)throw Object.assign(new Error('Тренировка не найдена'),{status:404});if(cSnap.exists)throw Object.assign(new Error('Вы уже отметились на этой тренировке'),{status:409});const t=tSnap.data();if(t.isCompleted)throw Object.assign(new Error('Тренировка уже завершена — отметка недоступна'),{status:409});if(String(t.dateKey||'')!==dayKey())throw Object.assign(new Error('Отметиться можно только в календарный день тренировки'),{status:409});if(uid!==t.createdBy&&!cleanArray(t.participantIds).includes(uid))throw Object.assign(new Error('Отметка доступна только записанным участникам и организатору'),{status:403});
    if(!Number.isFinite(Number(t.lat))||!Number.isFinite(Number(t.lng))||Math.abs(Number(t.lat))>90||Math.abs(Number(t.lng))>180)throw Object.assign(new Error('У тренировки не заданы корректные координаты'),{status:409});
    const toRad=x=>x*Math.PI/180, dLat=toRad(Number(t.lat)-lat), dLng=toRad(Number(t.lng)-lng), a=Math.sin(dLat/2)**2+Math.cos(toRad(lat))*Math.cos(toRad(Number(t.lat)))*Math.sin(dLng/2)**2, distance=Math.round(6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a))); if(!Number.isFinite(distance)||distance>300)throw Object.assign(new Error(`Вы слишком далеко от места тренировки — ${distance} м. Подойдите ближе (не более 300 м).`),{status:409});
    const userSnap=await tx.get(db.collection('users').doc(uid));const user=userSnap.data()||{};const timestamp=Date.now(),check={id:checkRef.id,trainingId,userId:uid,userName:String(user.name||''),userAvatar:String(user.avatar||''),distanceMeters:distance,arrivedAt:new Date(timestamp).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}),timestamp,...(String(body.note||'').trim()?{note:String(body.note).trim()}:{}),verified:true};const checked=[...cleanArray(t.checkedInUserIds),uid];tx.create(checkRef,check);tx.update(trainingRef,{checkedInUserIds:checked});return {checkIn:check,training:{...t,checkedInUserIds:checked},distanceMeters:distance};});
}

async function completeTraining(db, uid, trainingId) {
  const id=String(trainingId),ref=db.collection('trainings').doc(id),groupRef=db.collection('chats').doc(trainingChatId(id));
  return db.runTransaction(async tx=>{
    const snap=await tx.get(ref),groupSnap=await tx.get(groupRef);
    if(!snap.exists)throw Object.assign(new Error('Тренировка не найдена'),{status:404});
    const t=snap.data();
    if(t.createdBy!==uid)throw Object.assign(new Error('Только организатор может завершить тренировку'),{status:403});
    if(t.isCompleted===true)return {training:t};
    if(String(t.dateKey||'')!==dayKey())throw Object.assign(new Error('Тренировка не относится к сегодняшнему дню'),{status:409});
    if(!(Array.isArray(t.checkedInUserIds)&&t.checkedInUserIds.includes(uid)))throw Object.assign(new Error('Организатор должен подтвердить присутствие'),{status:409});
    const completedAt=new Date().toISOString();
    const updated={isCompleted:true,completedAt,ratedParticipantIds:Array.isArray(t.ratedParticipantIds)?t.ratedParticipantIds:[],organizerRatedByParticipantIds:Array.isArray(t.organizerRatedByParticipantIds)?t.organizerRatedByParticipantIds:[]};
    tx.update(ref,updated);
    const base=trainingChatBase({...t,id});
    if(groupSnap.exists)tx.set(groupRef,{...base,...groupSnap.data(),participantIds:cleanArray(t.participantIds),archivedAt:completedAt},{merge:true});
    else tx.create(groupRef,{...base,participantIds:cleanArray(t.participantIds),archivedAt:completedAt});
    return {training:{...t,...updated}};
  });
}

async function ratingMutation(db,uid,body){
  const trainingId=String(body.trainingId||''), targetId=String(body.targetUserId||''), stars=Number(body.stars); if(!trainingId||!targetId||!Number.isInteger(stars)||stars<1||stars>5)throw Object.assign(new Error('Некорректная оценка'),{status:400});
  const trainingRef=db.collection('trainings').doc(trainingId), targetRef=db.collection('users').doc(targetId), reviewerRef=db.collection('users').doc(uid), ratingRef=db.collection('ratings').doc(`rate_${trainingId}_${uid}_${targetId}`);
  return db.runTransaction(async tx=>{
    const tSnap=await tx.get(trainingRef); const targetSnap=await tx.get(targetRef); const reviewerSnap=await tx.get(reviewerRef); const existing=await tx.get(ratingRef); if(!tSnap.exists||!targetSnap.exists||!reviewerSnap.exists)throw Object.assign(new Error('Данные оценки не найдены'),{status:404}); if(existing.exists)throw Object.assign(new Error('Оценка уже выставлена'),{status:409}); const t=tSnap.data(),target=targetSnap.data(),reviewer=reviewerSnap.data(); const organizerSnap=uid===String(t.createdBy)?null:await tx.get(db.collection('users').doc(String(t.createdBy))); const organizer=uid===String(t.createdBy)?reviewer:(organizerSnap?.data()||{});if(!t.isCompleted)throw Object.assign(new Error('Тренировка ещё не завершена'),{status:409});if(!cleanArray(t.participantIds).includes(uid))throw Object.assign(new Error('Вы не участник тренировки'),{status:403});if(!cleanArray(t.checkedInUserIds).includes(uid))throw Object.assign(new Error('Сначала подтвердите присутствие'),{status:403});
    const organizerToParticipant=uid===t.createdBy, allowedTarget=organizerToParticipant?cleanArray(t.participantIds).includes(targetId)&&targetId!==uid:targetId===t.createdBy; if(!allowedTarget)throw Object.assign(new Error('Недопустимый адресат оценки'),{status:403});
    if(organizerToParticipant&&cleanArray(t.ratedParticipantIds).includes(targetId))throw Object.assign(new Error('Участник уже оценён'),{status:409}); if(!organizerToParticipant&&cleanArray(t.organizerRatedByParticipantIds).includes(uid))throw Object.assign(new Error('Организатор уже оценён'),{status:409});
    const rating={id:ratingRef.id,trainingId,trainingTitle:String(t.title||''),sport:String(t.sport||''),organizerId:String(t.createdBy),organizerName:String(organizer.name||''),organizerAvatar:String(organizer.avatar||''),participantId:organizerToParticipant?targetId:uid,stars,tags:Array.isArray(body.tags)?body.tags.slice(0,10):[],...(String(body.comment||'').trim()?{comment:String(body.comment).trim().slice(0,500)}:{}),createdAt:new Date().toLocaleDateString('ru-RU'),timestamp:Date.now(),kind:organizerToParticipant?'organizer_to_participant':'participant_to_organizer',reviewerId:uid,reviewerName:String(reviewer.name||''),reviewerAvatar:String(reviewer.avatar||''),targetUserId:targetId};
    const nextCount=Number(target.ratingCount||0)+1,nextSum=Number(target.ratingSum||0)+stars;const trainingUpdate=organizerToParticipant?{ratedParticipantIds:[...cleanArray(t.ratedParticipantIds),targetId]}:{organizerRatedByParticipantIds:[...cleanArray(t.organizerRatedByParticipantIds),uid]};tx.create(ratingRef,rating);tx.update(targetRef,{ratingCount:nextCount,ratingSum:nextSum,rating:Number((nextSum/nextCount).toFixed(1)),ratingsReceived:[rating,...(Array.isArray(target.ratingsReceived)?target.ratingsReceived:[])]});tx.update(trainingRef,trainingUpdate);return {rating,training:{...t,...trainingUpdate},target:publicProfile(targetId,{...target,ratingCount:nextCount,rating:Number((nextSum/nextCount).toFixed(1))})};
  });
}

async function redeemPromo(db, uid, rawCode) {
  if (isBetaActive()) throw Object.assign(new Error('Промокоды сохраняются в профиле. Активация откроется 1 января 2027 года — сейчас Premium бесплатен для всех.'), {status:409});
  const code = String(rawCode || '').trim().toUpperCase();
  const partners = { 'SPB-ZENIT-2026': { days:14, title:'Промо от ФК «Зенит»' }, 'SPB-BELIENOCHI': { days:7, title:'Марафон «Белые Ночи СПб»' }, 'SPB-PADEL-CLUB': { days:10, title:'Падел-клуб на Крестовском' }, 'SPORTBUDDY30': { days:30, title:'Приветственный бонус SportBuddy' } };
  const ref = db.collection('users').doc(uid);
  return db.runTransaction(async tx => {
    const userSnap = await tx.get(ref); if (!userSnap.exists) throw Object.assign(new Error('Профиль не найден'), {status:404});
    const user = userSnap.data(); const used = Array.isArray(user.redeemedPromoCodes) ? user.redeemedPromoCodes : [];
    if (used.includes(code)) throw Object.assign(new Error('Этот промокод уже был активирован'), {status:409});
    let promo = partners[code]; let promoRef = null;
    if (!promo) {
      promoRef = db.collection('promoCodes').doc(code); const snap = await tx.get(promoRef);
      if (!snap.exists || snap.data().usedAt || snap.data().ownerId !== uid) throw Object.assign(new Error('Промокод не найден или уже использован'), {status:404});
      promo = snap.data();
    }
    const current = user.premiumUntil?.toDate ? user.premiumUntil.toDate().getTime() : Date.parse(String(user.premiumUntil || ''));
    const base = Number.isFinite(current) && current > Date.now() ? current : Date.now();
    const end = new Date(base + Number(promo.days) * 86400000);
    tx.update(ref,{subscriptionPlan:'premium',premiumUntil:Timestamp.fromDate(end),rewardPremiumEndsAt:end.toISOString(),redeemedPromoCodes:[...used,code]});
    if (promoRef) tx.update(promoRef,{usedAt:new Date().toISOString()});
    return {days:Number(promo.days),title:String(promo.title),premiumUntil:end.toISOString()};
  });
}

async function openBox(db, uid, tierIndex) {
  if (isBetaActive()) throw Object.assign(new Error('SportBuddy BOX откроется 1 января 2027 года. Ваш прогресс тренировок сохраняется.'), {status:403});
  const required = [7,14,28][Number(tierIndex)]; if (!required) throw Object.assign(new Error('Бокс не найден'), { status: 400 });
  const rewards = [
    [{ title:'Билет на домашний матч ФК «Зенит»',category:'ticket',description:'Официальный билет на домашний матч.',location:'Санкт-Петербург',icon:'⚽️' },{ title:'Фирменный шейкер SportBuddy PRO',category:'gear',description:'Спортивный термошейкер.',location:'Санкт-Петербург',icon:'🥤' },{ title:'Скидочный ваучер 1000₽',category:'coupon',description:'Партнёрский ваучер SportBuddy.',location:'Санкт-Петербург',icon:'🏷️' }],
    [{ title:'Слот на беговой марафон «Белые Ночи СПб»',category:'ticket',description:'Стартовый пакет партнёрского забега.',location:'Санкт-Петербург',icon:'🏃‍♂️' },{ title:'Комплект фитнес-резинок Pro-Loop Ultimate',category:'gear',description:'Набор эластичных лент.',location:'Санкт-Петербург',icon:'🏋️‍♀️' },{ title:'VIP-посещение бассейна на Крестовском',category:'ticket',description:'Партнёрское посещение бассейна.',location:'Санкт-Петербург',icon:'🏊‍♂️' }],
    [{ title:'Абонемент на 1 месяц в фитнес-клуб',category:'premium',description:'Партнёрский абонемент.',location:'Санкт-Петербург',icon:'💎' },{ title:'Беспроводные спортивные наушники',category:'gear',description:'Спортивные наушники.',location:'Доставка',icon:'🎧' },{ title:'VIP-билет на баскетбольное дерби',category:'ticket',description:'Партнёрский билет.',location:'Санкт-Петербург',icon:'🏀' }]
  ];
  return db.runTransaction(async tx => {
    const ref = db.collection('users').doc(uid), snap = await tx.get(ref); if (!snap.exists) throw Object.assign(new Error('Профиль не найден'), { status: 404 });
    const user = snap.data(); if (!premiumActive(user)) throw Object.assign(new Error('Открытие BOX доступно только Premium'), { status: 403 });
    if (Number(user.totalWorkouts || 0) < required) throw Object.assign(new Error(`Для открытия BOX нужно ${required} тренировок`), { status: 409 });
    const claimed = Array.isArray(user.claimedBoxTiers) ? user.claimedBoxTiers : []; if (claimed.includes(required)) throw Object.assign(new Error('Этот BOX уже открыт'), { status: 409 });
    const selected = rewards[Number(tierIndex)][Math.floor(Math.random()*rewards[Number(tierIndex)].length)];
    const reward = { ...selected, id:`rew_${randomUUID()}`, dateEarned:new Date().toLocaleDateString('ru-RU'), code:`SPB-${Math.floor(100000+Math.random()*900000)}` };
    const items = [reward, ...(Array.isArray(user.rewardItems) ? user.rewardItems : [])]; tx.update(ref, { claimedBoxTiers:[...claimed,required], rewardItems:items }); return { reward, claimedBoxTiers:[...claimed,required], rewardItems:items };
  });
}

export default async function handler(req,res) {
  if (req.method !== 'POST') return res.status(405).json({ error:'Method not allowed' });
  try {
    init(); const decoded = await verifyCaller(req), db = getFirestore(), body = req.body || {}; let result;
    await readUserStatus(db, decoded.uid);
    switch(body.action) {
      case 'bootstrapProfile': result = await bootstrapProfile(db, decoded.uid, body.profile, decoded); break;
      case 'syncIdentity': result = await syncIdentity(db, decoded.uid, body.candidateName); break;
      case 'match': result = await matchMutation(db, decoded.uid, String(body.targetUserId || '')); break;
      case 'training': result = await trainingMutation(db, decoded.uid, body); break;
      case 'workoutCredit': result = await workoutCredit(db, decoded.uid, body); break;
      case 'myPromos': {
        const promos = await db.collection('promoCodes').where('ownerId','==',decoded.uid).get();
        result = { promos:promos.docs.map(doc=>doc.data()) }; break;
      }
      case 'dailyMedal': result = await dailyMedal(db, decoded.uid); break;
      case 'openBox': result = await openBox(db, decoded.uid, body.tierIndex); break;
      case 'redeemPromo': result = await redeemPromo(db, decoded.uid, body.code); break;
      case 'checkin': result = await checkinMutation(db, decoded.uid, body); break;
      case 'completeTraining': result = await completeTraining(db, decoded.uid, body.trainingId); break;
      case 'rating': result = await ratingMutation(db, decoded.uid, body); break;
      case 'profile': result = await profileMutation(db, decoded.uid, body.updates || {}); break;
      case 'friend': result = await friendMutation(db, decoded.uid, body); break;
      case 'event': result = await eventMutation(db, decoded.uid, body); break;
      case 'feed': result = await feedMutation(db, decoded.uid, body); break;
      case 'chat': result = await chatMutation(db, decoded.uid, body); break;
      default: throw Object.assign(new Error('Неизвестная операция'), { status:400 });
    }
    if(result?.training)result.training=projectActivity('trainings',result.training.id||body.trainingId,result.training);
    if(result?.event)result.event=projectActivity('events',result.event.id||body.eventId,result.event);
    return res.status(200).json({ ok:true, ...result });
  } catch(error) { console.error('[sportbuddy-mutation]',error); return res.status(error.code?.startsWith?.('auth/') ? 401 : error.status || 500).json({ error:error.message || 'Server error', code:error.code }); }
}
