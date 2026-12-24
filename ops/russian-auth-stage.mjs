#!/usr/bin/env node
import {createRussianStories} from '../server/russian-stories.js';
import {createRussianFeedPartners} from '../server/russian-feed-partners.js';
import {createRussianCatalogPhotos,createRussianPartnerPhotos} from '../server/russian-catalog-photos.js';
import {createRussianPartnerOnboarding} from '../server/russian-partner-onboarding.js';
import {createRussianPlaceCatalog,russianPlaceVisible,createRussianPartnerCardService} from '../server/russian-place-catalog.js';
import {createRussianBusinessCrm} from '../server/russian-business-crm.js';
import {createRussianBusinessPayments} from '../server/russian-business-payments.js';
import {createRussianBusinessLegal} from '../server/russian-business-legal.js';
import {createRussianBusinessService,russianBusinessConfig} from '../server/russian-business.js';
import {createRussianPremiumPayments,createRussianYooKassaTestProvider} from '../server/russian-premium-payments.js';
import {createRussianRewards} from '../server/russian-rewards.js';
import {createRussianPremiumService} from '../server/russian-premium.js';
import {createRussianRunService} from '../server/russian-runs.js';
import {createRussianSportIdService} from '../server/russian-sport-id.js';
import {verifyAscentSchema} from '../server/russian-ascent.js';
import {createRussianSportEvidence} from '../server/russian-sport-evidence.js';
import {createRussianTrainerService} from '../server/russian-trainers.js';
import {createRussianTrainerBookings} from '../server/russian-trainer-bookings.js';
import {createRussianTrainerCatalog} from '../server/russian-trainer-catalog.js';
import {createRussianAuthClient} from '../server/russian-auth.js';
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {createFreshRegistrationService} from '../server/russian-fresh-account.js';
import {createRussianCityMeetings} from '../server/russian-city-meetings.js';
import {createRussianCityDirectory} from '../server/russian-city-directory.js';
import {createRussianPartnerAdRequests} from '../server/russian-partner-ad-requests.js';
import {createRussianPartnerVideos} from '../server/russian-partner-videos.js';
import {createRussianReferralService} from '../server/russian-referrals.js';
import {createRussianStageApp} from '../server/russian-stage-app.js';
import {createRussianSocialService} from '../server/russian-social.js';
import {createRussianVideoService,verifyRussianVideoTools} from '../server/russian-videos.js';
import {createRussianImageService} from '../server/russian-images.js';
import {createRussianMediaService,createRussianStorageClient} from '../server/russian-media.js';
import {createRussianTrainingService} from '../server/russian-trainings.js';
import {createTrainingAttestationVerifier} from '../server/russian-training-attestation.js';
import {createRussianPushDevices} from '../server/russian-push-devices.js';
import {createRussianAnalytics} from '../server/russian-analytics.js';
import {createRussianComplaints} from '../server/russian-complaints.js';
import {createRussianDirectChatService} from '../server/russian-direct-chats.js';
import {createRussianFriendService} from '../server/russian-friends.js';
import {createRussianMatchService} from '../server/russian-matches.js';
import {createServer} from 'node:http';

// Run manually with a separate private env file. Do not add to PM2, nginx, or
// the live start command. The bind address is intentionally non-configurable.
if(process.env.SB_RUSSIAN_STAGE_ENABLED!=='yes')throw Error('STAGE_EXPLICIT_ENABLE_REQUIRED');
const pool=createRussianPostgresPool();
try{
 const auth=createRussianAuthClient();
 const referrals=process.env.SB_RUSSIAN_REFERRAL_STAGE_ENABLED==='yes'?createRussianReferralService({pool}):undefined;
 if(referrals){await pool.query("SELECT revision FROM sb78.referral_settings WHERE id='main'");await pool.query('SELECT review_state FROM sb78.ambassador_applications LIMIT 0');}
 const registration=createFreshRegistrationService({pool,auth,secret:process.env.SB_REGISTRATION_INTENT_SECRET,referrals});
 const imageEnabled=process.env.SB_RUSSIAN_IMAGES_STAGE_ENABLED==='yes';
 const videoEnabled=process.env.SB_RUSSIAN_VIDEOS_STAGE_ENABLED==='yes';
 const social=process.env.SB_RUSSIAN_SOCIAL_STAGE_ENABLED==='yes'?createRussianSocialService({pool,allowImages:imageEnabled,allowVideos:videoEnabled}):undefined;
 if(social)await pool.query('SELECT 1 FROM sb78.public_consent_events LIMIT 1');
 let media;
 if(process.env.SB_RUSSIAN_MEDIA_STAGE_ENABLED==='yes'){
  const storage=createRussianStorageClient();
  await storage.verifyPrivateBucket();
  await pool.query('SELECT 1 FROM sb78.media_assets LIMIT 1');
  media=createRussianMediaService({pool,storage});
 }
 if(imageEnabled&&(!media||!social))throw Error('IMAGES_REQUIRE_MEDIA_AND_SOCIAL');
 const storyVideoEnabled=videoEnabled&&process.env.SB_RUSSIAN_STORY_VIDEO_STAGE_ENABLED==='yes';
 const stories=process.env.SB_RUSSIAN_STORIES_STAGE_ENABLED==='yes'?createRussianStories({pool,allowVideos:storyVideoEnabled}):undefined;
 if(stories){if(!imageEnabled)throw Error('STORIES_REQUIRE_IMAGES');await pool.query('SELECT 1 FROM sb78.stories LIMIT 1');}
 const images=imageEnabled?createRussianImageService({pool,media,allowStories:!!stories}):undefined;
 if(videoEnabled&&(!media||!social))throw Error('VIDEOS_REQUIRE_MEDIA_AND_SOCIAL');
 if(videoEnabled)await verifyRussianVideoTools();
 const videos=videoEnabled?createRussianVideoService({pool,media,allowStories:!!stories&&storyVideoEnabled}):undefined;
 const appProof=process.env.SB_RUSSIAN_TRAINING_APP_ATTESTATION??'off';
 if(!['off','required'].includes(appProof))throw Error('TRAINING_ATTESTATION_CONFIG_INVALID');
 const verifyAppAttestation=appProof==='required'?createTrainingAttestationVerifier({
  rootsPath:process.env.SB_RUSSIAN_ATTEST_ROOTS_PATH,statusPath:process.env.SB_RUSSIAN_ATTEST_STATUS_PATH,
  packageName:process.env.SB_RUSSIAN_ATTEST_PACKAGE,signerSha256:process.env.SB_RUSSIAN_ATTEST_SIGNER_SHA256,
  minVersion:Number(process.env.SB_RUSSIAN_ATTEST_MIN_VERSION)
 }):null;
 const trainings=process.env.SB_RUSSIAN_TRAININGS_STAGE_ENABLED==='yes'?createRussianTrainingService({pool,requireCheckinChallenge:process.env.SB_RUSSIAN_TRAINING_LEGACY_CHECKIN!=='yes',verifyAppAttestation}):undefined;
 const friends=process.env.SB_RUSSIAN_FRIENDS_STAGE_ENABLED==='yes'?createRussianFriendService({pool}):undefined;
 if(friends)await pool.query('SELECT 1 FROM sb78.friendships LIMIT 1');
 const directChats=process.env.SB_RUSSIAN_DIRECT_CHATS_STAGE_ENABLED==='yes'?createRussianDirectChatService({pool}):undefined;
 if(directChats){await pool.query('SELECT 1 FROM sb78.chat_messages LIMIT 1');await pool.query('SELECT 1 FROM sb78.push_outbox LIMIT 1');}
 const pushDevices=process.env.SB_RUSSIAN_PUSH_DEVICES_STAGE_ENABLED==='yes'?createRussianPushDevices({pool,key:process.env.SB_PUSH_ENCRYPTION_KEY}):undefined;
 if(pushDevices)await pool.query('SELECT 1 FROM sb78.push_devices LIMIT 1');
 const sportId=process.env.SB_RUSSIAN_SPORT_ID_STAGE_ENABLED==='yes'?createRussianSportIdService({pool}):undefined;
 if(sportId)await pool.query('SELECT 1 FROM sb78.daily_medal_claims LIMIT 1');
 if(sportId||trainings)await verifyAscentSchema(pool);
 let evidence;
 if(process.env.SB_RUSSIAN_EVIDENCE_STAGE_ENABLED==='yes'){
  if(!sportId||!media)throw Error('EVIDENCE_REQUIRES_MEDIA_AND_SPORT_ID');
  evidence=createRussianSportEvidence({pool,media});
 }
 let trainer;
 if(process.env.SB_RUSSIAN_TRAINER_STAGE_ENABLED==='yes'){
  if(!sportId||!evidence)throw Error('TRAINER_REQUIRES_SPORT_ID_AND_EVIDENCE');
  trainer=createRussianTrainerService({pool});
 }
 let trainerCatalog;
 if(process.env.SB_RUSSIAN_TRAINER_CATALOG_STAGE_ENABLED==='yes'){
  if(!trainer||!social)throw Error('CATALOG_REQUIRES_TRAINER_AND_SOCIAL');
  await pool.query("SELECT 1 FROM sb78.business_listing_settings WHERE id='main'");
  trainerCatalog=createRussianTrainerCatalog({pool});
 }
 let trainerBookings;
 if(process.env.SB_RUSSIAN_TRAINER_BOOKINGS_STAGE_ENABLED==='yes'){
  if(!trainerCatalog||!directChats)throw Error('BOOKINGS_REQUIRES_CATALOG_AND_CHATS');
  await pool.query('SELECT 1 FROM sb78.trainer_bookings LIMIT 1');
  trainerBookings=createRussianTrainerBookings({pool});
 }
 const matches=process.env.SB_RUSSIAN_MATCHES_STAGE_ENABLED==='yes'?createRussianMatchService({pool}):undefined;
 if(matches)await pool.query('SELECT 1 FROM sb78.match_pairs LIMIT 1');
 const runs=process.env.SB_RUSSIAN_RUN_STAGE_ENABLED==='yes'?createRussianRunService({pool}):undefined;
 if(runs)await pool.query('SELECT 1 FROM sb78.personal_runs LIMIT 1');
 const premium=process.env.SB_RUSSIAN_PREMIUM_STAGE_ENABLED==='yes'?createRussianPremiumService({pool}):undefined;
 if(premium)await pool.query("SELECT 1 FROM sb78.premium_settings WHERE id='main'");
 let rewards;
 if(process.env.SB_RUSSIAN_REWARDS_STAGE_ENABLED==='yes'){
  if(!premium||!sportId)throw Error('REWARDS_REQUIRES_PREMIUM_AND_SPORT_ID');
  await pool.query("SELECT 1 FROM sb78.reward_settings WHERE id='main'");
  rewards=createRussianRewards({pool,sportId,testPayments:process.env.SB_RUSSIAN_PAYMENT_TEST_STAGE_ENABLED==='yes'});
 }
 let payments;
 if(process.env.SB_RUSSIAN_PAYMENT_TEST_STAGE_ENABLED==='yes'){
  if(!premium)throw Error('PAYMENTS_REQUIRE_PREMIUM');
  await pool.query('SELECT 1 FROM sb78.premium_payment_intents LIMIT 1');
  const provider=createRussianYooKassaTestProvider({shopId:process.env.SB_YOOKASSA_TEST_SHOP_ID,secret:process.env.SB_YOOKASSA_TEST_SECRET});
  payments=createRussianPremiumPayments({pool,provider,enabled:true});
 }
 const business=process.env.SB_RUSSIAN_BUSINESS_STAGE_ENABLED==='yes'?createRussianBusinessService({pool}):undefined;
 if(business){await russianBusinessConfig(pool);await pool.query('SELECT revision FROM sb78.partner_applications LIMIT 0');}
 const businessLegal=business?createRussianBusinessLegal({pool}):undefined;
 if(businessLegal)await pool.query('SELECT revision FROM sb78.business_legal_profiles LIMIT 1');
 let businessPayments;
 if(process.env.SB_RUSSIAN_BUSINESS_PAYMENT_TEST_STAGE_ENABLED==='yes'){
  if(!businessLegal)throw Error('BUSINESS_PAYMENTS_REQUIRE_LEGAL');
  await pool.query('SELECT 1 FROM sb78.business_payment_intents LIMIT 1');
  const provider=createRussianYooKassaTestProvider({shopId:process.env.SB_YOOKASSA_TEST_SHOP_ID,secret:process.env.SB_YOOKASSA_TEST_SECRET});
  businessPayments=createRussianBusinessPayments({pool,provider,enabled:true,fiscal:{vatCode:Number(process.env.SB_YOOKASSA_TEST_VAT_CODE),paymentMode:process.env.SB_YOOKASSA_TEST_PAYMENT_MODE,...(process.env.SB_YOOKASSA_TEST_TAX_SYSTEM_CODE?{taxSystemCode:Number(process.env.SB_YOOKASSA_TEST_TAX_SYSTEM_CODE)}:{})}});
 }
 const feedPartners=process.env.SB_RUSSIAN_PARTNERS_STAGE_ENABLED==='yes'?createRussianFeedPartners({pool,allowManagedImages:process.env.SB_RUSSIAN_CAMPAIGN_IMAGES_STAGE_ENABLED==='yes',allowManagedVideos:process.env.SB_RUSSIAN_CAMPAIGN_VIDEOS_STAGE_ENABLED==='yes'&&process.env.SB_RUSSIAN_CAMPAIGN_VIDEO_PUBLICATION_STAGE_ENABLED==='yes'}):undefined;
 if(feedPartners)await pool.query('SELECT 1 FROM sb78.feed_partner_offers LIMIT 1');
 if(feedPartners&&process.env.SB_RUSSIAN_CAMPAIGN_VIDEOS_STAGE_ENABLED==='yes'&&process.env.SB_RUSSIAN_CAMPAIGN_VIDEO_PUBLICATION_STAGE_ENABLED==='yes')await pool.query('SELECT is_selected FROM sb78.campaign_video_assets LIMIT 1');
 if(feedPartners&&process.env.SB_RUSSIAN_CAMPAIGN_IMAGES_STAGE_ENABLED==='yes')await pool.query('SELECT is_cover FROM sb78.campaign_image_assets LIMIT 1');
 const cityDirectory=process.env.SB_RUSSIAN_CITY_DIRECTORY_STAGE_ENABLED==='yes'?createRussianCityDirectory({pool}):undefined;
 if(cityDirectory)await pool.query('SELECT 1 FROM sb78.city_public_catalog LIMIT 1');
 const cityMeetings=process.env.SB_RUSSIAN_CITY_MEETINGS_STAGE_ENABLED==='yes'?createRussianCityMeetings({pool}):undefined;
 if(cityMeetings){if(!cityDirectory)throw Error('MEETINGS_REQUIRE_DIRECTORY');await pool.query('SELECT 1 FROM sb78.city_meetings LIMIT 1');}
 const partnerVideoPublication=process.env.SB_RUSSIAN_PARTNER_VIDEO_PUBLICATION_STAGE_ENABLED==='yes';
 const places=process.env.SB_RUSSIAN_PLACE_CATALOG_STAGE_ENABLED==='yes'?createRussianPlaceCatalog({pool,allowPartnerVideos:partnerVideoPublication}):undefined;
 if(places){if(!business)throw Error('PLACES_REQUIRE_BUSINESS');await pool.query('SELECT 1 FROM sb78.place_catalog LIMIT 1');}
 let businessCrm;
 if(process.env.SB_RUSSIAN_BUSINESS_CRM_STAGE_ENABLED==='yes'){
  if(!business)throw Error('CRM_REQUIRES_BUSINESS');
  await pool.query('SELECT 1 FROM sb78.business_metric_days LIMIT 1');
  businessCrm=createRussianBusinessCrm({pool,pepper:process.env.SB_BUSINESS_METRIC_PEPPER,placeVisible:places?russianPlaceVisible:undefined});
 }
 const complaints=process.env.SB_RUSSIAN_COMPLAINTS_STAGE_ENABLED==='yes'?createRussianComplaints({pool}):undefined;
 if(complaints){if(!directChats)throw Error('COMPLAINTS_REQUIRE_DIRECT_CHATS');await pool.query('SELECT 1 FROM sb78.chat_reports LIMIT 1');}
 const analytics=process.env.SB_RUSSIAN_ANALYTICS_STAGE_ENABLED==='yes'?createRussianAnalytics({pool,adminEmail:process.env.SB_ADMIN_STAGE_EMAIL}):undefined;
 if(analytics)await pool.query('SELECT 1 FROM sb78.analytics_daily LIMIT 1');
 const partnerCards=places&&process.env.SB_RUSSIAN_PARTNER_CARDS_STAGE_ENABLED==='yes'?createRussianPartnerCardService({pool,allowVideos:partnerVideoPublication}):undefined;
 const catalogPhotos=(places||cityDirectory)&&process.env.SB_RUSSIAN_CATALOG_PHOTOS_STAGE_ENABLED==='yes'?createRussianCatalogPhotos({pool}):undefined;
 if(catalogPhotos)await pool.query('SELECT 1 FROM sb78.catalog_photo_assets LIMIT 1');
 const partnerPhotos=partnerCards&&catalogPhotos?createRussianPartnerPhotos({pool}):undefined;
 if(partnerCards)await pool.query('SELECT partner_owner_user_id FROM sb78.catalog_photo_assets LIMIT 1');
 const partnerAds=business&&process.env.SB_RUSSIAN_PARTNER_AD_REQUESTS_STAGE_ENABLED==='yes'?createRussianPartnerAdRequests({pool}):undefined;
 if(partnerAds)await pool.query('SELECT 1 FROM sb78.partner_ad_requests LIMIT 1');
 const partnerVideoEnabled=process.env.SB_RUSSIAN_PARTNER_VIDEOS_STAGE_ENABLED==='yes';
 if(partnerVideoEnabled&&(!partnerCards||!media||!videoEnabled))throw Error('PARTNER_VIDEOS_REQUIRE_PRIVATE_MEDIA_AND_VIDEO');
 if(partnerVideoPublication&&!partnerVideoEnabled)throw Error('PARTNER_VIDEO_PUBLICATION_REQUIRES_VIDEO_DRAFTS');
 const partnerVideos=partnerVideoEnabled?createRussianPartnerVideos({pool,media,allowPublication:partnerVideoPublication}):undefined;
 const app=createRussianStageApp({pool,auth,registration,social,media,images,videos,trainings,friends,directChats,pushDevices,matches,sportId,evidence,trainer,trainerCatalog,trainerBookings,runs,premium,rewards,payments,business,businessLegal,businessPayments,businessCrm,partnerCards,partnerPhotos,partnerVideos,partnerAds,partnerOnboarding:partnerCards?createRussianPartnerOnboarding({pool}):undefined,places,catalogPhotos,cityDirectory,cityMeetings,feedPartners,stories,complaints,analytics,referrals,stageKey:process.env.SB_STAGE_OPERATOR_KEY,allowedEmail:process.env.SB_STAGE_ALLOWED_EMAIL});
 await pool.query('SELECT 1 FROM sb78.registration_intents LIMIT 1');
 const server=createServer(app);
 server.on('error',()=>{console.error('STAGE_LISTEN_FAILED');process.exitCode=1;void pool.end();});
 server.listen(3011,'127.0.0.1',()=>console.log('Russian auth staging API: 127.0.0.1:3011 (operator only)'));
 const stop=()=>server.close(()=>{void pool.end();});
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
}catch{
 await pool.end();console.error('STAGE_STARTUP_FAILED');process.exitCode=1;
}
