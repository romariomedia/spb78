import type {PremiumPrices} from '../../shared/premium-pricing.js';
import { apiFetch } from './apiEndpoint';
import { getAdminSession } from './adminAuth';

export interface AdminUserRow {
  id:string;
  name:string;
  email:string;
  districtId:string;
  sports:string[];
  isVerified:boolean;
  verifiedAt:string;
  registeredAt:string;
  lastSeenAt:number;
  premiumUntil:string;
  hasRealPhoto:boolean;
  subscriptionPlan:'free'|'premium';
  isSuspended:boolean;
  analyticsExcluded:boolean;
  isPersonalTrainer:boolean;
  foundingCoach:boolean;
  foundingCoachSince:string;
  foundingCoachFreeUntil:string;
  foundingCoachGrantedBy:string;
  suspensionReason:string;
  avatar:string;
}

export interface AdminUserDetails extends AdminUserRow {
  age:number;
  gender:'male'|'female';
  bio:string;
  locationName:string;
  provider:string;
  totalWorkouts:number;
  totalDailyMedals:number;
  dailyMedalStreak:number;
  rating:number;
  ratingCount:number;
  friendsCount:number;
  matchesCount:number;
  photoPortfolioCount:number;
  suspendedAt:string;
  suspendedBy:string;
}

export interface UserDeletionPreview {
  id:string;userId:string;name:string;email:string;isVerified:boolean;isSuspended:boolean;
  registeredAt:string;authCreatedAt:string;authLastSignInAt:string;
  counts:Record<string,number>;blockers:string[];signals:string[];
  classification:'test_candidate'|'review_required';safeToDelete:boolean;
  confirmationCode:string;expiresAt:string;
}

export interface AppConfig {
  featureFlags:{
    assistantEnabled:boolean;
    activeLeisureEnabled:boolean;
    datingEnabled:boolean;
    pushEnabled:boolean;
    storiesEnabled:boolean;
    sportPassportEnabled:boolean;
    boxEnabled:boolean;
  };
  product:{
    freeMatches:number;
    matchWindowDays:number;
    premiumMonthlyRub:number;
    premiumYearlyRub:number;
    premiumFreeUntil:string;
    boxLaunchAt:string;
    minimumAndroidVersion:string;
    ruStoreUrl:string;
    maintenanceMode:boolean;
    maintenanceMessage:string;
  };
}

async function post<T>(path:string, body:Record<string,unknown>):Promise<T>{
  const session=getAdminSession();
  if(!session) throw new Error('admin-otp-required');
  const response=await apiFetch(path,{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...body,sessionId:session.sessionId})
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.error||`HTTP ${response.status}`);
  return data as T;
}

export async function loadAdminUsers(query='',cursor:string|null=null):Promise<{users:AdminUserRow[];nextCursor:string|null}>{
  const data=await post<{users:AdminUserRow[];nextCursor:string|null}>('/api/admin-users',{operation:'list',query,cursor});
  return data;
}
export async function loadAdminUser(userId:string):Promise<AdminUserDetails>{
  const data=await post<{user:AdminUserDetails}>('/api/admin-users',{operation:'get',userId});
  return data.user;
}
export async function setAdminUserVerification(userId:string,verified:boolean,reason:string):Promise<void>{
  await post('/api/admin-users',{operation:'setVerification',userId,verified,reason,requestId:crypto.randomUUID?.()||String(Date.now())});
}
export async function setAdminUserPremiumUntil(userId:string,premiumUntil:string,reason:string):Promise<void>{
  await post('/api/admin-users',{operation:'setPremiumUntil',userId,premiumUntil,reason,requestId:crypto.randomUUID?.()||String(Date.now())});
}
export async function setAdminUserAnalyticsExcluded(userId:string,excluded:boolean):Promise<void>{
  await post('/api/admin-users',{operation:'setAnalyticsExcluded',userId,excluded,requestId:crypto.randomUUID?.()||String(Date.now())});
}
export async function setAdminUserFoundingCoach(userId:string,enabled:boolean):Promise<AdminUserDetails>{
  const data=await post<{user:AdminUserDetails}>('/api/admin-users',{operation:'setFoundingCoach',userId,enabled,requestId:crypto.randomUUID?.()||String(Date.now())});
  return data.user;
}
export async function setAdminUserSuspension(userId:string,suspended:boolean,reason=''):Promise<AdminUserDetails>{
  const data=await post<{user:AdminUserDetails}>('/api/admin-users',{operation:'setSuspension',userId,suspended,reason,requestId:crypto.randomUUID?.()||String(Date.now())});
  return data.user;
}
export async function previewAdminUserDeletion(userId:string):Promise<UserDeletionPreview>{
  const data=await post<{preview:UserDeletionPreview}>('/api/admin-user-lifecycle',{operation:'preview',userId});
  return data.preview;
}
export async function executeAdminUserDeletion(userId:string,previewId:string,confirmation:string):Promise<{deletedDocuments:number;updatedMemberships:number}>{
  return post('/api/admin-user-lifecycle',{operation:'delete',userId,previewId,confirmation,requestId:crypto.randomUUID?.()||String(Date.now())});
}
export async function loadAppConfig():Promise<AppConfig>{
  const data=await post<{config:AppConfig}>('/api/admin-config',{operation:'get'});
  return data.config;
}
export async function saveFeatureFlags(featureFlags:AppConfig['featureFlags']):Promise<AppConfig>{
  const data=await post<{config:AppConfig}>('/api/admin-config',{operation:'saveFeatureFlags',featureFlags,requestId:crypto.randomUUID?.()||String(Date.now())});
  return data.config;
}
export async function saveProductSettings(product:AppConfig['product']):Promise<AppConfig>{
  const data=await post<{config:AppConfig}>('/api/admin-config',{operation:'saveProductSettings',product,requestId:crypto.randomUUID?.()||String(Date.now())});
  return data.config;
}

export async function savePremiumPricing(prices:PremiumPrices,expectedPrices:PremiumPrices|null):Promise<AppConfig>{
 const data=await post<{config:AppConfig}>('/api/admin-config',{operation:'savePremiumPricing',prices,expectedPrices,requestId:crypto.randomUUID?.()||String(Date.now())});
 return data.config;
}
