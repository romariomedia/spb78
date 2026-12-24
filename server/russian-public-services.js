import {createRussianPartnerOnboarding} from './russian-partner-onboarding.js';
import {createRussianCheckout} from './russian-checkout.js';
import {createRussianStories} from './russian-stories.js';
import {createRussianFeedPartners} from './russian-feed-partners.js';
import {createRussianCatalogPhotos,createRussianPartnerPhotos} from './russian-catalog-photos.js';
import {createRussianPlaceCatalog,russianPlaceVisible,createRussianPartnerCardService} from './russian-place-catalog.js';
import {createRussianBusinessCrm} from './russian-business-crm.js';
import {createRussianBusinessLegal} from './russian-business-legal.js';
import {createRussianBusinessService,russianBusinessConfig} from './russian-business.js';
import {createRussianRewards} from './russian-rewards.js';
import {createRussianPremiumService} from './russian-premium.js';
import {createRussianRunService} from './russian-runs.js';
import {createRussianSportIdService} from './russian-sport-id.js';
import {verifyAscentSchema} from './russian-ascent.js';
import {createRussianSportEvidence} from './russian-sport-evidence.js';
import {createRussianTrainerService} from './russian-trainers.js';
import {createRussianTrainerBookings} from './russian-trainer-bookings.js';
import {createRussianTrainerCatalog} from './russian-trainer-catalog.js';
import {createRussianAuthClient} from './russian-auth.js';
import {createRussianPostgresPool} from './russian-postgres.js';
import {createFreshRegistrationService} from './russian-fresh-account.js';
import {createRussianCityMeetings} from './russian-city-meetings.js';
import {createRussianCityDirectory} from './russian-city-directory.js';
import {createRussianPartnerAdRequests} from './russian-partner-ad-requests.js';
import {createRussianReferralService} from './russian-referrals.js';
import {createRussianProductionApi} from './russian-stage-app.js';
import {createRussianSocialService} from './russian-social.js';
import {createRussianVideoService,verifyRussianVideoTools} from './russian-videos.js';
import {createRussianImageService} from './russian-images.js';
import {createRussianMediaService,createRussianStorageClient} from './russian-media.js';
import {createRussianTrainingService} from './russian-trainings.js';
import {createTrainingAttestationVerifier} from './russian-training-attestation.js';
import {createRussianPushDevices} from './russian-push-devices.js';
import {createRussianAnalytics} from './russian-analytics.js';
import {createRussianComplaints} from './russian-complaints.js';
import {createRussianDirectChatService} from './russian-direct-chats.js';
import {createRussianFriendService} from './russian-friends.js';
import {createRussianMatchService} from './russian-matches.js';
import {requireProductionKey} from './russian-production-policy.js';

// Accept only the dependencies needed by the user API. No stage keys, test
// checkouts, operator mailbox restriction or administrative endpoints.
export function apiSettings(env){
 const names=['SB_POSTGRES_URL','SB_SUPABASE_LOCAL_URL','SB_SUPABASE_ANON_KEY','SB_SUPABASE_SERVICE_ROLE_KEY',
  'SB_RUSSIAN_PRIVATE_MEDIA_BUCKET','SB_REGISTRATION_INTENT_SECRET','SB_BUSINESS_METRIC_PEPPER',
  'SB_PUSH_ENCRYPTION_KEY','SB_ANALYTICS_EXCLUDE_EMAIL','SB_RUSSIAN_TRAINING_APP_ATTESTATION',
  'SB_RUSSIAN_ATTEST_ROOTS_PATH','SB_RUSSIAN_ATTEST_STATUS_PATH','SB_RUSSIAN_ATTEST_PACKAGE',
  'SB_RUSSIAN_ATTEST_SIGNER_SHA256','SB_RUSSIAN_ATTEST_MIN_VERSION'];
 return Object.fromEntries(names.filter(k=>env[k]!==undefined).map(k=>[k,env[k]]));
}
export async function publicServices(config,productionKey){
 requireProductionKey(productionKey);
 const env=apiSettings(config);
 const pool=createRussianPostgresPool(env);
 try{
  const auth=createRussianAuthClient({env});
  const storage=createRussianStorageClient({env});
  await storage.verifyPrivateBucket();
  await verifyRussianVideoTools();
  await pool.query('SELECT revision FROM sb78.box_policy LIMIT 1');
  await pool.query('SELECT review_state FROM sb78.ambassador_applications LIMIT 0');
  await pool.query('SELECT revision FROM sb78.presentation LIMIT 0');
  await pool.query('SELECT revision FROM sb78.partner_applications LIMIT 0');
  await russianBusinessConfig(pool); // fail closed if migration 084/tariffs are absent
  await verifyAscentSchema(pool); // migration 085; no partially working reward system
  const media=createRussianMediaService({pool,storage});
  const referrals=createRussianReferralService({pool,linkMode:'public'});
  const registration=createFreshRegistrationService({pool,auth,secret:env.SB_REGISTRATION_INTENT_SECRET,referrals});
  const sportId=createRussianSportIdService({pool});
  const proof=env.SB_RUSSIAN_TRAINING_APP_ATTESTATION??'off';
  if(!['required','off'].includes(proof))throw Error('ATTESTATION_CONFIG_INVALID');
  const verifyAppAttestation=proof==='required'?createTrainingAttestationVerifier({
   rootsPath:env.SB_RUSSIAN_ATTEST_ROOTS_PATH,statusPath:env.SB_RUSSIAN_ATTEST_STATUS_PATH,
   packageName:env.SB_RUSSIAN_ATTEST_PACKAGE,signerSha256:env.SB_RUSSIAN_ATTEST_SIGNER_SHA256,
   minVersion:Number(env.SB_RUSSIAN_ATTEST_MIN_VERSION)
  }):null;
  if(env.SB_PUSH_ENCRYPTION_KEY)await pool.query('SELECT token_ciphertext FROM sb78.push_devices LIMIT 0');
  if(env.SB_ANALYTICS_EXCLUDE_EMAIL)await pool.query('SELECT session_states FROM sb78.analytics_daily LIMIT 0');
  const premium=createRussianPremiumService({pool}),business=createRussianBusinessService({pool}),businessLegal=createRussianBusinessLegal({pool});
  const checkout=createRussianCheckout({pool,premium,business,businessLegal}); // no provider before live activation
  const app=createRussianProductionApi({
   productionCandidate:true,productionKey,pool,auth,registration,referrals,media,sportId,
   social:createRussianSocialService({pool,allowImages:true,allowVideos:true}),
   images:createRussianImageService({pool,media,allowStories:true}),
   videos:createRussianVideoService({pool,media,allowStories:false}),
   stories:createRussianStories({pool,allowVideos:false}),
   trainings:createRussianTrainingService({pool,requireCheckinChallenge:true,verifyAppAttestation}),
   friends:createRussianFriendService({pool}),directChats:createRussianDirectChatService({pool}),
   matches:createRussianMatchService({pool}),runs:createRussianRunService({pool}),
   premium,checkout,rewards:createRussianRewards({pool,sportId,testPayments:false}),
   evidence:createRussianSportEvidence({pool,media}),trainer:createRussianTrainerService({pool}),
   trainerCatalog:createRussianTrainerCatalog({pool}),trainerBookings:createRussianTrainerBookings({pool}),
   business,businessLegal,
   businessCrm:createRussianBusinessCrm({pool,pepper:env.SB_BUSINESS_METRIC_PEPPER,placeVisible:russianPlaceVisible}),
   partnerCards:createRussianPartnerCardService({pool,allowVideos:false}),partnerOnboarding:createRussianPartnerOnboarding({pool}),
   partnerPhotos:createRussianPartnerPhotos({pool}),partnerAds:createRussianPartnerAdRequests({pool}),
   feedPartners:createRussianFeedPartners({pool,allowManagedImages:false,allowManagedVideos:false}),
   places:createRussianPlaceCatalog({pool,allowPartnerVideos:false}),catalogPhotos:createRussianCatalogPhotos({pool}),
   cityDirectory:createRussianCityDirectory({pool}),cityMeetings:createRussianCityMeetings({pool}),
   complaints:createRussianComplaints({pool}),
   pushDevices:env.SB_PUSH_ENCRYPTION_KEY?createRussianPushDevices({pool,key:env.SB_PUSH_ENCRYPTION_KEY}):undefined,
   analytics:env.SB_ANALYTICS_EXCLUDE_EMAIL?createRussianAnalytics({pool,adminEmail:env.SB_ANALYTICS_EXCLUDE_EMAIL}):undefined
  });
  return {app,close:()=>pool.end()};
 }catch(e){await pool.end();throw e;}
}
