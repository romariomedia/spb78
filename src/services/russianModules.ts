import {createRussianReferralClient} from './russianReferrals';
import {createRussianStoriesClient} from './russianStories';
import {createRussianPartnerClient} from './russianPartners';
import type {RussianAuthController,RussianAccount} from './russianAuth';
import type {RussianTransport} from './russianSessionTransport';
import {createRussianCityMeetingClient} from './russianCityMeetings';
import {createRussianCityDirectoryClient} from './russianCityDirectory';
import {createRussianPlaceClient} from './russianPlaces';
import {createRussianEconomyClient} from './russianEconomy';
import {createRussianBusinessClient} from './russianBusiness';
import {createRussianComplaintClient} from './russianComplaints';
import {createRussianAnalyticsClient} from './russianAnalytics';
import {createRussianRunClient} from './russianRuns';
import {createRussianSocialClient} from './russianSocial';
import {createRussianImageClient} from './russianImages';
import {createRussianSportIdClient} from './russianSportId';
import {createRussianTrainerClient} from './russianTrainers';
import {createRussianTrainingClient} from './russianTrainings';
import {createRussianMessagingClient} from './russianMessaging';
import {createRussianPushClient} from './russianPush';
/** One module bundle per login, not per token rotation. Stale bundles
 * cannot silently adopt a later login, even for the same user. */
export function createRussianModules({auth,account,request,analyticsAllowed=()=>false}:{auth:RussianAuthController;account:Pick<RussianAccount,'uid'|'sessionId'>;request:RussianTransport;analyticsAllowed?:()=>boolean}){
 const {uid,sessionId}=account;
 const session=async()=>{const s=await auth.session();return s?.uid===uid&&s.sessionId===sessionId?s:null;};
 const options={uid,sessionId,session,request};
 return Object.freeze({scopeKey:'supabase:'+uid+':'+sessionId,stories:createRussianStoriesClient(options),partners:createRussianPartnerClient(options),social:createRussianSocialClient(options),messaging:createRussianMessagingClient(options),trainings:createRussianTrainingClient(options),images:createRussianImageClient(options),referrals:createRussianReferralClient(options),sportId:createRussianSportIdClient(options),trainers:createRussianTrainerClient(options),cityMeetings:createRussianCityMeetingClient(options),cityDirectory:createRussianCityDirectoryClient(options),places:createRussianPlaceClient(options),economy:createRussianEconomyClient(options),business:createRussianBusinessClient(options),complaint:createRussianComplaintClient(options),analytics:createRussianAnalyticsClient({...options,allowed:analyticsAllowed}),runs:createRussianRunClient(options),push:createRussianPushClient(options),session});
}
export type RussianModules=ReturnType<typeof createRussianModules>;
