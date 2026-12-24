#!/usr/bin/env node
import {createRussianAscentAdmin,verifyAscentSchema} from '../server/russian-ascent.js';
import {createRussianCheckoutAdmin} from '../server/russian-checkout.js';
import {createRussianUiControlsAdmin,createRussianAppHomeAdmin,createRussianSportsCatalogAdmin,createRussianAppLimitsAdmin} from '../server/russian-presentation.js';
import {createRussianReferralAdmin} from '../server/russian-referrals.js';
import {createRussianCampaignMediaHistory} from '../server/russian-campaign-retirement-history.js';
import {createRussianCampaignVideos} from '../server/russian-campaign-videos.js';
import {verifyRussianVideoTools} from '../server/russian-videos.js';
import {createRussianCampaignImages} from '../server/russian-campaign-images.js';
import {createRussianPartnerDraftInventory} from '../server/russian-partner-draft-inventory.js';
import {createRussianPartnerMediaInventory,createRussianPartnerMediaAdmin} from '../server/russian-partner-media-inventory.js';
import {createRussianPartnerAdmin} from '../server/russian-feed-partners.js';
import {createRussianAdminEvents} from '../server/russian-admin-events.js';
import {createRussianCatalogPhotos} from '../server/russian-catalog-photos.js';
import {createRussianPostgresPool} from '../server/russian-postgres.js';
import {createRussianAdminAuth} from '../server/russian-admin-auth.js';
import {createRussianSportVerificationAdmin} from '../server/russian-sport-verification-admin.js';
import {createRussianPartnerOnboardingAdmin} from '../server/russian-partner-onboarding.js';
import {createRussianPartnerAdAdmin} from '../server/russian-partner-ad-requests.js';
import {createRussianAdminStageApp} from '../server/russian-admin-stage-app.js';
import {createRussianSystemDiagnostics} from '../server/russian-system-diagnostics.js';
import {createRussianStorageMonitoring} from '../server/russian-storage-monitoring.js';
import {createRussianAnalyticsAdmin} from '../server/russian-analytics.js';
import {createRussianComplaintsAdmin} from '../server/russian-complaints.js';
import {createRussianOfficialTrainingAdmin} from '../server/russian-admin-official-trainings.js';
import {createRussianModerationAdmin} from '../server/russian-moderation-admin.js';
import {createRussianPlaceAdmin} from '../server/russian-place-catalog.js';
import {createRussianBusinessCrmAdmin} from '../server/russian-business-crm.js';
import {createRussianBusinessAdmin,russianBusinessConfig} from '../server/russian-business.js';
import {createRussianNpdAdmin} from '../server/russian-npd-admin.js';
import {createRussianFinanceAdmin} from '../server/russian-finance-admin.js';
import {createRussianRewardsAdmin} from '../server/russian-rewards.js';
import {createRussianPremiumAdmin} from '../server/russian-premium.js';
import {createRussianAdminSmtp} from '../server/russian-admin-smtp.js';
import {createRussianStorageClient,createRussianMediaService} from '../server/russian-media.js';
import {createRussianSportEvidence} from '../server/russian-sport-evidence.js';

if(process.env.SB_RUSSIAN_ADMIN_STAGE_ENABLED!=='yes')throw Error('ADMIN_STAGE_EXPLICIT_ENABLE_REQUIRED');
const pool=createRussianPostgresPool();
try{
 const stageKey=process.env.SB_ADMIN_STAGE_KEY;
 if(!stageKey||stageKey===process.env.SB_STAGE_OPERATOR_KEY||stageKey===process.env.SB_ADMIN_STAGE_PASSWORD||stageKey===process.env.SB_ADMIN_STAGE_PEPPER)throw Error('ADMIN_STAGE_KEY_INVALID');
 const smtp=createRussianAdminSmtp();
 const auth=createRussianAdminAuth({pool,email:process.env.SB_ADMIN_STAGE_EMAIL,
  password:process.env.SB_ADMIN_STAGE_PASSWORD,pepper:process.env.SB_ADMIN_STAGE_PEPPER,sendOtp:smtp.sendOtp});
 const verification=createRussianSportVerificationAdmin({pool,requireAdmin:auth.requireAdmin});
 let evidence;
 if(process.env.SB_RUSSIAN_EVIDENCE_STAGE_ENABLED==='yes'){
  const storage=createRussianStorageClient();await storage.verifyPrivateBucket();
  evidence=createRussianSportEvidence({pool,media:createRussianMediaService({pool,storage}),requireAdmin:auth.requireAdmin});
 }
 const referrals=process.env.SB_RUSSIAN_REFERRAL_STAGE_ENABLED==='yes'?createRussianReferralAdmin({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(referrals){await pool.query("SELECT revision FROM sb78.referral_settings WHERE id='main'");await pool.query('SELECT review_state FROM sb78.ambassador_applications LIMIT 0');await pool.query('SELECT id FROM sb78.ambassador_commission_simulations LIMIT 0');}
 const premium=process.env.SB_RUSSIAN_PREMIUM_STAGE_ENABLED==='yes'?createRussianPremiumAdmin({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(premium)await pool.query("SELECT 1 FROM sb78.premium_settings WHERE id='main'");
 const rewards=process.env.SB_RUSSIAN_REWARDS_STAGE_ENABLED==='yes'?createRussianRewardsAdmin({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(rewards)await pool.query("SELECT 1 FROM sb78.reward_settings WHERE id='main'");
 const finance=process.env.SB_RUSSIAN_FINANCE_ADMIN_STAGE_ENABLED==='yes'?createRussianFinanceAdmin({pool,requireAdmin:auth.requireAdmin}):undefined;
 const npd=finance?createRussianNpdAdmin({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(finance){if(!premium||!rewards)throw Error('FINANCE_REQUIRES_PREMIUM_AND_REWARDS');await pool.query('SELECT 1 FROM sb78.box_cost_events LIMIT 1');}
 const business=process.env.SB_RUSSIAN_BUSINESS_STAGE_ENABLED==='yes'?createRussianBusinessAdmin({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(business){await russianBusinessConfig(pool);await pool.query('SELECT revision FROM sb78.partner_applications LIMIT 0');}
 const businessCrm=process.env.SB_RUSSIAN_BUSINESS_CRM_STAGE_ENABLED==='yes'?createRussianBusinessCrmAdmin({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(businessCrm&&!business)throw Error('CRM_REQUIRES_BUSINESS');
 const partners=process.env.SB_RUSSIAN_PARTNERS_STAGE_ENABLED==='yes'?createRussianPartnerAdmin({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(partners)await pool.query('SELECT 1 FROM sb78.feed_partner_offers LIMIT 1');
 const places=process.env.SB_RUSSIAN_PLACE_CATALOG_STAGE_ENABLED==='yes'?createRussianPlaceAdmin({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(places){if(!business)throw Error('PLACES_REQUIRE_BUSINESS');await pool.query('SELECT 1 FROM sb78.place_catalog LIMIT 1');}
 const appLimits=createRussianAppLimitsAdmin({pool,requireAdmin:auth.requireAdmin});
 const checkoutAdmin=createRussianCheckoutAdmin({pool,requireAdmin:auth.requireAdmin});
 const sportsCatalog=createRussianSportsCatalogAdmin({pool,requireAdmin:auth.requireAdmin});
 const appHome=createRussianAppHomeAdmin({pool,requireAdmin:auth.requireAdmin});
 const uiControls=createRussianUiControlsAdmin({pool,requireAdmin:auth.requireAdmin});
 const officialTrainings=createRussianOfficialTrainingAdmin({pool,requireAdmin:auth.requireAdmin});
 await pool.query('SELECT push_revision FROM sb78.trainings LIMIT 1');
 const moderation=process.env.SB_RUSSIAN_MODERATION_STAGE_ENABLED==='yes'?createRussianModerationAdmin({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(moderation)await pool.query('SELECT moderation_revision FROM sb78.users LIMIT 1');
 const complaints=process.env.SB_RUSSIAN_COMPLAINTS_STAGE_ENABLED==='yes'?createRussianComplaintsAdmin({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(complaints)await pool.query('SELECT 1 FROM sb78.chat_reports LIMIT 1');
 const analytics=process.env.SB_RUSSIAN_ANALYTICS_STAGE_ENABLED==='yes'?createRussianAnalyticsAdmin({pool,requireAdmin:auth.requireAdmin,adminEmail:process.env.SB_ADMIN_STAGE_EMAIL}):undefined;
 if(analytics)await pool.query('SELECT 1 FROM sb78.analytics_daily LIMIT 1');
 const events=process.env.SB_RUSSIAN_CITY_EVENTS_ADMIN_STAGE_ENABLED==='yes'?createRussianAdminEvents({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(events)await pool.query('SELECT 1 FROM sb78.city_public_catalog LIMIT 1');
 const catalogPhotos=(places||events)&&process.env.SB_RUSSIAN_CATALOG_PHOTOS_STAGE_ENABLED==='yes'?createRussianCatalogPhotos({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(catalogPhotos)await pool.query('SELECT 1 FROM sb78.catalog_photo_assets LIMIT 1');
 const partnerAds=process.env.SB_RUSSIAN_PARTNER_AD_REQUESTS_STAGE_ENABLED==='yes'?createRussianPartnerAdAdmin({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(partnerAds)await pool.query('SELECT 1 FROM sb78.partner_ad_requests LIMIT 1');
 const partnerMedia=partners?createRussianPartnerMediaAdmin({inventory:createRussianPartnerMediaInventory({pool}),requireAdmin:auth.requireAdmin}):undefined;
 const campaignImages=partners&&process.env.SB_RUSSIAN_CAMPAIGN_IMAGES_STAGE_ENABLED==='yes'?createRussianCampaignImages({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(campaignImages)await pool.query('SELECT 1 FROM sb78.campaign_image_assets LIMIT 1');
 const campaignVideos=partners&&process.env.SB_RUSSIAN_CAMPAIGN_VIDEOS_STAGE_ENABLED==='yes'?createRussianCampaignVideos({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(campaignVideos){await verifyRussianVideoTools();await pool.query('SELECT 1 FROM sb78.campaign_video_assets LIMIT 1');}
 const partnerDraftInventory=partners?createRussianPartnerDraftInventory({pool,requireAdmin:auth.requireAdmin}):undefined;
 const campaignMediaHistory=campaignImages||campaignVideos?createRussianCampaignMediaHistory({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(campaignMediaHistory){await pool.query('SELECT 1 FROM sb78.campaign_image_retirement_receipts LIMIT 1');await pool.query('SELECT 1 FROM sb78.campaign_video_retirement_receipts LIMIT 1');}
 const storageMonitoring=process.env.SB_RUSSIAN_STORAGE_MONITORING_STAGE_ENABLED==='yes'?createRussianStorageMonitoring({pool,requireAdmin:auth.requireAdmin}):undefined;
 if(storageMonitoring)await pool.query('SELECT 1 FROM sb78.maintenance_status LIMIT 1');
 const systemDiagnostics=process.env.SB_RUSSIAN_SYSTEM_DIAGNOSTICS_STAGE_ENABLED==='yes'?createRussianSystemDiagnostics({pool,requireAdmin:auth.requireAdmin,userStageKey:process.env.SB_STAGE_OPERATOR_KEY,adminStageKey:stageKey}):undefined;
 await verifyAscentSchema(pool);
 const ascent=createRussianAscentAdmin({pool,requireAdmin:auth.requireAdmin});
 const app=createRussianAdminStageApp({auth,verification,ascent,evidence,premium,rewards,finance,npd,business,businessCrm,partners,partnerAds,partnerOnboarding:business&&places?createRussianPartnerOnboardingAdmin({pool,requireAdmin:auth.requireAdmin}):undefined,partnerMedia,partnerDraftInventory,campaignImages,campaignVideos,campaignMediaHistory,places,events,catalogPhotos,officialTrainings,uiControls,appHome,sportsCatalog,appLimits,checkoutAdmin,moderation,complaints,analytics,storageMonitoring,systemDiagnostics,referrals,stageKey});
 await pool.query('SELECT 1 FROM sb78.admin_otp_state LIMIT 1');
 await pool.query('SELECT 1 FROM sb78.admin_sessions LIMIT 1');
 await smtp.verify();
 const server=app.listen(3012,'127.0.0.1',()=>console.log('Russian admin stage: 127.0.0.1:3012 (operator only)'));
 server.on('error',()=>{console.error('ADMIN_STAGE_LISTEN_FAILED');process.exitCode=1;void pool.end();});
 const stop=()=>server.close(()=>{void pool.end();});
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
}catch{
 await pool.end();console.error('ADMIN_STAGE_STARTUP_FAILED');process.exitCode=1;
}
