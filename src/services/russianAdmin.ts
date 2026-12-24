import {parsePartnerApplication,parseAdminPartnerApplications,type PartnerApplicationStatus,type PartnerApplicationCursor} from './partnerOnboarding';
import {parseAppLimits,type AppLimits} from '../../shared/app-limits.js';
import {parseSportsCatalog,type SportsCatalog} from '../../shared/app-sports-catalog.js';
import {parseAppHome,type AppHome} from '../../shared/app-home.js';
import {parseUiControls,type UiControls} from '../../shared/app-ui-controls.js';
import {parsePresentation,type Item as PresentationItem} from './presentation';
import {parseBoxGoals} from './boxGoals';
import {validReferralSettings} from '../../shared/referral-settings.js';
import {normalizeBoxReview,parseBoxReview,type BoxReviewInput,type BoxStockReview} from '../lib/boxReview';
import {parseBoxAnalytics,type BoxAnalyticsDays} from '../lib/boxAnalytics';
import {parseBoxFulfillment} from '../lib/boxFulfillment';
import type {BoxFulfillment,BoxFulfillmentStatus} from '../lib/types';
import {parseAdRequest,adId,type AdStatus,type AdCursor,type AdRequest} from './partnerAdRequests';
import type {RussianTransport} from './russianSessionTransport';
export type AdminAdRequest=AdRequest&{ownerUserId:string;label:string};
export type PartnerDraftMediaState='referenced'|'protected'|'grace'|'review_candidate';
export type PartnerDraftMediaRow={kind:'image'|'video';id:string;state:PartnerDraftMediaState;bytes:number;createdAt:string;detachedAt:string|null};
export type PartnerDraftMediaSummary={asOf:string;graceDays:number;mode:'read_only';automaticDeletion:false;kinds:Record<'image'|'video',{count:number;bytes:number;states:Record<PartnerDraftMediaState,{count:number;bytes:number}>}>};
export type PartnerMediaState='protected'|'awaiting_archive'|'review_candidate';
export type PartnerMediaRow={path:string;campaignIds:string[];campaignCount:number;state:PartnerMediaState;reasons:string[];automaticDeletion:false};
export type PartnerMediaReport={asOf:string;graceDays:number;mode:'read_only';total:number;protected:number;awaitingArchive:number;reviewCandidates:number;items:PartnerMediaRow[];nextCursor:string|null};
export type CampaignImage={id:string;campaignId:string;width:number;height:number;bytes:number;createdAt:string;isCover:boolean};
export type CampaignStorageState='protected'|'grace'|'awaiting_archive'|'review_candidate';
export type CampaignArchiveState={campaignId:string;endsAt:string;eligible:boolean;manifest:{id:string;sha256:string;bytes:number;isCover:boolean}[];confirmation:{id:string;reference:string;confirmedBy:string;confirmedAt:string}|null};
export type CampaignMediaKind='image'|'video';
export type CampaignMediaCursor={kind:CampaignMediaKind;id:string};
export type CampaignMediaHistory={asOf:string;graceDays:number;totals:{operations:number;campaigns:number;images:number;videos:number;imageBytes:number;videoBytes:number;contentBytes:number};items:{kind:CampaignMediaKind;confirmationId:string;campaignId:string;campaignName:string;retiredAt:string;fileCount:number;contentBytes:number}[];nextCursor:CampaignMediaCursor|null};
export type CampaignRetirementRow={confirmationId:string;campaignId:string;campaignName:string;retiredAt:string;imageCount:number;contentBytes:number};
export type CampaignRetirementReport={asOf:string;graceDays:number;totals:{campaigns:number;images:number;contentBytes:number};items:CampaignRetirementRow[];nextCursor:string|null};
export type CampaignVideo={id:string;campaignId:string;bytes:number;createdAt:string;mimeType:'video/mp4';isSelected:boolean};
export type CampaignVideoArchiveState={campaignId:string;endsAt:string;eligible:boolean;manifest:{id:string;sha256:string;bytes:number;isSelected:boolean}[];confirmation:CampaignArchiveState['confirmation']};
export type CampaignVideoSummary=CampaignImageSummary;
export type CampaignImageSummary={count:number;bytes:number;quotaBytes:number;graceDays:number;asOf:string;states:Record<CampaignStorageState,{count:number;bytes:number}>;automaticDeletion:false};
export type AdminPartnerRow={id:string;name:string;offerTitle:string;priority:number;status:'draft'|'expired'|'scheduled'|'active'|'review';startsAt:string;endsAt:string;isAdvertising:boolean;complianceReady:boolean;visible:boolean};
export type AdminSubject='trainer'|'venue'|'massage';
export type AscentMerchStatus='pending'|'ready'|'fulfilled';
export type AdminAscentItem={userId:string;name:string;grantedAt:string;premiumUntil:string;merchStatus:AscentMerchStatus;updatedAt:string};
export type AdminAscentState={enabled:boolean;updatedAt:string;items:AdminAscentItem[];nextCursor:string|null};
function ascentItem(v:unknown):AdminAscentItem{const r=obj(v),merchStatus=r.merchStatus;if(merchStatus!=='pending'&&merchStatus!=='ready'&&merchStatus!=='fulfilled')throw invalid();const grantedAt=date(r.grantedAt),premiumUntil=date(r.premiumUntil),updatedAt=date(r.updatedAt);if(Date.parse(premiumUntil)<=Date.parse(grantedAt)||Date.parse(updatedAt)<Date.parse(grantedAt))throw invalid();return {userId:id(r.userId,128),name:str(r.name,160),grantedAt,premiumUntil,merchStatus,updatedAt};}
function ascentPage(r:Record<string,unknown>):AdminAscentState{if(!Array.isArray(r.items)||r.items.length>100)throw invalid();const items=r.items.map(ascentItem);if(new Set(items.map(x=>x.userId)).size!==items.length)throw invalid();return {enabled:bool(r.enabled),updatedAt:date(r.updatedAt),items,nextCursor:r.nextCursor===null?null:str(r.nextCursor,512)};}
export type AdminOperation='grant'|'promote'|'founding'|'pause'|'resume';
export type VerificationStatus='all'|'pending'|'approved'|'rejected'|'revoked'|'cancelled';
export type ClaimType='all'|'rank'|'achievement'|'trainer';
export type ReviewOperation='approve'|'reject'|'revoke'|'setTrainerLevel';
export type FulfillmentRow={id:string;userId:string;tier:number;title:string;provider:string|null;validUntil:string|null;claimedAt:string;fulfillment:BoxFulfillment};
export type StockStatus='available'|'claimed'|'withdrawn'|'unreviewed'|'expired'|'partner_hold'|'recheck_due';
export type TrainingIntegrityKind='location_conflict'|'mock_location'|'repeated_solo'|'repeated_pair';
export type TrainingIntegrityOutcome='cleared'|'follow_up';
export type TrainingIntegrityFilter='pending'|'reviewed'|'all';
export type TrainingIntegrityRow={id:string;userId:string;trainingId:string;kind:TrainingIntegrityKind;evidenceCount:number;occurredAt:string;reviewedAt:string|null;outcome:TrainingIntegrityOutcome|null};
function parseTrainingIntegrity(value:unknown):TrainingIntegrityRow{
 const r=obj(value),kind=r.kind,outcome=r.outcome;
 if(kind!=='location_conflict'&&kind!=='mock_location'&&kind!=='repeated_solo'&&kind!=='repeated_pair'||outcome!==null&&outcome!=='cleared'&&outcome!=='follow_up')throw invalid();
 const occurredAt=date(r.occurredAt),reviewedAt=r.reviewedAt===null?null:date(r.reviewedAt);
 if((reviewedAt===null)!==(outcome===null)||reviewedAt!==null&&Date.parse(reviewedAt)<Date.parse(occurredAt))throw invalid();
 return {id:uuid(r.id),userId:id(r.userId,128),trainingId:id(r.trainingId,180),kind,evidenceCount:integer(r.evidenceCount,kind==='location_conflict'||kind==='mock_location'?1:5,100),occurredAt,reviewedAt,outcome};
}
export type PartnerQualityFilter='all'|'attention'|'paused';
export type PartnerControl={partnerOwnerId:string;paused:boolean;revision:number;reason:string|null;changedAt:string|null};
export type PartnerQualityRow=PartnerControl&{provider:string|null;issued30:number;received30:number;openReports:number;refused:number;mismatch:number;expiredPending:number;available:number;held:number;recheckDue:number};
export type StockItem={id:string;tier:number;category:RewardCategory;title:string;description:string;location:string;premiumDays:number|null;provider:string|null;redemptionInstructions:string|null;validUntil:string|null;createdAt:string;replacesStockId:string|null;partnerOwnerId:string|null;partnerAttributed:boolean;status:StockStatus;review:BoxStockReview|null};
export type RewardCategory='ticket'|'gear'|'coupon'|'premium'|'certificate';
export type VerificationRow={id:string;userId:string;userName:string;claimType:Exclude<ClaimType,'all'>;title:string;sport:string;note:string;officialUrl:string;evidenceIds:string[];status:Exclude<VerificationStatus,'all'>;requestVersion:string;createdAt:string;trainerLevel:string;reviewNote:string};
export type ReportStatus='new'|'reviewing'|'resolved'|'dismissed';
export type ReportRow={id:string;source:'direct'|'city'|'training'|'meeting';reporterId:string|null;targetUserId:string|null;reason:string;status:ReportStatus;revision:number;createdAt:string;updatedAt:string};
type ReportCursor={id:string;createdAt:string};
function reportRow(v:unknown):ReportRow{
 const r=obj(v),status=r.status;
 if(status!=='new'&&status!=='reviewing'&&status!=='resolved'&&status!=='dismissed')throw invalid();
 const reason=str(r.reason,20);if(!['unsafe','harassment','spam','fake','other','no_show'].includes(reason))throw invalid();
 const source=r.source??'direct';if(source!=='direct'&&source!=='city'&&source!=='training'&&source!=='meeting')throw invalid();
 return {id:hex64(r.id),source,reporterId:r.reporterId===null?null:id(r.reporterId,128),targetUserId:r.targetUserId===null?null:id(r.targetUserId,128),reason,status,revision:integer(r.revision,1,Number.MAX_SAFE_INTEGER),createdAt:date(r.createdAt),updatedAt:date(r.updatedAt)};
}
export type AdminCityEvent={id:string;city:'spb'|'khb';revision:number;published:boolean;archived:boolean;card:Record<string,unknown>};
export type AdminCityEventOperation='save'|'publish'|'content'|'reschedule'|'cancel';
export type OfficialTrainingStatus='draft'|'published'|'completed'|'cancelled';
export type OfficialTrainingDraft={city:'spb'|'khb';title:string;sport:string;description:string;organizer:string;dateKey:string;time:string;address:string;venueId:string;venueName:string;venueRentalConfirmed:boolean;lat:number;lng:number;capacity:number;participantGender:'any'|'male'|'female';level:'amateur'|'semi-pro'|'pro'};
export type OfficialTrainingRow=OfficialTrainingDraft&{id:string;status:OfficialTrainingStatus;revision:number;seriesId:string|null;startsAt:string;joined:number;checkedIn:number;completedAt:string|null};
function officialTrainingStatus(v:unknown):OfficialTrainingStatus{if(v!=='draft'&&v!=='published'&&v!=='completed'&&v!=='cancelled')throw invalid();return v;}
function officialTrainingDraft(v:unknown):OfficialTrainingDraft{
 const r=obj(v),city=r.city,participantGender=r.participantGender,level=r.level;
 if(city!=='spb'&&city!=='khb'||participantGender!=='any'&&participantGender!=='male'&&participantGender!=='female'||level!=='amateur'&&level!=='semi-pro'&&level!=='pro')throw invalid();
 const lat=num(r.lat),lng=num(r.lng),dateKey=str(r.dateKey,10),time=str(r.time,5),venueId=optionalText(r.venueId,120),venueRentalConfirmed=bool(r.venueRentalConfirmed);
 if(lat>90||lng>180||!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||venueId&&!venueRentalConfirmed)throw invalid();
 return {city,title:str(r.title,120),sport:str(r.sport,120),description:optionalText(r.description,2000),organizer:str(r.organizer,120),dateKey,time,address:str(r.address,300),venueId,venueName:optionalText(r.venueName,160),venueRentalConfirmed,lat,lng,capacity:integer(r.capacity,2,100),participantGender,level};
}
function officialTrainingRow(v:unknown):OfficialTrainingRow{const r=obj(v),d=officialTrainingDraft(r),status=officialTrainingStatus(r.status),joined=integer(r.joined,0,d.capacity),checkedIn=integer(r.checkedIn,0,joined),startsAt=date(r.startsAt),completedAt=optionalDate(r.completedAt);if((status==='completed')!==!!completedAt||Date.parse(startsAt)!==Date.parse(d.dateKey+'T'+d.time+':00'+(d.city==='spb'?'+03:00':'+10:00')))throw invalid();return {...d,id:id(r.id,160),status,revision:integer(r.revision,1,Number.MAX_SAFE_INTEGER),seriesId:r.seriesId===null?null:uuid(r.seriesId),startsAt,joined,checkedIn,completedAt};}
export type AdminPlaceType='venue'|'massage'|'destination'|'rink';
export type AdminPlaceCity='spb'|'khb';
export type AdminPlaceStatus='all'|'published'|'draft'|'archived';
export type AdminPlace={subjectType:AdminPlaceType;subjectId:string;city:AdminPlaceCity;revision:number;published:boolean;archived:boolean;card:Record<string,unknown>};
function placeRow(v:unknown):AdminPlace{
 const r=obj(v),type=r.subject_type,city=r.city;
 if(type!=='venue'&&type!=='massage'&&type!=='destination'&&type!=='rink'||city!=='spb'&&city!=='khb')throw invalid();
 const card=obj(r.card),published=bool(r.published),archived=bool(r.archived);
 if(published&&archived||typeof card.name!=='string'||!card.name.trim())throw invalid();
 return {subjectType:type,subjectId:id(r.subject_id),city,revision:integer(r.revision,1,Number.MAX_SAFE_INTEGER),published,archived,card};
}
type Session={token:string;email:string;expiresAt:string};
type Cursor={subjectType:AdminSubject;subjectId:string};
const invalid=()=>Error('Некорректный ответ администратора.');
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();return v as Record<string,unknown>;};
const str=(v:unknown,max=300):string=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw invalid();return v;};
const integer=(v:unknown,min:number,max:number):number=>{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)throw invalid();return v;};
const num=(v:unknown):number=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0)throw invalid();return v;};
const bool=(v:unknown):boolean=>{if(typeof v!=='boolean')throw invalid();return v;};
const date=(v:unknown):string=>{const s=str(v,64);if(!Number.isFinite(Date.parse(s)))throw invalid();return s;};
const optionalDate=(v:unknown)=>v===null?null:date(v);
const subject=(v:unknown):AdminSubject=>{if(v!=='trainer'&&v!=='venue'&&v!=='massage')throw invalid();return v;};
const partnerId=(v:unknown)=>{const s=str(v,128);if(!/^[A-Za-z0-9_-]+$/.test(s))throw invalid();return s;};
function parsePartnerControl(v:unknown):PartnerControl{
 const x=obj(v),paused=bool(x.paused),revision=integer(x.revision,0,2147483647),reason=x.reason===null?null:str(x.reason,300),changedAt=x.changedAt===null?null:date(x.changedAt);
 if(revision===0?(paused||reason!==null||changedAt!==null):!reason||reason.trim().length<5||!changedAt)throw invalid();
 return {partnerOwnerId:partnerId(x.partnerOwnerId),paused,revision,reason,changedAt};
}
const id=(v:unknown,max=180)=>{const s=str(v,max);if(!/^[A-Za-z0-9_:-]+$/.test(s))throw invalid();return s;};
const uuid=(v:unknown)=>{const s=str(v,36);if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s))throw invalid();return s;};
const optionalText=(v:unknown,max:number)=>v===''?'':str(v,max);
const hex64=(v:unknown)=>{const s=str(v,64);if(!/^[a-f0-9]{64}$/.test(s))throw invalid();return s;};
const statuses=['all','pending','approved','rejected','revoked','cancelled'] as const;
const claims=['all','rank','achievement','trainer'] as const;
function verification(v:unknown):VerificationRow{
 const r=obj(v);
 if(!statuses.slice(1).includes(r.status as Exclude<VerificationStatus,'all'>)||!claims.slice(1).includes(r.claimType as Exclude<ClaimType,'all'>)||!Array.isArray(r.evidenceIds)||r.evidenceIds.length>5)throw invalid();
 const evidenceIds=r.evidenceIds.map(uuid);if(new Set(evidenceIds).size!==evidenceIds.length)throw invalid();
 return {id:hex64(r.id),userId:id(r.userId,128),userName:str(r.userName,180),claimType:r.claimType as VerificationRow['claimType'],title:optionalText(r.title,300),sport:optionalText(r.sport,120),note:optionalText(r.note,800),officialUrl:optionalText(r.officialUrl,1800),evidenceIds,status:r.status as VerificationRow['status'],requestVersion:uuid(r.requestVersion),createdAt:date(r.createdAt),trainerLevel:optionalText(r.trainerLevel??'',20),reviewNote:optionalText(r.reviewNote,800)};
}
export type NpdReceiptRow={id:string;kind:'payment'|'refund';product:'premium'|'business';provider:'yookassa'|'robokassa'|'bank_transfer';operationId:string;parentFactId:string|null;buyer:'individual'|'business';amountKopecks:number;occurredAt:string;receipt:{revision:number;reference:string;delivered:boolean;recordedAt:string}|null};
const npdReference=(v:unknown)=>{const s=str(v,128);if(!/^[A-Za-z0-9_-]{6,128}$/.test(s))throw invalid();return s;};
function npdRow(v:unknown):NpdReceiptRow{
 const x=obj(v),kind=x.kind,product=x.product,provider=x.provider,buyer=x.buyer;
 if(kind!=='payment'&&kind!=='refund'||product!=='premium'&&product!=='business'||provider!=='yookassa'&&provider!=='robokassa'&&provider!=='bank_transfer'||buyer!=='individual'&&buyer!=='business'||provider!=='bank_transfer'&&buyer!=='individual'||product==='premium'&&buyer!=='individual')throw invalid();
 const parentFactId=x.parentFactId===null?null:hex64(x.parentFactId);
 if((kind==='refund')!==(parentFactId!==null))throw invalid();
 const r=x.receipt===null?null:obj(x.receipt);
 return {id:hex64(x.id),kind,product,provider,operationId:npdReference(x.operationId),parentFactId,buyer,amountKopecks:integer(x.amountKopecks,1,1000000000),occurredAt:date(x.occurredAt),receipt:r?{revision:integer(r.revision,1,1000000001),reference:npdReference(r.reference),delivered:bool(r.delivered),recordedAt:date(r.recordedAt)}:null};
}
export type FinanceFunding='platform'|'partner'|'unknown';
function financeCostValue(funding:unknown,cost:unknown):{funding:FinanceFunding;costKopecks:number|null}{
 if(funding!=='platform'&&funding!=='partner'&&funding!=='unknown')throw invalid();
 const costKopecks=cost===null?null:integer(cost,0,100000000);
 if(funding==='unknown'?costKopecks!==null:costKopecks===null||funding==='partner'&&costKopecks!==0)throw invalid();
 return {funding,costKopecks};
}
function parseFinanceCost(v:unknown){
 const r=obj(v),revision=integer(r.revision,0,2147483647),reason=r.reason===null?null:str(r.reason,300),recordedAt=optionalDate(r.recordedAt);
 const value=financeCostValue(r.funding,r.costKopecks);
 if(revision===0?(reason!==null||recordedAt!==null||value.funding!=='unknown'):!reason||reason.trim().length<5||!recordedAt)throw invalid();
 return {revision,...value,reason,recordedAt};
}
export class RussianAdminError extends Error{
 constructor(readonly status:number,readonly code:string){super(code==='ADMIN_REFERRAL_STALE'?'Настройки приглашений изменились. Обновите раздел перед сохранением.':code==='ADMIN_REPORT_RESPONSE_PENDING'?'Дождитесь объяснения второй стороны или истечения 24 часов с момента жалобы.':status===401?'Сессия администратора завершена.':status===409?'Данные изменились или операция недоступна.':status===429?'Слишком много запросов. Повторите позже.':'Не удалось выполнить операцию администратора.');}
}
function adminCityEvent(v:unknown):AdminCityEvent{const r=obj(v),card=obj(r.card),eventId=id(r.id),published=bool(r.published),archived=bool(r.archived);const city=r.city??'spb';if(city!=='spb'&&city!=='khb'||card.id!==eventId||card.kind!=='event'||published&&archived)throw invalid();return {id:eventId,city,revision:integer(r.revision,1,Number.MAX_SAFE_INTEGER),published,archived,card};}
function referralSettings(v:unknown){const r=obj(v);return {enabled:bool(r.enabled),revision:integer(r.revision,1,Number.MAX_SAFE_INTEGER),bonusDays:integer(r.bonusDays,1,30),inviterCapDays:integer(r.inviterCapDays,1,365),qualificationDays:integer(r.qualificationDays,2,30),windowDays:integer(r.windowDays,3,90),minPortfolio:integer(r.minPortfolio,2,5),milestoneCount:integer(r.milestoneCount,1,1000),milestoneDays:integer(r.milestoneDays,1,730),b2cBps:integer(r.b2cBps,0,10000),b2bBps:integer(r.b2bBps,0,10000),commissionMonths:integer(r.commissionMonths,1,120)};}
export type ReferralSettings=ReturnType<typeof referralSettings>;
function referralDashboard(v:unknown){const r=obj(v);if(r.payoutsAvailable!==false)throw invalid();const settings=referralSettings(r.settings);if(!validReferralSettings(settings))throw invalid();return {settings,total:integer(r.total,0,Number.MAX_SAFE_INTEGER),qualified:integer(r.qualified,0,Number.MAX_SAFE_INTEGER),years:integer(r.years,0,Number.MAX_SAFE_INTEGER),applications:integer(r.applications,0,Number.MAX_SAFE_INTEGER),payoutsAvailable:false as const};}
export type AmbassadorReviewState='pending'|'prechecked'|'declined';
function ambassadorReviewState(v:unknown):AmbassadorReviewState{if(v!=='pending'&&v!=='prechecked'&&v!=='declined')throw invalid();return v;}
function ambassadorApplicationPage(v:unknown){const r=obj(v);if(r.payoutsAvailable!==false||!Array.isArray(r.items)||r.items.length>50)throw invalid();return {items:r.items.map(value=>{const a=obj(value);return {userId:id(a.userId,128),name:typeof a.name==='string'&&a.name.length<=180?a.name:undefined,accountActive:bool(a.accountActive),status:ambassadorReviewState(a.status),revision:integer(a.revision,1,Number.MAX_SAFE_INTEGER),submittedAt:date(a.submittedAt),reviewedAt:a.reviewedAt===null?null:date(a.reviewedAt),qualified:integer(a.qualified,0,Number.MAX_SAFE_INTEGER),required:integer(a.required,1,1000),businesses:integer(a.businesses,0,Number.MAX_SAFE_INTEGER)};}),nextCursor:r.nextCursor===null?null:id(r.nextCursor,128)};}
function ambassadorSimulation(v:unknown){const r=obj(v);if(r.simulation!==true||r.payable!==false||r.segment!=='b2c'&&r.segment!=='b2b')throw invalid();const grossKopecks=integer(r.grossKopecks,1,1000000000),refundedKopecks=integer(r.refundedKopecks,0,grossKopecks);return {id:uuid(r.id),segment:r.segment as 'b2c'|'b2b',grossKopecks,refundedKopecks,rateBps:integer(r.rateBps,0,10000),commissionKopecks:integer(r.commissionKopecks,0,grossKopecks-refundedKopecks),termsRevision:integer(r.termsRevision,1,Number.MAX_SAFE_INTEGER),commissionMonths:integer(r.commissionMonths,1,120),createdAt:date(r.createdAt),holdUntil:date(r.holdUntil),windowUntil:date(r.windowUntil),holdComplete:bool(r.holdComplete),simulation:true as const,payable:false as const};}
function premiumPrices(v:unknown){const r=obj(v);return {monthlyRub:integer(r.monthlyRub,1,100000),yearlyRub:integer(r.yearlyRub,1,100000),revision:integer(r.revision,1,Number.MAX_SAFE_INTEGER)};}
function businessConfig(v:unknown){
 const r=obj(v);if(!Array.isArray(r.plans)||r.plans.length!==3)throw invalid();
 const plans=r.plans.map(value=>{const p=obj(value);if(p.promotionDays!==7)throw invalid();return {subjectType:subject(p.subjectType),label:str(p.label,180),monthlyRub:integer(p.monthlyRub,1,1000000),yearlyRub:integer(p.yearlyRub,1,10000000),npdMonthlyRub:integer(p.npdMonthlyRub??p.monthlyRub,1,1000000),npdYearlyRub:integer(p.npdYearlyRub??p.yearlyRub,1,10000000),promotionRub:integer(p.promotionRub,1,1000000),revision:integer(p.revision,1,Number.MAX_SAFE_INTEGER)};});
 if(new Set(plans.map(p=>p.subjectType)).size!==3)throw invalid();
 return {enabled:bool(r.enabled),commercialLaunchAt:date(r.commercialLaunchAt),plans};
}
function crmEntry(v:unknown){
 const r=obj(v),m=obj(r.metrics),t=obj(m.total30),f=obj(r.finance);
 const adminPaused=bool(r.adminPaused),allowed=bool(r.allowed),isPromoted=bool(r.isPromoted);
 const views=integer(t.views,0,Number.MAX_SAFE_INTEGER),clicks=integer(t.clicks,0,Number.MAX_SAFE_INTEGER),leads=integer(t.leads,0,Number.MAX_SAFE_INTEGER),rate=(n:number)=>views?Math.round(n/views*10000)/100:0;
 if(m.clickRate30!==rate(clicks)||m.conversion30!==rate(leads))throw invalid();
 if(r.checkoutAvailable!==false||adminPaused&&allowed||isPromoted&&!allowed)throw invalid();
 return {subjectType:subject(r.subjectType),subjectId:id(r.subjectId),label:str(r.label,180),ownerUserId:r.ownerUserId===null?null:id(r.ownerUserId,128),adminPaused,allowed,isPromoted,activeUntil:optionalDate(r.activeUntil),promotedUntil:optionalDate(r.promotedUntil),foundingCoachUntil:optionalDate(r.foundingCoachUntil),expiresSoon:bool(r.expiresSoon),views:integer(t.views,0,Number.MAX_SAFE_INTEGER),clicks:integer(t.clicks,0,Number.MAX_SAFE_INTEGER),leads:integer(t.leads,0,Number.MAX_SAFE_INTEGER),ctr:num(m.clickRate30),conversion:num(m.conversion30),revenue:num(f.revenue30Rub),testVolume:num(f.testVolume30Rub)};
}
/** Dedicated admin transport. The host supplies a private gateway, not the
 * user API. No stage secret, Firebase token, storage or public URL here. */
function campaignArchive(v:unknown,campaignId:string):CampaignArchiveState{
 const r=obj(v);if(r.campaignId!==campaignId||!Array.isArray(r.manifest)||r.manifest.length>8)throw invalid();
 const manifest=r.manifest.map(x=>{const a=obj(x);return {id:hex64(a.id),sha256:hex64(a.sha256),bytes:integer(a.bytes,12,524288),isCover:bool(a.isCover)};});
 if(new Set(manifest.map(x=>x.id)).size!==manifest.length)throw invalid();
 const c=r.confirmation===null?null:obj(r.confirmation);
 return {campaignId,endsAt:date(r.endsAt),eligible:bool(r.eligible),manifest,confirmation:c?{id:uuid(c.id),reference:str(c.reference,300),confirmedBy:str(c.confirmedBy,320),confirmedAt:date(c.confirmedAt)}:null};
}
function campaignVideoArchive(v:unknown,campaignId:string):CampaignVideoArchiveState{
 const r=obj(v);if(r.campaignId!==campaignId||!Array.isArray(r.manifest)||r.manifest.length>2)throw invalid();
 const manifest=r.manifest.map(x=>{const a=obj(x);return {id:hex64(a.id),sha256:hex64(a.sha256),bytes:integer(a.bytes,16,8388608),isSelected:bool(a.isSelected)};});
 if(new Set(manifest.map(x=>x.id)).size!==manifest.length)throw invalid();
 const c=r.confirmation===null?null:obj(r.confirmation);
 return {campaignId,endsAt:date(r.endsAt),eligible:bool(r.eligible),manifest,confirmation:c?{id:uuid(c.id),reference:str(c.reference,300),confirmedBy:str(c.confirmedBy,320),confirmedAt:date(c.confirmedAt)}:null};
}
function campaignVideo(v:unknown,campaignId:string):CampaignVideo{
 const r=obj(v);if(r.campaignId!==campaignId||r.mimeType!=='video/mp4')throw invalid();
 return {id:hex64(r.id),campaignId,bytes:integer(r.bytes,16,8388608),createdAt:date(r.createdAt),mimeType:'video/mp4',isSelected:bool(r.isSelected)};
}
function campaignImage(v:unknown,campaignId:string):CampaignImage{
 const r=obj(v);if(r.campaignId!==campaignId)throw invalid();
 return {id:hex64(r.id),campaignId,width:integer(r.width,1,1600),height:integer(r.height,1,1600),bytes:integer(r.bytes,12,524288),createdAt:date(r.createdAt),isCover:bool(r.isCover)};
}
export type BoxPolicyInput={revision:number;trialDays:number;goals:number[];monthlyKopecks:number};
function parsePolicy(value:unknown){
 const r=obj(value),plan=parseBoxGoals(r.trialDays,r.goals);
 return {...plan,revision:integer(r.revision,1,2147483647),monthlyKopecks:integer(r.monthlyKopecks,0,10000000000),
  spentKopecks:integer(r.spentKopecks,0,Number.MAX_SAFE_INTEGER),remainingKopecks:integer(r.remainingKopecks,0,10000000000),unknown:integer(r.unknown,0,Number.MAX_SAFE_INTEGER)};
}
export function createRussianAdminClient({request,now=Date.now}:{request:RussianTransport;now?:()=>number}){
 let session:Session|null=null,generation=0,challenge:string|null=null;
 const pending=new Map<string,string>();
 function clear(){session=null;challenge=null;generation++;pending.clear();}
 function current(){if(session&&Date.parse(session.expiresAt)<=now())clear();return session;}
 function check(epoch:number){if(epoch!==generation)throw Error('Сессия администратора изменилась.');}
 async function call(path:string,body:Record<string,unknown>|null,token:string|null,epoch:number,signal?:AbortSignal,detached=false,image=false as false|true|'webp'){
  const c=new AbortController(),abort=()=>c.abort();
  if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,20000);
  const guard=()=>{if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');if(!detached)check(epoch);};
  try{
   guard();
   const response=await request(path,{method:body===null?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body===null?{}:{'Content-Type':'application/json'})},...(body===null?{}:{body:JSON.stringify(body)}),signal:c.signal,cache:'no-store',redirect:'error'});
   guard();
   if(image&&response.ok){
    if(!(image==='webp'?/^image\/webp(?:;|$)/i:/^image\/jpeg(?:;|$)/i).test(response.headers.get('content-type')||''))throw invalid();
    const blob=await response.blob();guard();
    if(blob.size<4||blob.size>10*1024*1024)throw invalid();
    const bytes=new Uint8Array(await blob.slice(0,image==='webp'?12:3).arrayBuffer());guard();
    if(image==='webp'?blob.size>524288||String.fromCharCode(...bytes.slice(0,4))!=='RIFF'||String.fromCharCode(...bytes.slice(8,12))!=='WEBP':bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)throw invalid();
    return {blob} as Record<string,unknown>;
   }
   if(!response.headers.get('content-type')?.toLowerCase().includes('application/json'))throw invalid();
   const value=obj(await response.json());guard();
   if(!response.ok){if(response.status===401&&token&&!detached)clear();throw new RussianAdminError(response.status,typeof value.error==='string'?value.error:'UNAVAILABLE');}
   return value;
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
 }
 async function admin(path:string,body:Record<string,unknown>|null,signal?:AbortSignal,jpeg:false|true|'webp'=false){
  const s=current();if(!s)throw new RussianAdminError(401,'ADMIN_ACCESS_DENIED');
  const epoch=generation,r=await call(path,body,s.token,epoch,signal,false,jpeg);check(epoch);
  if(current()!==s)throw new RussianAdminError(401,'ADMIN_ACCESS_DENIED');return r;
 }
 async function mutation(path:string,body:Record<string,unknown>,signal?:AbortSignal,keyField:'requestId'|'id'='requestId',validate?:(response:Record<string,unknown>)=>void){
  if(!current())throw new RussianAdminError(401,'ADMIN_ACCESS_DENIED');
  const key=JSON.stringify([path,body]),epoch=generation;
  // Same payload retries keep the key after uncertain network/server failures.
  let requestId=pending.get(key);
  if(!requestId){if(pending.size>=40)throw Error('Слишком много неподтверждённых операций. Проверьте журнал.');requestId=uuid(crypto.randomUUID());pending.set(key,requestId);}
  try{const r=await admin(path,{...body,[keyField]:requestId},signal);check(epoch);validate?.(r);pending.delete(key);return r;}
  catch(e){if(epoch===generation&&e instanceof RussianAdminError&&[400,403,404,409].includes(e.status))pending.delete(key);throw e;}
 }
 return {
  getSession(){const s=current();return s?{email:s.email,expiresAt:s.expiresAt}:null;},
  async requestOtp(email:string,password:string,signal?:AbortSignal){
   if(current())throw Error('Сначала завершите текущую сессию.');
   const normalized=email.trim().toLowerCase();
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)||normalized.length>320||password.length<12||password.length>1024)throw Error('Проверьте почту и пароль.');
   clear();const epoch=generation;
   const r=await call('/auth/request-otp',{email:normalized,password},null,epoch,signal);
   check(epoch);const expiresAt=date(r.expiresAt),retryAfterSeconds=integer(r.retryAfterSeconds,1,600);
   challenge=normalized;return {expiresAt,retryAfterSeconds};
  },
  async verifyOtp(code:string,signal?:AbortSignal){
   if(!challenge||!/^\d{4}$/.test(code)||current())throw Error('Запросите код и введите 4 цифры.');
   const email=challenge,epoch=++generation;
   const r=await call('/auth/verify-otp',{email,code},null,epoch,signal);
   const token=str(r.sessionId,64),expiresAt=date(r.expiresAt);
   if(!/^[a-f0-9]{64}$/.test(token)||Date.parse(expiresAt)<=now())throw invalid();
   // Verify the independent server session before exposing the admin UI.
   const verified=await call('/auth/session',null,token,epoch,signal);
   if(verified.authorized!==true||verified.email!==email||date(verified.expiresAt)!==expiresAt)throw invalid();
   check(epoch);session={token,email,expiresAt};challenge=null;return {email,expiresAt};
  },
  async logout(){
   const s=current();clear();
   if(s)await call('/auth/revoke',{},s.token,generation,undefined,true);
  },
  reset(){clear();},
  async reports(input:{status:ReportStatus|'all';cursor:ReportCursor|null},signal?:AbortSignal){
   const r=await admin('/reports/list',{...input,limit:20},signal);
   if(!Array.isArray(r.items)||r.items.length>20)throw invalid();
   const items=r.items.map(reportRow),c=r.nextCursor===null?null:obj(r.nextCursor);
   return {items,nextCursor:c?{id:hex64(c.id),createdAt:date(c.createdAt)}:null};
  },
  async reportDetail(row:ReportRow,signal?:AbortSignal){
   const r=await admin('/reports/detail',{reportId:hex64(row.id),revision:integer(row.revision,1,Number.MAX_SAFE_INTEGER)},signal),item=reportRow(r);
   if(item.id!==row.id||item.revision!==row.revision||!Array.isArray(r.excerpt)||(item.source==='meeting'?r.excerpt.length!==0:r.excerpt.length<1||r.excerpt.length>5))throw invalid();
   const excerpt=r.excerpt.map(v=>{const m=obj(v);return {senderId:id(m.senderId,128),text:optionalText(m.text,1000),createdAt:date(m.createdAt),deletedAt:optionalDate(m.deletedAt)};});
   const m=r.cityModeration==null?null:obj(r.cityModeration);if(m&&((item.source!=='city'&&item.source!=='training')||typeof m.hidden!=='boolean'))throw invalid();
   const cityModeration=m?{hidden:m.hidden as boolean,revision:integer(m.revision,1,Number.MAX_SAFE_INTEGER)}:null;
   return {...item,details:optionalText(r.details,800),reviewNote:optionalText(r.reviewNote,500),meetingResponse:optionalText(r.meetingResponse??'',500),meetingAppeal:optionalText(r.meetingAppeal??'',500),meetingBothAttested:r.meetingBothAttested===true,excerpt,cityModeration};
  },
  async moderateCityMessage(row:ReportRow,messageRevision:number,hidden:boolean,note:string,signal?:AbortSignal){
   if((row.source!=='city'&&row.source!=='training')||!['reviewing','resolved'].includes(row.status)||typeof hidden!=='boolean'||note.trim().length<5)throw invalid();
   const r=await admin('/reports/moderate-message',{reportId:hex64(row.id),revision:integer(row.revision,1,Number.MAX_SAFE_INTEGER),messageRevision:integer(messageRevision,1,Number.MAX_SAFE_INTEGER),hidden,note:str(note.trim(),500)},signal);
   if(r.ok!==true||r.hidden!==hidden||r.revision!==messageRevision+1&&r.revision!==messageRevision)throw invalid();
   return {hidden,revision:integer(r.revision,1,Number.MAX_SAFE_INTEGER)};
  },
  async reviewReport(row:ReportRow,status:Exclude<ReportStatus,'new'>,note:string,signal?:AbortSignal){
   if(!(row.status==='new'&&status==='reviewing'||row.status==='reviewing'&&['resolved','dismissed'].includes(status))||note.trim().length<5)throw invalid();
   const r=await admin('/reports/review',{reportId:hex64(row.id),revision:integer(row.revision,1,Number.MAX_SAFE_INTEGER),status,note:str(note.trim(),500)},signal),next=reportRow(r.report);
   if(r.ok!==true||next.id!==row.id||next.status!==status||next.revision!==row.revision+1)throw invalid();return next;
  },
  async catalogPhotoPreview(assetId:string,signal?:AbortSignal){const r=await admin('/catalog/photos/preview',{id:hex64(assetId)},signal,'webp');if(!(r.blob instanceof Blob))throw invalid();return r.blob;},
  async uploadCatalogPhoto(file:File,signal?:AbortSignal,eventPoster=false){
   const s=current();if(!s)throw new RussianAdminError(401,'ADMIN_ACCESS_DENIED');if(!['image/jpeg','image/png','image/webp'].includes(file.type)||!file.size||file.size>10*1024*1024)throw Error('Выберите JPEG, PNG или WebP до 10 МБ.');
   const epoch=generation,c=new AbortController(),abort=()=>c.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,35000);
   try{if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');const response=await request(eventPoster?'/events/poster/upload':'/catalog/photos/upload',{method:'POST',headers:{Authorization:'Bearer '+s.token,'Content-Type':file.type},body:file,signal:c.signal,cache:'no-store',redirect:'error'});check(epoch);if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');if(!response.headers.get('content-type')?.includes('application/json'))throw invalid();const r=obj(await response.json());check(epoch);if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');if(!response.ok){if(response.status===401)clear();throw new RussianAdminError(response.status,typeof r.error==='string'?r.error:'UNAVAILABLE');}if(current()!==s)throw new RussianAdminError(401,'ADMIN_ACCESS_DENIED');const assetId=hex64(r.id);if(r.path!=='/catalog-photos/asset-'+assetId+'.webp')throw invalid();return {id:assetId,path:r.path as string,width:integer(r.width,1,1600),height:integer(r.height,1,1600),bytes:integer(r.bytes,12,524288)};}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  },
  async uploadCampaignImage(campaignId:string,file:File,signal?:AbortSignal){
   const s=current();if(!s)throw new RussianAdminError(401,'ADMIN_ACCESS_DENIED');if(!['image/jpeg','image/png','image/webp'].includes(file.type)||!file.size||file.size>10*1024*1024)throw Error('Выберите JPEG, PNG или WebP до 10 МБ.');
   const epoch=generation,c=new AbortController(),abort=()=>c.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,35000);
   try{if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');const response=await request('/partners/campaign-images/upload/'+id(campaignId),{method:'POST',headers:{Authorization:'Bearer '+s.token,'Content-Type':file.type},body:file,signal:c.signal,cache:'no-store',redirect:'error'});check(epoch);if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');if(!response.headers.get('content-type')?.includes('application/json'))throw invalid();const r=obj(await response.json());check(epoch);if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');if(!response.ok){if(response.status===401)clear();throw new RussianAdminError(response.status,typeof r.error==='string'?r.error:'UNAVAILABLE');}if(current()!==s)throw new RussianAdminError(401,'ADMIN_ACCESS_DENIED');return campaignImage(r,campaignId);}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  },
  async uploadCampaignVideo(campaignId:string,file:File,signal?:AbortSignal){
   const s=current();if(!s)throw new RussianAdminError(401,'ADMIN_ACCESS_DENIED');if(file.type!=='video/mp4'||!file.size||file.size>25*1024*1024)throw Error('Выберите MP4 до 25 МБ.');
   const epoch=generation,c=new AbortController(),abort=()=>c.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,150000);
   try{if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');const response=await request('/partners/campaign-videos/upload/'+id(campaignId),{method:'POST',headers:{Authorization:'Bearer '+s.token,'Content-Type':file.type},body:file,signal:c.signal,cache:'no-store',redirect:'error'});check(epoch);if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');if(!response.headers.get('content-type')?.includes('application/json'))throw invalid();const r=obj(await response.json());check(epoch);if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');if(!response.ok){if(response.status===401)clear();throw new RussianAdminError(response.status,typeof r.error==='string'?r.error:'UNAVAILABLE');}if(current()!==s)throw new RussianAdminError(401,'ADMIN_ACCESS_DENIED');return campaignVideo(r,campaignId);}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  },
  async campaignVideos(campaignId:string,signal?:AbortSignal){
   const r=await admin('/partners/campaign-videos/list',{campaignId:id(campaignId)},signal);
   if(!Array.isArray(r.items)||r.items.length>2)throw invalid();
   const items=r.items.map(v=>campaignVideo(v,campaignId));if(new Set(items.map(x=>x.id)).size!==items.length)throw invalid();return items;
  },
  async selectCampaignVideo(campaignId:string,assetId:string,signal?:AbortSignal){
   const r=campaignVideo(await admin('/partners/campaign-videos/select',{campaignId:id(campaignId),id:hex64(assetId)},signal),campaignId);
   if(r.id!==assetId||!r.isSelected)throw invalid();return r;
  },
  async campaignVideoArchiveStatus(campaignId:string,signal?:AbortSignal){return campaignVideoArchive(await admin('/partners/campaign-videos/archive-status',{campaignId:id(campaignId)},signal),campaignId);},
  async confirmCampaignVideoArchive(state:CampaignVideoArchiveState,reference:string,signal?:AbortSignal){
   const next=campaignVideoArchive(await admin('/partners/campaign-videos/confirm-archive',{campaignId:id(state.campaignId),endsAt:state.endsAt,manifest:state.manifest,reference:str(reference.trim(),300),confirmed:true},signal),state.campaignId);
   if(!next.confirmation)throw invalid();return next;
  },
  async campaignVideoSummary(signal?:AbortSignal):Promise<CampaignVideoSummary>{
   const r=await admin('/partners/campaign-videos/summary',{},signal),quotaBytes=integer(r.quotaBytes,1,64*1024*1024);
   const count=integer(r.count,0,Number.MAX_SAFE_INTEGER),bytes=integer(r.bytes,0,quotaBytes),raw=obj(r.states);
   if(r.automaticDeletion!==false)throw invalid();
   const states=Object.fromEntries((['protected','grace','awaiting_archive','review_candidate'] as const).map(key=>{const x=obj(raw[key]);return [key,{count:integer(x.count,0,count),bytes:integer(x.bytes,0,bytes)}];})) as CampaignImageSummary['states'];
   if(Object.values(states).reduce((n,x)=>n+x.count,0)!==count||Object.values(states).reduce((n,x)=>n+x.bytes,0)!==bytes)throw invalid();
   return {count,bytes,quotaBytes,graceDays:integer(r.graceDays,1,365),asOf:date(r.asOf),states,automaticDeletion:false};
  },
  async campaignVideoPreview(campaignId:string,assetId:string,signal?:AbortSignal){
   const s=current();if(!s)throw new RussianAdminError(401,'ADMIN_ACCESS_DENIED');
   const epoch=generation,c=new AbortController(),abort=()=>c.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,35000);
   const guard=()=>{check(epoch);if(c.signal.aborted)throw new DOMException('Запрос отменён','AbortError');if(current()!==s)throw new RussianAdminError(401,'ADMIN_ACCESS_DENIED');};
   try{
    guard();const r=await request('/partners/campaign-videos/preview',{method:'POST',headers:{Authorization:'Bearer '+s.token,'Content-Type':'application/json'},body:JSON.stringify({campaignId:id(campaignId),id:hex64(assetId)}),signal:c.signal,cache:'no-store',redirect:'error'});guard();
    if(!r.ok){if(r.status===401)clear();throw new RussianAdminError(r.status,'UNAVAILABLE');}
    if(!/^video\/mp4(?:;|$)/i.test(r.headers.get('content-type')||'')||!r.body)throw invalid();
    const reader=r.body.getReader(),chunks:Uint8Array<ArrayBuffer>[]= [];let size=0;
    try{while(true){const {done,value}=await reader.read();guard();if(done)break;size+=value.byteLength;if(size>8388608){await reader.cancel();throw invalid();}chunks.push(new Uint8Array(value));}}finally{reader.releaseLock();}
    if(size<16)throw invalid();const blob=new Blob(chunks,{type:'video/mp4'}),head=new Uint8Array(await blob.slice(0,16).arrayBuffer());guard();
    if(String.fromCharCode(...head.slice(4,8))!=='ftyp')throw invalid();return blob;
   }finally{clearTimeout(timer);c.abort();signal?.removeEventListener('abort',abort);}
  },
  async campaignArchiveStatus(campaignId:string,signal?:AbortSignal){return campaignArchive(await admin('/partners/campaign-images/archive-status',{campaignId:id(campaignId)},signal),campaignId);},
  async confirmCampaignArchive(state:CampaignArchiveState,reference:string,signal?:AbortSignal){
   const next=campaignArchive(await admin('/partners/campaign-images/confirm-archive',{campaignId:id(state.campaignId),endsAt:state.endsAt,manifest:state.manifest,reference:str(reference.trim(),300),confirmed:true},signal),state.campaignId);
   if(!next.confirmation)throw invalid();return next;
  },
  async campaignMediaHistory(kind:'all'|CampaignMediaKind,after:CampaignMediaCursor|null,signal?:AbortSignal):Promise<CampaignMediaHistory>{
   const mediaKind=(v:unknown):CampaignMediaKind=>{if(v!=='image'&&v!=='video')throw invalid();return v;};
   const r=await admin('/partners/campaign-media/retirement-history',{kind,after:after?{kind:mediaKind(after.kind),id:uuid(after.id)}:null,limit:20},signal),t=obj(r.totals);
   if(!Array.isArray(r.items)||r.items.length>20)throw invalid();
   const items=r.items.map(value=>{const x=obj(value),k=mediaKind(x.kind);if(kind!=='all'&&kind!==k)throw invalid();return {kind:k,confirmationId:uuid(x.confirmationId),campaignId:id(x.campaignId),campaignName:str(x.campaignName,180),retiredAt:date(x.retiredAt),fileCount:integer(x.fileCount,1,k==='image'?8:2),contentBytes:integer(x.contentBytes,k==='image'?12:16,k==='image'?4194304:16777216)};});
   const n=r.nextCursor===null?null:obj(r.nextCursor),nextCursor=n?{kind:mediaKind(n.kind),id:uuid(n.id)}:null,last=items.at(-1);
   if(new Set(items.map(x=>x.kind+':'+x.confirmationId)).size!==items.length||nextCursor&&(nextCursor.kind!==last?.kind||nextCursor.id!==last?.confirmationId||nextCursor.kind===after?.kind&&nextCursor.id===after.id))throw invalid();
   const max=Number.MAX_SAFE_INTEGER,operations=integer(t.operations,items.length,max),campaigns=integer(t.campaigns,new Set(items.map(x=>x.campaignId)).size,operations),images=integer(t.images,items.filter(x=>x.kind==='image').reduce((n,x)=>n+x.fileCount,0),max),videos=integer(t.videos,items.filter(x=>x.kind==='video').reduce((n,x)=>n+x.fileCount,0),max),imageBytes=integer(t.imageBytes,items.filter(x=>x.kind==='image').reduce((n,x)=>n+x.contentBytes,0),max),videoBytes=integer(t.videoBytes,items.filter(x=>x.kind==='video').reduce((n,x)=>n+x.contentBytes,0),max),contentBytes=integer(t.contentBytes,0,max);
   if(imageBytes+videoBytes!==contentBytes||operations>images+videos)throw invalid();
   return {asOf:date(r.asOf),graceDays:integer(r.graceDays,1,365),totals:{operations,campaigns,images,videos,imageBytes,videoBytes,contentBytes},items,nextCursor};
  },
  async campaignRetirementHistory(after:string|null,signal?:AbortSignal):Promise<CampaignRetirementReport>{
   const r=await admin('/partners/campaign-images/retirement-history',{after:after===null?null:uuid(after),limit:20},signal),totals=obj(r.totals);
   if(!Array.isArray(r.items)||r.items.length>20)throw invalid();
   const items=r.items.map(value=>{const x=obj(value);return {confirmationId:uuid(x.confirmationId),campaignId:id(x.campaignId),campaignName:str(x.campaignName,180),retiredAt:date(x.retiredAt),imageCount:integer(x.imageCount,1,8),contentBytes:integer(x.contentBytes,12,4194304)};});
   const nextCursor=r.nextCursor===null?null:uuid(r.nextCursor);
   if(new Set(items.map(x=>x.confirmationId)).size!==items.length||nextCursor!==null&&(nextCursor===after||nextCursor!==items.at(-1)?.confirmationId))throw invalid();
   return {asOf:date(r.asOf),graceDays:integer(r.graceDays,1,365),totals:{campaigns:integer(totals.campaigns,items.length,Number.MAX_SAFE_INTEGER),images:integer(totals.images,items.reduce((n,x)=>n+x.imageCount,0),Number.MAX_SAFE_INTEGER),contentBytes:integer(totals.contentBytes,items.reduce((n,x)=>n+x.contentBytes,0),Number.MAX_SAFE_INTEGER)},items,nextCursor};
  },
  async campaignImageSummary(signal?:AbortSignal):Promise<CampaignImageSummary>{
   const r=await admin('/partners/campaign-images/summary',{},signal),quotaBytes=integer(r.quotaBytes,1,Number.MAX_SAFE_INTEGER);
   const count=integer(r.count,0,Number.MAX_SAFE_INTEGER),bytes=integer(r.bytes,0,quotaBytes),raw=obj(r.states);
   if(r.automaticDeletion!==false)throw invalid();
   const states=Object.fromEntries((['protected','grace','awaiting_archive','review_candidate'] as const).map(key=>{const x=obj(raw[key]);return [key,{count:integer(x.count,0,count),bytes:integer(x.bytes,0,bytes)}];})) as CampaignImageSummary['states'];
   if(Object.values(states).reduce((n,x)=>n+x.count,0)!==count||Object.values(states).reduce((n,x)=>n+x.bytes,0)!==bytes)throw invalid();
   return {count,bytes,quotaBytes,graceDays:integer(r.graceDays,1,365),asOf:date(r.asOf),states,automaticDeletion:false};
  },
  async campaignImages(campaignId:string,signal?:AbortSignal){
   const r=await admin('/partners/campaign-images/list',{campaignId:id(campaignId)},signal);
   if(!Array.isArray(r.items)||r.items.length>8)throw invalid();
   const items=r.items.map(v=>campaignImage(v,campaignId));if(new Set(items.map(x=>x.id)).size!==items.length)throw invalid();return items;
  },
  async selectCampaignCover(campaignId:string,assetId:string,signal?:AbortSignal){
   const r=campaignImage(await admin('/partners/campaign-images/cover',{campaignId:id(campaignId),id:hex64(assetId)},signal),campaignId);
   if(r.id!==assetId||!r.isCover)throw invalid();return r;
  },
  async campaignImagePreview(campaignId:string,assetId:string,signal?:AbortSignal){
   const r=await admin('/partners/campaign-images/preview',{campaignId:id(campaignId),id:hex64(assetId)},signal,'webp');
   if(!(r.blob instanceof Blob)||r.blob.size>524288)throw invalid();return r.blob;
  },
  async partnerApplications(status:PartnerApplicationStatus,after:PartnerApplicationCursor|null=null,signal?:AbortSignal){return parseAdminPartnerApplications(await admin('/partners/applications/list',{status,after},signal));},
  async reviewPartnerApplication(input:{id:string;revision:number;decision:'approved'|'declined';response:string;confirmedOwnership:boolean;existingSubjectId:string|null},signal?:AbortSignal){
   const r=parsePartnerApplication(await admin('/partners/applications/review',input,signal));if(r.id!==input.id||r.status!==input.decision||r.revision!==input.revision+1)throw invalid();return r;
  },
  async partnerAdRequests(status:AdStatus|'all',after:AdCursor|null,signal?:AbortSignal){
   const r=await admin('/partners/ad-requests/list',{status,after},signal);
   if(!Array.isArray(r.items)||r.items.length>20)throw invalid();
   const items:AdminAdRequest[]=r.items.map(value=>{const x=obj(value),request=parseAdRequest(x);if(status!=='all'&&request.status!==status)throw invalid();return {...request,ownerUserId:id(x.ownerUserId,128),label:str(x.label,180)};});
   const cursor=r.nextCursor===null?null:obj(r.nextCursor),nextCursor=cursor?{id:adId(cursor.id),createdAt:date(cursor.createdAt)}:null;
   if(nextCursor&&JSON.stringify(nextCursor)===JSON.stringify(after)||new Set(items.map(x=>x.id)).size!==items.length)throw invalid();return {items,nextCursor};
  },
  async reviewPartnerAd(row:AdminAdRequest,status:Exclude<AdStatus,'new'>,response:string,signal?:AbortSignal){
   const next=parseAdRequest(await admin('/partners/ad-requests/review',{id:adId(row.id),revision:row.revision,status,response:str(response.trim(),1000)},signal));
   if(next.id!==row.id||next.revision!==row.revision+1||next.status!==status)throw invalid();return next;
  },
  async partnerDraftMediaList(kind:'image'|'video',state:PartnerDraftMediaState,after:string|null,signal?:AbortSignal){
   const validId=(v:unknown)=>{const x=str(v,64);if(!(kind==='image'?/^[a-f0-9]{64}$/:/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/).test(x))throw invalid();return x;};
   const r=await admin('/partners/draft-media/list',{kind,state,after:after===null?null:validId(after),limit:20},signal);
   if(r.mode!=='read_only'||r.automaticDeletion!==false||!Array.isArray(r.items)||r.items.length>20)throw invalid();
   const items:PartnerDraftMediaRow[]=r.items.map(v=>{const x=obj(v);if(x.kind!==kind||x.state!==state)throw invalid();return {kind,state,id:validId(x.id),bytes:integer(x.bytes,0,Number.MAX_SAFE_INTEGER),createdAt:date(x.createdAt),detachedAt:x.detachedAt===null?null:date(x.detachedAt)};});
   if(items.some((x,i)=>i===0?after!==null&&x.id<=after:x.id<=items[i-1]!.id))throw invalid();
   const nextCursor=r.nextCursor===null?null:validId(r.nextCursor);
   if(nextCursor!==null&&(items.length!==20||nextCursor!==items.at(-1)?.id))throw invalid();
   return {items,nextCursor,asOf:date(r.asOf)};
  },
  async partnerDraftMediaSummary(signal?:AbortSignal):Promise<PartnerDraftMediaSummary>{
   const r=await admin('/partners/draft-media/summary',{},signal),k=obj(r.kinds);
   if(r.mode!=='read_only'||r.automaticDeletion!==false)throw invalid();
   const parse=(v:unknown)=>{const x=obj(v),states=obj(x.states),count=integer(x.count,0,Number.MAX_SAFE_INTEGER),bytes=integer(x.bytes,0,Number.MAX_SAFE_INTEGER);
    const parsed=Object.fromEntries((['referenced','protected','grace','review_candidate'] as const).map(key=>{const r=obj(states[key]);return [key,{count:integer(r.count,0,count),bytes:integer(r.bytes,0,bytes)}];})) as PartnerDraftMediaSummary['kinds']['image']['states'];
    if(Object.values(parsed).reduce((n,x)=>n+x.count,0)!==count||Object.values(parsed).reduce((n,x)=>n+x.bytes,0)!==bytes)throw invalid();
    return {count,bytes,states:parsed};
   };
   return {asOf:date(r.asOf),graceDays:integer(r.graceDays,1,365),mode:'read_only',automaticDeletion:false,kinds:{image:parse(k.image),video:parse(k.video)}};
  },
  async partnerMediaInventory(state:PartnerMediaState|'all',after:string|null,signal?:AbortSignal):Promise<PartnerMediaReport>{
   const path=(v:unknown)=>{const value=str(v,512);if(!/^\/catalog-photos\/partners\/[a-z0-9_-]+\.(?:webp|jpe?g|png|mp4)$/.test(value))throw invalid();return value;};
   const r=await admin('/partners/media-inventory',{state,after:after===null?null:path(after),limit:20},signal);
   if(r.mode!=='read_only'||!Array.isArray(r.items)||r.items.length>20)throw invalid();
   const total=integer(r.total,0,Number.MAX_SAFE_INTEGER),protectedCount=integer(r.protected,0,total),awaitingArchive=integer(r.awaitingArchive,0,total),reviewCandidates=integer(r.reviewCandidates,0,total);
   if(protectedCount+awaitingArchive+reviewCandidates!==total)throw invalid();
   const items:PartnerMediaRow[]=r.items.map(v=>{const x=obj(v),st=x.state;
    if(st!=='protected'&&st!=='awaiting_archive'&&st!=='review_candidate'||state!=='all'&&st!==state||x.automaticDeletion!==false||!Array.isArray(x.campaignIds)||x.campaignIds.length>20||!Array.isArray(x.reasons)||x.reasons.length>8)throw invalid();
    const reasons=x.reasons.map(v=>str(v,50));if(reasons.some(v=>!['invalid_schedule','retention_hold','unpublished','current_or_scheduled','grace_period','catalogue_reference','archive_not_confirmed'].includes(v)))throw invalid();
    return {path:path(x.path),campaignIds:x.campaignIds.map(v=>id(v)),campaignCount:integer(x.campaignCount,x.campaignIds.length,Number.MAX_SAFE_INTEGER),state:st,reasons,automaticDeletion:false};
   });
   const nextCursor=r.nextCursor===null?null:path(r.nextCursor);
   if(nextCursor===after&&after!==null||new Set(items.map(x=>x.path)).size!==items.length)throw invalid();
   return {asOf:date(r.asOf),graceDays:integer(r.graceDays,1,365),mode:'read_only',total,protected:protectedCount,awaitingArchive,reviewCandidates,items,nextCursor};
  },
  async partners(after:string|null,signal?:AbortSignal){
   const r=await admin('/partners/list',{after:after===null?null:id(after),limit:20},signal);
   if(!Array.isArray(r.items)||r.items.length>20)throw invalid();
   const items:AdminPartnerRow[]=r.items.map(value=>{const x=obj(value),status=x.status;if(status!=='draft'&&status!=='expired'&&status!=='scheduled'&&status!=='active'&&status!=='review')throw invalid();return {id:id(x.id),name:str(x.name,100),offerTitle:str(x.offerTitle,120),priority:integer(x.priority,0,100),status,startsAt:date(x.startsAt),endsAt:date(x.endsAt),isAdvertising:bool(x.isAdvertising),complianceReady:bool(x.complianceReady),visible:bool(x.visible)};});
   const nextCursor=r.nextCursor===null?null:id(r.nextCursor);if(nextCursor&&nextCursor===after||new Set(items.map(x=>x.id)).size!==items.length)throw invalid();
   return {items,nextCursor};
  },
  async officialTrainings(input:{city:'spb'|'khb';status:'all'|OfficialTrainingStatus;after:string|null},signal?:AbortSignal){
   const r=await admin('/official-trainings/list',input,signal);if(!Array.isArray(r.items)||r.items.length>30)throw invalid();const items=r.items.map(officialTrainingRow),nextCursor=r.nextCursor===null?null:id(r.nextCursor,160);
   if(items.some(x=>x.city!==input.city||input.status!=='all'&&x.status!==input.status)||new Set(items.map(x=>x.id)).size!==items.length||nextCursor&&nextCursor!==items.at(-1)?.id)throw invalid();return {items,nextCursor};
  },
  async createOfficialTrainings(input:{requestId:string;training:OfficialTrainingDraft;repeatWeeks:number},signal?:AbortSignal){
   const r=await admin('/official-trainings/create',{requestId:uuid(input.requestId),training:officialTrainingDraft(input.training),repeatWeeks:integer(input.repeatWeeks,1,8)},signal);
   if(!Array.isArray(r.items)||r.items.length!==input.repeatWeeks)throw invalid();const items=r.items.map(officialTrainingRow);if(items.some(x=>x.seriesId!==input.requestId||x.city!==input.training.city)||new Set(items.map(x=>x.id)).size!==items.length)throw invalid();return items;
  },
  async updateOfficialTraining(input:{id:string;revision:number;training:OfficialTrainingDraft;reason:string},signal?:AbortSignal){
   const r=officialTrainingRow(await admin('/official-trainings/update',{id:id(input.id,160),revision:integer(input.revision,1,Number.MAX_SAFE_INTEGER),training:officialTrainingDraft(input.training),reason:str(input.reason.trim(),300),confirmed:true},signal));if(r.id!==input.id||r.revision!==input.revision+1)throw invalid();return r;
  },
  async officialTrainingAction(input:{id:string;revision:number;operation:'publish'|'cancel'|'complete';reason:string},signal?:AbortSignal){
   if(!['publish','cancel','complete'].includes(input.operation))throw invalid();const r=officialTrainingRow(await admin('/official-trainings/action',{id:id(input.id,160),revision:integer(input.revision,1,Number.MAX_SAFE_INTEGER),operation:input.operation,reason:str(input.reason.trim(),300),confirmed:true},signal));if(r.id!==input.id||r.revision!==input.revision+1||r.status!==({publish:'published',cancel:'cancelled',complete:'completed'} as const)[input.operation])throw invalid();return r;
  },
  async cityEvents(input:{city?:'spb'|'khb';status:'all'|'draft'|'published'|'archived';after:string|null},signal?:AbortSignal){
   const r=await admin('/events/list',input,signal);if(!Array.isArray(r.items)||r.items.length>30)throw invalid();
   const items=r.items.map(adminCityEvent),nextCursor=r.nextCursor===null?null:id(r.nextCursor);
   if(items.some(x=>x.city!==(input.city??'spb'))||new Set(items.map(x=>x.id)).size!==items.length||nextCursor&&nextCursor!==items.at(-1)?.id)throw invalid();return {items,nextCursor};
  },
  async mutateCityEvent(input:{city?:'spb'|'khb';id:string;revision:number;operation:AdminCityEventOperation;card?:Record<string,unknown>;notify?:boolean;officialSourceUrl?:string;checkedAt?:string},signal?:AbortSignal){
   const next=adminCityEvent(await admin('/events/mutate',{...input,id:id(input.id),revision:integer(input.revision,0,Number.MAX_SAFE_INTEGER)},signal));
   if(next.city!==(input.city??'spb')||next.id!==input.id||next.revision!==input.revision+1||next.published!==(input.operation==='publish'||input.operation==='reschedule'||input.operation==='content')||next.archived!==(input.operation==='cancel'))throw invalid();return next;
  },
  async places(input:{subjectType:AdminPlaceType;city:AdminPlaceCity;status:AdminPlaceStatus;search:string;after:string|null},signal?:AbortSignal){
   const r=await admin('/places/list',{...input,limit:20},signal);
   if(!Array.isArray(r.items)||r.items.length>20)throw invalid();
   const items=r.items.map(placeRow);
   if(items.some(p=>p.subjectType!==input.subjectType||p.city!==input.city)||new Set(items.map(p=>p.subjectId)).size!==items.length)throw invalid();
   const nextCursor=r.nextCursor===null?null:id(r.nextCursor);
   if(nextCursor&&nextCursor!==items.at(-1)?.subjectId)throw invalid();
   return {items,nextCursor};
  },
  async savePlace(input:{subjectType:AdminPlaceType;subjectId:string;city:AdminPlaceCity;revision:number;card:Record<string,unknown>;confirmedPublicConsent?:boolean},signal?:AbortSignal){
   const card=obj(input.card);
   if(typeof card.isPublished!=='boolean'||!['venue','massage','destination','rink'].includes(input.subjectType)||input.city!=='spb'&&input.city!=='khb')throw invalid();
   if(input.subjectType==='massage'&&card.providerType==='private'&&card.isPublished&&input.confirmedPublicConsent!==true)throw Error('Подтвердите согласие специалиста на публикацию.');
   const next=placeRow(await admin('/places/mutate',{subjectType:input.subjectType,subjectId:id(input.subjectId),city:input.city,revision:integer(input.revision,0,Number.MAX_SAFE_INTEGER),operation:['destination','rink'].includes(input.subjectType)?'save_details':'save',card,...(input.confirmedPublicConsent===true?{confirmedPublicConsent:true}:{})},signal));
   if(next.subjectType!==input.subjectType||next.subjectId!==input.subjectId||next.city!==input.city||next.revision!==input.revision+1||next.archived||next.published!==card.isPublished)throw invalid();
   return next;
  },
  async archivePlace(place:AdminPlace,signal?:AbortSignal){
   const next=placeRow(await admin('/places/mutate',{subjectType:place.subjectType,subjectId:id(place.subjectId),city:place.city,revision:integer(place.revision,1,Number.MAX_SAFE_INTEGER),operation:'archive'},signal));
   if(next.subjectType!==place.subjectType||next.subjectId!==place.subjectId||!next.archived||next.published||next.revision!==place.revision+1)throw invalid();return next;
  },
  async systemDiagnostics(signal?:AbortSignal){
   const r=await admin('/diagnostics/dashboard',null,signal);
   if(r.mode!=='read_only'||r.scope!=='runtime_host'||!Array.isArray(r.services)||r.services.length!==5||!Array.isArray(r.backups)||r.backups.length!==2)throw invalid();
   const n=(v:unknown)=>integer(v,0,Number.MAX_SAFE_INTEGER),nullable=(v:unknown)=>v===null?null:n(v);
   const oneOf=(v:unknown,keys:string[])=>{const k=str(v,30);if(!keys.includes(k))throw invalid();return k;};
   const resources=obj(r.resources),cpu=obj(resources.cpu),cores=nullable(cpu.cores),usagePercent=cpu.usagePercent===null?null:num(cpu.usagePercent);
   if(cores!==null&&cores<1||usagePercent!==null&&(usagePercent>100||cores===null))throw invalid();
   const capacity=(v:unknown)=>{if(v===null)return null;const x=obj(v),totalBytes=n(x.totalBytes),availableBytes=nullable(x.availableBytes);if(!totalBytes||availableBytes!==null&&availableBytes>totalBytes)throw invalid();return {totalBytes,availableBytes};};
   const services=r.services.map(v=>{const x=obj(v),status=oneOf(x.status,['ok','unavailable','unknown']),latencyMs=nullable(x.latencyMs);if((status==='ok')!==(latencyMs!==null))throw invalid();return {id:oneOf(x.id,['database','user_api','admin_api','user_ui','admin_ui']),status,latencyMs};});
   const asOf=date(r.asOf),backups=r.backups.map(v=>{const x=obj(v),completedAt=optionalDate(x.completedAt),bytes=nullable(x.bytes);if((completedAt===null)!==(bytes===null)||bytes===0||completedAt&&Date.parse(completedAt)>Date.parse(asOf)+60000)throw invalid();return {kind:oneOf(x.kind,['database','media']),completedAt,bytes};});
   if(new Set(services.map(x=>x.id)).size!==5||new Set(backups.map(x=>x.kind)).size!==2)throw invalid();
   return {asOf,resources:{cpu:{cores,usagePercent},memory:capacity(resources.memory),disk:capacity(resources.disk)},services,backups};
  },
  async storageDashboard(signal?:AbortSignal){
   const r=await admin('/storage/dashboard',null,signal);
   if(r.mode!=='read_only'||r.vpsDiskBytes!==null||!Array.isArray(r.groups)||r.groups.length!==3||!Array.isArray(r.external)||r.external.length!==3||!Array.isArray(r.jobs)||r.jobs.length!==5)throw invalid();
   const count=(v:unknown)=>integer(v,0,Number.MAX_SAFE_INTEGER);
   const oneOf=(v:unknown,keys:string[])=>{const k=str(v,30);if(!keys.includes(k))throw invalid();return k;};
   const groups=r.groups.map(v=>{const x=obj(v);return {kind:oneOf(x.kind,['catalog','campaign_image','campaign_video']),count:count(x.count),bytes:count(x.bytes)};});
   const external=r.external.map(v=>{const x=obj(v);return {state:oneOf(x.state,['live','queued','deleted']),count:count(x.count),knownBytes:count(x.knownBytes),unknownSize:count(x.unknownSize),attempted:count(x.attempted),due:count(x.due)};});
   const jobs=r.jobs.map(v=>{const x=obj(v),status=oneOf(x.status,['unknown','running','completed','warning','failed']),startedAt=optionalDate(x.startedAt),finishedAt=optionalDate(x.finishedAt);if((status==='unknown')!==(startedAt===null)||(status==='unknown'||status==='running')!==(finishedAt===null)||startedAt&&finishedAt&&Date.parse(finishedAt)<Date.parse(startedAt))throw invalid();return {job:oneOf(x.job,['feed','event','campaign_image','campaign_video','media']),status,startedAt,finishedAt};});
   if(new Set(groups.map(x=>x.kind)).size!==3||new Set(external.map(x=>x.state)).size!==3||new Set(jobs.map(x=>x.job)).size!==5||external.some(x=>x.unknownSize>x.count||x.attempted>x.count||x.due>x.count))throw invalid();
   const t=obj(r.retired);
   return {asOf:date(r.asOf),allocatedDatabaseBytes:count(r.allocatedDatabaseBytes),groups,external,jobs,retired:{events:count(t.events),eventPosters:count(t.eventPosters),eventBytes:count(t.eventBytes),staticDetached:count(t.staticDetached),feedPosts:count(t.feedPosts),campaignImageBytes:count(t.campaignImageBytes),campaignVideoBytes:count(t.campaignVideoBytes)}};
  },
  async analytics(signal?:AbortSignal){
   const r=await admin('/analytics/dashboard',null,signal),m=obj(r.metrics);
   const nullable=(v:unknown)=>v===null?null:num(v);
   const count=(v:unknown)=>integer(v,0,Number.MAX_SAFE_INTEGER);
   const nullableCount=(v:unknown)=>v===null?null:count(v);
   if(r.timezone!=='Europe/Moscow'||!Array.isArray(r.daily)||r.daily.length!==7||m.realRevenue7dRub!==null)throw invalid();
   const daily=r.daily.map(v=>{const d=obj(v),day=str(d.day,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day)))throw invalid();return {day,registrations:count(d.registrations),dau:nullableCount(d.dau),activeSeconds:nullableCount(d.activeSeconds),sessions:nullableCount(d.sessions)};});
   if(daily.some((d,i)=>i>0&&d.day<=daily[i-1]!.day))throw invalid();
   const growth=r.growth==null?null:(()=>{const x=obj(r.growth),g={newBooked7d:count(x.newBooked7d),newCredited7d:count(x.newCredited7d),attended7d:count(x.attended7d),repeated7d:count(x.repeated7d),due7d:count(x.due7d),held7d:count(x.held7d),officialUpcoming7d:count(x.officialUpcoming7d),officialDrafts:count(x.officialDrafts)};if(g.repeated7d>g.attended7d||g.held7d>g.due7d||g.newBooked7d>count(m.registrations7d)||g.newCredited7d>count(m.registrations7d))throw invalid();return g;})();
   return {generatedAt:date(r.generatedAt),trackingStartedAt:optionalDate(r.trackingStartedAt),coverageDays7d:integer(r.coverageDays7d,0,7),growth,daily,metrics:{accounts:count(m.accounts),activeAccounts:count(m.activeAccounts),premiumEntitlements:count(m.premiumEntitlements),betaFree:bool(m.betaFree),registrations7d:count(m.registrations7d),registrationsPrev7d:count(m.registrationsPrev7d),dau:nullableCount(m.dau),dauYesterday:nullableCount(m.dauYesterday),wau:nullableCount(m.wau),retentionD7:nullable(m.retentionD7),retentionCohort:count(m.retentionCohort),avgActiveMinutes7d:nullable(m.avgActiveMinutes7d),avgSessionMinutes7d:nullable(m.avgSessionMinutes7d),trainings7d:count(m.trainings7d),completedTrainingsUpdated7d:count(m.completedTrainingsUpdated7d),posts7d:count(m.posts7d),messages7d:count(m.messages7d),matchPairs7d:count(m.matchPairs7d),savedRuns7d:count(m.savedRuns7d),testVolume7dRub:num(m.testVolume7dRub),testManualReview7d:count(m.testManualReview7d),realRevenue7dRub:null}};
  },
  async moderationUsers(input:{status:'all'|'active'|'suspended';search:string;cursor:string|null},signal?:AbortSignal){
   const r=await admin('/moderation/users',{...input,limit:20},signal);
   if(!Array.isArray(r.items)||r.items.length>20)throw invalid();
   const items=r.items.map(v=>{const x=obj(v),status=x.status;if(status!=='active'&&status!=='suspended')throw invalid();return {id:id(x.id,128),name:str(x.name,180),status,suspended:bool(x.suspended),verified:bool(x.verified),premiumUntil:optionalDate(x.premiumUntil),createdAt:date(x.createdAt),revision:integer(x.revision,1,Number.MAX_SAFE_INTEGER)};});
   return {items,nextCursor:r.nextCursor===null?null:id(r.nextCursor,128)};
  },
  async setSuspension(input:{userId:string;revision:number;suspended:boolean;reason:string},signal?:AbortSignal){
   const r=await admin('/moderation/suspension',{userId:id(input.userId,128),revision:integer(input.revision,1,Number.MAX_SAFE_INTEGER),suspended:bool(input.suspended),reason:str(input.reason.trim(),300)},signal),u=obj(r.user);
   if(r.ok!==true||u.id!==input.userId||u.suspended!==input.suspended)throw invalid();return {changed:bool(r.changed)};
  },
  async moderationPosts(input:{status:'all'|'active'|'hidden'|'removed';search:string;cursor:string|null},signal?:AbortSignal){
   const r=await admin('/moderation/posts',{...input,limit:20},signal);
   if(!Array.isArray(r.items)||r.items.length>20)throw invalid();
   const items=r.items.map(v=>{const x=obj(v),status=x.status;if(status!=='active'&&status!=='hidden'&&status!=='removed')throw invalid();return {id:id(x.id),authorId:x.authorId===null?null:id(x.authorId,128),authorName:str(x.authorName,180),status,content:optionalText(x.content,10000),createdAt:date(x.createdAt),revision:integer(x.revision,1,Number.MAX_SAFE_INTEGER)};});
   return {items,nextCursor:r.nextCursor===null?null:id(r.nextCursor)};
  },
  async setPostHidden(input:{postId:string;revision:number;hidden:boolean;reason:string},signal?:AbortSignal){
   const r=await admin('/moderation/post-visibility',{postId:id(input.postId),revision:integer(input.revision,1,Number.MAX_SAFE_INTEGER),hidden:bool(input.hidden),reason:str(input.reason.trim(),300)},signal);
   if(r.ok!==true||r.id!==input.postId||r.status!==(input.hidden?'hidden':'active'))throw invalid();return {changed:bool(r.changed)};
  },
  async npdReceipts(input:{cursor:string|null;filter:'all'|'attention'|'recorded'},signal?:AbortSignal){
   if(!['all','attention','recorded'].includes(input.filter))throw invalid();
   const r=await admin('/finance/npd/list',{cursor:input.cursor===null?null:hex64(input.cursor),filter:input.filter},signal);
   if(r.mode!=='evidence_only'||!Array.isArray(r.items)||r.items.length>25)throw invalid();
   const items=r.items.map(npdRow);
   if(new Set(items.map(x=>x.id)).size!==items.length||items.some(x=>input.filter==='recorded'&&!x.receipt?.delivered||input.filter==='attention'&&x.receipt?.delivered))throw invalid();
   return {items,nextCursor:r.nextCursor===null?null:hex64(r.nextCursor)};
  },
  async recordNpdReceipt(input:{id:string;revision:number;reference:string;delivered:boolean;confirmed:boolean},signal?:AbortSignal){
   if(input.confirmed!==true)throw invalid();
   const data={id:hex64(input.id),revision:integer(input.revision,0,1000000000),reference:npdReference(input.reference),delivered:bool(input.delivered),confirmed:true};
   const row=npdRow(await admin('/finance/npd/record',data,signal));
   if(row.id!==data.id||row.receipt?.revision!==data.revision+1||row.receipt.reference!==data.reference||row.receipt.delivered!==data.delivered)throw invalid();
   return row;
  },
  async financeDashboard(days:7|30|90,signal?:AbortSignal){
   if(![7,30,90].includes(days))throw invalid();
   const r=await admin('/finance/dashboard',{days},signal);
   const fields=<K extends string>(v:unknown,keys:readonly K[]):Record<K,number>=>{const x=obj(v);return Object.fromEntries(keys.map(k=>[k,integer(x[k],0,Number.MAX_SAFE_INTEGER)])) as Record<K,number>;};
   if(r.days!==days||r.realRevenueKopecks!==null)throw invalid();
   const payments=fields(r.payments,['intents','pending','cancelled','fulfilled','manualReview','reviewCases','capturedCount','refundUnknown','testCapturedKopecks','observedRefundKopecks'] as const);
   const box=fields(r.box,['externalIssued','premiumIssued','boxPremiumDays','knownCostCount','unknownCostCount','knownCostKopecks','openReports','outstanding','partnerOutstanding','anonymizedIssued'] as const);
   const gifts=fields(r.gifts,['medalDaysIssued','medalDaysRedeemed','partnerDaysIssued','partnerDaysRedeemed','boxDaysRedeemed'] as const);
   if(payments.pending+payments.cancelled+payments.fulfilled+payments.manualReview!==payments.intents||payments.refundUnknown>payments.capturedCount||payments.observedRefundKopecks>payments.testCapturedKopecks||box.knownCostCount+box.unknownCostCount!==box.externalIssued||box.openReports>box.outstanding||box.partnerOutstanding>box.outstanding||box.anonymizedIssued>box.externalIssued)throw invalid();
   const asOf=date(r.asOf),since=date(r.since);if(Date.parse(asOf)-Date.parse(since)!==days*86400000)throw invalid();
   return {days,asOf,since,payments,box,gifts,realRevenueKopecks:null};
  },
  async financeReviews(cursor:string|null,signal?:AbortSignal){
   const r=await admin('/finance/reviews',{cursor:cursor===null?null:hex64(cursor)},signal);
   if(!Array.isArray(r.items)||r.items.length>25)throw invalid();
   const items=r.items.map(v=>{const x=obj(v),state=x.state,plan=x.plan,reason=x.reason;
    if(state!=='fulfilled'&&state!=='manual_review'||plan!=='monthly'&&plan!=='yearly'||reason!=='refund_before_fulfillment'&&reason!=='refund_after_fulfillment'&&reason!=='account_unavailable'&&reason!=='unknown')throw invalid();
    const amountKopecks=integer(x.amountKopecks,100,10000000),refundedKopecks=x.refundedKopecks===null?null:integer(x.refundedKopecks,0,amountKopecks);
    if(state==='fulfilled'&&(reason!=='refund_after_fulfillment'||!refundedKopecks))throw invalid();
    return {intentId:hex64(x.intentId),userId:x.userId===null?null:id(x.userId,128),plan,state,reason,amountKopecks,refundedKopecks,observedAt:optionalDate(x.observedAt)};
   });
   if(new Set(items.map(x=>x.intentId)).size!==items.length)throw invalid();
   return {items,nextCursor:r.nextCursor===null?null:hex64(r.nextCursor)};
  },
  async financeCosts(input:{cursor:string|null;filter:'all'|'unknown'|'issued'},signal?:AbortSignal){
   if(!['all','unknown','issued'].includes(input.filter))throw invalid();
   const r=await admin('/finance/costs',{cursor:input.cursor===null?null:uuid(input.cursor),filter:input.filter},signal);
   if(!Array.isArray(r.items)||r.items.length>25)throw invalid();
   const items=r.items.map(v=>{const x=obj(v),category=x.category;if(category!=='ticket'&&category!=='gear'&&category!=='coupon'&&category!=='certificate')throw invalid();return {id:uuid(x.id),title:str(x.title,160),category,provider:x.provider===null?null:str(x.provider,160),issuedAt:optionalDate(x.issuedAt),...parseFinanceCost(x)};});
   if(new Set(items.map(x=>x.id)).size!==items.length)throw invalid();
   return {items,nextCursor:r.nextCursor===null?null:uuid(r.nextCursor)};
  },
  async recordFinanceCost(input:{id:string;revision:number;funding:FinanceFunding;costKopecks:number|null;reason:string;confirmed:boolean},signal?:AbortSignal){
   const reason=str(input.reason.trim(),300);
   if(input.confirmed!==true||reason.length<5)throw invalid();
   const safe=financeCostValue(input.funding,input.costKopecks);
   const r=await admin('/finance/costs/record',{id:uuid(input.id),revision:integer(input.revision,0,2147483646),...safe,reason,confirmed:true},signal);
   const value=parseFinanceCost(r);
   if(r.id!==input.id||value.revision!==input.revision+1||value.funding!==safe.funding||value.costKopecks!==safe.costKopecks||value.reason!==reason)throw invalid();
   return {id:input.id,...value,changed:bool(r.changed)};
  },
  async checkoutSettings(signal?:AbortSignal){
   const r=await admin('/checkout/settings',null,signal);
   return {revision:integer(r.revision,0,2147483647),premium:bool(r.premium),business:bool(r.business),providerReady:bool(r.providerReady)};
  },
  async saveCheckoutSettings(input:{revision:number;premium:boolean;business:boolean},signal?:AbortSignal){
   const r=await admin('/checkout/settings',{revision:integer(input.revision,0,2147483646),premium:bool(input.premium),business:bool(input.business),confirmed:true},signal);
   if(r.revision!==input.revision+1||r.premium!==input.premium||r.business!==input.business)throw invalid();
   return {revision:integer(r.revision,1,2147483647),premium:bool(r.premium),business:bool(r.business),providerReady:bool(r.providerReady)};
  },
  async appLimits(signal?:AbortSignal){return parseAppLimits(await admin('/app-limits',null,signal));},
  async saveAppLimits(value:AppLimits,reason:string,signal?:AbortSignal){
   const safe=parseAppLimits(value),r=parseAppLimits(await admin('/app-limits',{...safe,confirmed:true,reason:str(reason.trim(),300)},signal));
   if(r.revision!==safe.revision+1||JSON.stringify(r.limits)!==JSON.stringify(safe.limits))throw invalid();return r;
  },
  async sportsCatalog(signal?:AbortSignal){return parseSportsCatalog(await admin('/app-sports',null,signal));},
  async saveSportsCatalog(value:SportsCatalog,reason:string,signal?:AbortSignal){
   const safe=parseSportsCatalog(value),r=parseSportsCatalog(await admin('/app-sports',{...safe,confirmed:true,reason:str(reason.trim(),300)},signal));
   if(r.revision!==safe.revision+1||JSON.stringify(r.entries)!==JSON.stringify(safe.entries))throw invalid();return r;
  },
  async appHome(signal?:AbortSignal){return parseAppHome(await admin('/app-home',null,signal));},
  async saveAppHome(value:AppHome,reason:string,signal?:AbortSignal){
   const safe=parseAppHome(value),r=parseAppHome(await admin('/app-home',{...safe,confirmed:true,reason:str(reason.trim(),300)},signal));
   if(r.revision!==safe.revision+1||JSON.stringify(r.layout)!==JSON.stringify(safe.layout)||JSON.stringify(r.notices)!==JSON.stringify(safe.notices))throw invalid();return r;
  },
  async appControls(signal?:AbortSignal){return parseUiControls(await admin('/app-controls',null,signal));},
  async saveAppControls(value:UiControls,reason:string,signal?:AbortSignal){
   const safe=parseUiControls(value),r=parseUiControls(await admin('/app-controls',{...safe,confirmed:true,reason:str(reason.trim(),300)},signal));
   if(r.revision!==safe.revision+1||JSON.stringify(r.cities)!==JSON.stringify(safe.cities))throw invalid();return r;
  },
  async presentation(signal?:AbortSignal){return parsePresentation(await admin('/presentation',null,signal));},
  async savePresentation(item:PresentationItem,reset:boolean,signal?:AbortSignal){
   const {slot,revision}=item;
   const r=await admin('/presentation',reset?{slot,revision,reset,confirmed:true}:{...item,confirmed:true},signal);
   const saved=parsePresentation({items:[r.item]})[slot];
   if(!saved||saved.revision!==revision+1)throw invalid();
   return saved;
  },
  async rewardsState(signal?:AbortSignal){
   const r=await admin('/rewards/state',null,signal);
   if(!Array.isArray(r.stock)||r.stock.length!==3)throw invalid();
   const stock=r.stock.map(v=>{const x=obj(v),tier=integer(x.tier,7,28),total=integer(x.total,0,Number.MAX_SAFE_INTEGER),available=integer(x.available,0,total);if(![7,14,28].includes(tier))throw invalid();return {tier,total,available};});
   if(new Set(stock.map(x=>x.tier)).size!==3)throw invalid();
   return {enabled:bool(r.enabled),launchAt:date(r.launchAt),stock,policy:r.policy===undefined?null:parsePolicy(r.policy)};
  },
  async saveBoxPolicy(input:BoxPolicyInput,signal?:AbortSignal){
   const plan=parseBoxGoals(input.trialDays,input.goals);
   const r=await admin('/rewards/policy',{...plan,revision:integer(input.revision,1,2147483646),monthlyKopecks:integer(input.monthlyKopecks,0,10000000000),confirmed:true},signal);
   const result=parsePolicy(r.policy);
   if(result.revision!==input.revision+1)throw invalid();
   return result;
  },
  async ascentState(signal?:AbortSignal){return ascentPage(await admin('/ascent/state',null,signal));},
  async ascentList(cursor:string,signal?:AbortSignal){return ascentPage(await admin('/ascent/list',{cursor:str(cursor,512)},signal));},
  async setAscentEnabled(enabled:boolean,signal?:AbortSignal){const r=await admin('/ascent/settings',{enabled:bool(enabled)},signal);if(r.enabled!==enabled)throw invalid();return {enabled,updatedAt:date(r.updatedAt)};},
  async setAscentMerch(userId:string,status:Exclude<AscentMerchStatus,'pending'>,signal?:AbortSignal){if(status!=='ready'&&status!=='fulfilled')throw invalid();const r=ascentItem(await admin('/ascent/merch',{userId:id(userId,128),status},signal));if(r.userId!==userId||r.merchStatus!==status)throw invalid();return r;},
  async setBoxEnabled(enabled:boolean,signal?:AbortSignal){const r=await admin('/rewards/settings',{enabled:bool(enabled)},signal);if(r.enabled!==enabled)throw invalid();return enabled;},
  async listFulfillment(input:{status:BoxFulfillmentStatus|'all';cursor:string|null;searchCode:string|null;partnerOwnerId?:string|null},signal?:AbortSignal){
   if(!['all','awaiting','needs_help','received'].includes(input.status)||input.searchCode!==null&&!/^CLAIM-[A-F0-9]{24}$/.test(input.searchCode))throw invalid();
   const r=await admin('/rewards/fulfillment/list',{status:input.status,cursor:input.cursor===null?null:uuid(input.cursor),searchCode:input.searchCode,...(input.partnerOwnerId?{partnerOwnerId:partnerId(input.partnerOwnerId)}:{})},signal);
   if(!Array.isArray(r.items)||r.items.length>25)throw invalid();
   const items:FulfillmentRow[]=r.items.map(v=>{const x=obj(v),tier=integer(x.tier,7,28),fulfillment=parseBoxFulfillment(x.fulfillment);
    if(![7,14,28].includes(tier)||fulfillment.actor==='system'||input.status!=='all'&&fulfillment.status!==input.status)throw invalid();
    return {id:uuid(x.id),userId:id(x.userId,128),tier,title:str(x.title,160),provider:x.provider===null?null:str(x.provider,160),validUntil:x.validUntil===null?null:date(x.validUntil),claimedAt:date(x.claimedAt),fulfillment};
   });
   return {items,nextCursor:r.nextCursor===null?null:uuid(r.nextCursor)};
  },
  async updateFulfillment(input:{id:string;revision:number;action:'received'|'resolved';message:string;confirmed:boolean},signal?:AbortSignal){
   const message=str(input.message.trim(),500);
   if(message.length<5||!['received','resolved'].includes(input.action)||input.action==='received'&&input.confirmed!==true)throw invalid();
   const r=await admin('/rewards/fulfillment/update',{id:uuid(input.id),revision:integer(input.revision,0,2147483646),action:input.action,message,confirmed:bool(input.confirmed)},signal);
   const fulfillment=parseBoxFulfillment(r.fulfillment);
   if(r.id!==input.id||fulfillment.actor!=='admin'||fulfillment.revision!==input.revision+1||fulfillment.status!==(input.action==='resolved'?'awaiting':'received')||fulfillment.message!==message)throw invalid();
   return {id:input.id,fulfillment,changed:bool(r.changed)};
  },
  async listTrainingIntegrity(filter:TrainingIntegrityFilter,cursor:string|null,signal?:AbortSignal){
   if(!['pending','reviewed','all'].includes(filter))throw invalid();
   const r=await admin('/rewards/integrity/list',{filter,cursor:cursor===null?null:uuid(cursor)},signal);
   if(!Array.isArray(r.items)||r.items.length>25)throw invalid();
   const items=r.items.map(parseTrainingIntegrity);
   if(items.some(x=>filter==='pending'&&x.outcome!==null||filter==='reviewed'&&x.outcome===null))throw invalid();
   const nextCursor=r.nextCursor===null?null:uuid(r.nextCursor);
   if(nextCursor!==null&&nextCursor!==items.at(-1)?.id)throw invalid();
   return {items,nextCursor};
  },
  async reviewTrainingIntegrity(input:{id:string;outcome:TrainingIntegrityOutcome;confirmed:boolean},signal?:AbortSignal){
   if(input.confirmed!==true||input.outcome!=='cleared'&&input.outcome!=='follow_up')throw invalid();
   const r=await admin('/rewards/integrity/review',{id:uuid(input.id),outcome:input.outcome,confirmed:true},signal),row=parseTrainingIntegrity(r);
   if(row.id!==input.id||row.outcome!==input.outcome)throw invalid();
   return {...row,changed:bool(r.changed)};
  },
  async listPartnerQuality(filter:PartnerQualityFilter,cursor:string|null,signal?:AbortSignal){
   if(!['all','attention','paused'].includes(filter))throw invalid();
   const r=await admin('/rewards/partner-quality/list',{filter,cursor:cursor===null?null:partnerId(cursor)},signal);
   if(!Array.isArray(r.items)||r.items.length>25)throw invalid();
   const items:PartnerQualityRow[]=r.items.map(v=>{const x=obj(v),control=parsePartnerControl(x),n=(v:unknown)=>integer(v,0,2147483647);
    const row={...control,provider:x.provider===null?null:str(x.provider,160),issued30:n(x.issued30),received30:n(x.received30),openReports:n(x.openReports),refused:n(x.refused),mismatch:n(x.mismatch),expiredPending:n(x.expiredPending),available:n(x.available),held:n(x.held),recheckDue:n(x.recheckDue)};
    if(row.received30>row.issued30||row.refused+row.mismatch>row.openReports||row.paused&&row.available!==0||!row.paused&&row.held!==0||filter==='paused'&&!row.paused||filter==='attention'&&!row.paused&&!row.openReports&&!row.expiredPending)throw invalid();
    return row;
   });
   return {items,nextCursor:r.nextCursor===null?null:partnerId(r.nextCursor)};
  },
  async setPartnerControl(input:{partnerOwnerId:string;paused:boolean;revision:number;reason:string;confirmed:boolean},signal?:AbortSignal){
   const reason=str(input.reason.trim(),300);if(reason.length<5||input.confirmed!==true)throw invalid();
   const r=await admin('/rewards/partner-quality/update',{partnerOwnerId:partnerId(input.partnerOwnerId),paused:bool(input.paused),revision:integer(input.revision,0,2147483646),reason,confirmed:true},signal);
   const control=parsePartnerControl(r);
   if(control.partnerOwnerId!==input.partnerOwnerId||control.paused!==input.paused||control.revision!==input.revision+1||control.reason!==reason)throw invalid();
   return {...control,changed:bool(r.changed)};
  },
  async boxAnalytics(days:BoxAnalyticsDays,partnerOwnerId:string|null,signal?:AbortSignal){
   if(![7,30,90].includes(days)||partnerOwnerId!==null&&!/^[A-Za-z0-9_-]{1,128}$/.test(partnerOwnerId))throw invalid();
   return parseBoxAnalytics(await admin('/rewards/analytics',{days,partnerOwnerId},signal),days);
  },
  async listStock(input:{tier:number|null;status:StockStatus|'all';cursor:string|null},signal?:AbortSignal){
   if(input.tier!==null&&![7,14,28].includes(input.tier)||!['all','available','claimed','withdrawn','unreviewed','expired','partner_hold','recheck_due'].includes(input.status))throw invalid();
   const r=await admin('/rewards/stock/list',{tier:input.tier,status:input.status,cursor:input.cursor===null?null:uuid(input.cursor)},signal);
   if(!Array.isArray(r.items)||r.items.length>25)throw invalid();
   const items:StockItem[]=r.items.map(v=>{const x=obj(v),tier=integer(x.tier,7,28),category=x.category as RewardCategory,status=x.status as StockStatus;
    if(![7,14,28].includes(tier)||!['ticket','gear','coupon','premium','certificate'].includes(category)||!['available','claimed','withdrawn','unreviewed','expired','partner_hold','recheck_due'].includes(status))throw invalid();
    const optional=(v:unknown,max:number)=>v===null?null:str(v,max);
    return {id:uuid(x.id),tier,category,status,title:str(x.title,160),description:str(x.description,600),location:str(x.location,160),premiumDays:x.premiumDays===null?null:integer(x.premiumDays,1,365),provider:optional(x.provider,160),redemptionInstructions:optional(x.redemptionInstructions,600),validUntil:x.validUntil===null?null:date(x.validUntil),createdAt:date(x.createdAt),replacesStockId:x.replacesStockId===null?null:uuid(x.replacesStockId),partnerOwnerId:x.partnerOwnerId==null?null:partnerId(x.partnerOwnerId),partnerAttributed:x.partnerAttributed===undefined?x.partnerOwnerId!=null:bool(x.partnerAttributed),review:x.review==null?null:parseBoxReview(x.review,category)};
   });
   return {items,nextCursor:r.nextCursor===null?null:uuid(r.nextCursor)};
  },
  async reviewStock(input:{id:string;category:RewardCategory;revision:number;review:BoxReviewInput;confirmed:boolean},signal?:AbortSignal){
   if(input.confirmed!==true||input.category==='premium')throw invalid();
   const review=normalizeBoxReview(input.review,input.category),revision=integer(input.revision,0,2147483646);
   const r=await admin('/rewards/stock/review',{id:uuid(input.id),revision,review,confirmedAvailable:true,confirmedExistingCustomers:true,confirmedTerms:true},signal);
   const next=parseBoxReview(r.review,input.category);
   if(r.id!==input.id||next.revision!==revision+1||next.benefitSummary!==review.benefitSummary||next.evidenceReference!==review.evidenceReference||next.discountKind!==review.discountKind||next.discountValue!==review.discountValue)throw invalid();
   return {id:input.id,review:next,changed:bool(r.changed)};
  },
  async withdrawStock(input:{id:string;reason:string},signal?:AbortSignal){
   const r=await admin('/rewards/stock/withdraw',{id:uuid(input.id),reason:str(input.reason.trim(),300)},signal);
   if(r.id!==input.id)throw invalid();return {id:uuid(r.id),changed:bool(r.changed)};
  },
  async addStock(input:{replaceId?:string;tier:number;category:RewardCategory;title:string;description:string;location:string;premiumDays?:number;provider?:string;redemptionInstructions?:string;validUntil?:string;partnerOwnerId?:string;confirmedPartnerOwner?:boolean;review?:BoxReviewInput;confirmedAvailable:boolean;confirmedExistingCustomers:boolean;confirmedTerms:boolean},signal?:AbortSignal){
   if(![7,14,28].includes(input.tier)||!['ticket','gear','coupon','premium','certificate'].includes(input.category)||input.confirmedAvailable!==true||input.confirmedExistingCustomers!==true||input.confirmedTerms!==true)throw invalid();
   if(input.partnerOwnerId!==undefined&&(input.category==='premium'||!(/^[A-Za-z0-9_-]{1,128}$/.test(input.partnerOwnerId))||input.confirmedPartnerOwner!==true))throw invalid();
   const r=await mutation('/rewards/stock',{...(input.replaceId?{replaceId:uuid(input.replaceId)}:{}),tier:input.tier,category:input.category,title:str(input.title.trim(),160),description:str(input.description.trim(),600),location:str(input.location.trim(),160),...(input.category==='premium'?{premiumDays:integer(input.premiumDays,1,365)}:{provider:str(input.provider?.trim(),160),redemptionInstructions:str(input.redemptionInstructions?.trim(),600),validUntil:date(input.validUntil),review:normalizeBoxReview(input.review,input.category),...(input.partnerOwnerId?{partnerOwnerId:input.partnerOwnerId,confirmedPartnerOwner:true}:{})}),confirmedAvailable:true,confirmedExistingCustomers:true,confirmedTerms:true},signal,'id');
   return {id:uuid(r.id),created:bool(r.created)};
  },
  async issuePromo(input:{userId:string;days:number;title:string},signal?:AbortSignal){
   const r=await mutation('/rewards/promo',{userId:id(input.userId,128),days:integer(input.days,1,365),title:str(input.title.trim(),160)},signal);
   const code=str(r.code,40);if(!/^SPB-[A-F0-9]{24}$/.test(code)||r.source!=='partner'||r.days!==input.days)throw invalid();
   return {code,created:bool(r.created)};
  },
  async verificationQueue(input:{status:VerificationStatus;claimType:ClaimType;cursor?:string|null},signal?:AbortSignal){
   if(!statuses.includes(input.status)||!claims.includes(input.claimType))throw invalid();
   const r=await admin('/verification/list',{status:input.status,claimType:input.claimType,limit:20,cursor:input.cursor??null},signal);
   if(!Array.isArray(r.requests)||r.requests.length>20)throw invalid();
   const requests=r.requests.map(verification),nextCursor=r.nextCursor===null?null:str(r.nextCursor,512);
   if(nextCursor&&(!/^[A-Za-z0-9_-]+$/.test(nextCursor)||nextCursor===input.cursor)||new Set(requests.map(x=>x.userId+':'+x.id)).size!==requests.length)throw invalid();
   if(requests.some(x=>input.status!=='all'&&x.status!==input.status||input.claimType!=='all'&&x.claimType!==input.claimType))throw invalid();
   return {requests,nextCursor};
  },
  async evidence(row:VerificationRow,evidenceId:string,signal?:AbortSignal){
   if(!row.evidenceIds.includes(evidenceId))throw invalid();
   const r=await admin('/verification/evidence',{userId:id(row.userId,128),requestId:hex64(row.id),requestVersion:uuid(row.requestVersion),evidenceId:uuid(evidenceId)},signal,true);
   if(!(r.blob instanceof Blob))throw invalid();return r.blob;
  },
  async review(row:VerificationRow,operation:ReviewOperation,note:string,trainerLevel:'start'|'pro'='start',signal?:AbortSignal){
   const valid=row.status==='pending'?['approve','reject']:row.status==='approved'?['revoke',...(row.claimType==='trainer'?['setTrainerLevel']:[])]:[];
   if(!valid.includes(operation)||note.length>800||operation!=='approve'&&note.trim().length<3)throw invalid();
   const level=row.claimType==='trainer'&&['approve','setTrainerLevel'].includes(operation);
   if(level&&(!['start','pro'].includes(trainerLevel)||(trainerLevel==='pro'||operation==='setTrainerLevel')&&note.trim().length<10))throw invalid();
   const r=await admin('/verification/review',{userId:id(row.userId,128),requestId:hex64(row.id),expectedVersion:uuid(row.requestVersion),operation,note:note.trim(),...(level?{trainerLevel}:{})},signal),next=obj(r.request);
   const expected=operation==='reject'?'rejected':operation==='revoke'?'revoked':'approved';
   if(r.ok!==true||next.id!==row.id||next.status!==expected||uuid(next.requestVersion)===row.requestVersion)throw invalid();return {status:expected};
  },
  async ambassadorApplications(status:AmbassadorReviewState,after:string|null,signal?:AbortSignal){return ambassadorApplicationPage(await admin('/referrals/applications',{status:ambassadorReviewState(status),after:after===null?null:id(after,128)},signal));},
  async reviewAmbassador(input:{userId:string;revision:number;decision:AmbassadorReviewState;reason:string},signal?:AbortSignal){const r=obj(await admin('/referrals/review',{userId:id(input.userId,128),revision:integer(input.revision,1,Number.MAX_SAFE_INTEGER),decision:ambassadorReviewState(input.decision),reason:str(input.reason.trim(),300)},signal));if(r.userId!==input.userId||r.status!==input.decision||r.revision!==input.revision+1||r.payoutsAvailable!==false)throw invalid();return {status:ambassadorReviewState(r.status),revision:integer(r.revision,2,Number.MAX_SAFE_INTEGER)};},
  async ambassadorSimulations(signal?:AbortSignal){const r=obj(await admin('/referrals/simulations',null,signal));if(r.simulation!==true||r.payoutsAvailable!==false||!Array.isArray(r.items)||r.items.length>30)throw invalid();return r.items.map(ambassadorSimulation);},
  async simulateAmbassador(input:{id:string;segment:'b2c'|'b2b';grossKopecks:number},signal?:AbortSignal){if(input.segment!=='b2c'&&input.segment!=='b2b')throw invalid();const r=ambassadorSimulation(await admin('/referrals/simulations',{id:uuid(input.id),segment:input.segment,grossKopecks:integer(input.grossKopecks,1,1000000000),confirmedSimulation:true},signal));if(r.id!==input.id||r.segment!==input.segment||r.grossKopecks!==input.grossKopecks)throw invalid();return r;},
  async simulateAmbassadorRefund(input:{id:string;simulationId:string;amountKopecks:number},signal?:AbortSignal){const r=ambassadorSimulation(await admin('/referrals/simulation-refund',{id:uuid(input.id),simulationId:uuid(input.simulationId),amountKopecks:integer(input.amountKopecks,1,1000000000),confirmedSimulation:true},signal));if(r.id!==input.simulationId)throw invalid();return r;},
  async referralDashboard(signal?:AbortSignal){return referralDashboard(await admin('/referrals/settings',null,signal));},
  async saveReferralSettings(input:ReferralSettings,signal?:AbortSignal){const body=referralSettings(input);if(!validReferralSettings(body))throw invalid();const saved=referralDashboard(await admin('/referrals/settings',body,signal));if(saved.settings.revision!==body.revision+1||Object.entries(body).some(([k,v])=>k!=='revision'&&saved.settings[k as keyof ReferralSettings]!==v))throw invalid();return saved;},
  async premiumPrices(signal?:AbortSignal){return premiumPrices(await admin('/premium/prices',null,signal));},
  async savePremiumPrices(input:{monthlyRub:number;yearlyRub:number;revision:number},signal?:AbortSignal){const body=premiumPrices(input),next=premiumPrices(await admin('/premium/prices',body,signal));if(next.revision!==body.revision+1||next.monthlyRub!==body.monthlyRub||next.yearlyRub!==body.yearlyRub)throw invalid();return next;},
  async grantPremium(input:{userId:string;days:number;reason:string},signal?:AbortSignal){
   const verify=(r:Record<string,unknown>)=>{if(r.userId!==input.userId||r.days!==input.days)throw invalid();return {premiumUntil:date(r.premiumUntil),created:bool(r.created)};};
   // A malformed success response also leaves the outcome uncertain; retain the
   // idempotency key until all grant response fields are verified.
   const r=await mutation('/premium/grant',{userId:id(input.userId,128),days:integer(input.days,1,730),reason:str(input.reason.trim(),300)},signal,'requestId',verify);
   return verify(r);
  },
  async businessSettings(signal?:AbortSignal){return businessConfig(await admin('/business/settings',null,signal));},
  async setCommercialEnabled(enabled:boolean,signal?:AbortSignal){const r=await admin('/business/settings',{enabled:bool(enabled)},signal);if(r.enabled!==enabled)throw invalid();return enabled;},
  async saveBusinessPrices(input:{subjectType:AdminSubject;monthlyRub:number;yearlyRub:number;npdMonthlyRub:number;npdYearlyRub:number;promotionRub:number;revision:number},signal?:AbortSignal){
   const body={subjectType:subject(input.subjectType),monthlyRub:integer(input.monthlyRub,1,1000000),yearlyRub:integer(input.yearlyRub,1,10000000),npdMonthlyRub:integer(input.npdMonthlyRub,1,input.monthlyRub),npdYearlyRub:integer(input.npdYearlyRub,1,input.yearlyRub),promotionRub:integer(input.promotionRub,1,1000000),revision:integer(input.revision,1,Number.MAX_SAFE_INTEGER)};
   const r=await admin('/business/prices',body,signal);if(r.subject_type!==body.subjectType||r.monthly_rub!==body.monthlyRub||r.yearly_rub!==body.yearlyRub||r.npd_monthly_rub!==body.npdMonthlyRub||r.npd_yearly_rub!==body.npdYearlyRub||r.promotion_rub!==body.promotionRub||r.revision!==body.revision+1)throw invalid();return true;
  },
  async crm(input:{search?:string;subjectType?:AdminSubject|'all';cursor?:Cursor|null}={},signal?:AbortSignal){
   const r=await admin('/business/crm',{limit:20,search:input.search??'',subjectType:input.subjectType??'all',cursor:input.cursor??null},signal);
   if(r.metricsMeaning!=='deduplicated_interactions_not_confirmed_sales'||!Array.isArray(r.entries)||r.entries.length>20)throw invalid();
   const entries=r.entries.map(crmEntry),c=r.nextCursor===null?null:obj(r.nextCursor);
   const nextCursor=c?{subjectType:subject(c.subjectType),subjectId:id(c.subjectId)}:null;
   if(nextCursor&&JSON.stringify(nextCursor)===JSON.stringify(input.cursor))throw invalid();
   return {entries,nextCursor,generatedAt:date(r.generatedAt)};
  },
  async mutateListing(input:{subjectType:AdminSubject;subjectId:string;operation:AdminOperation;days?:number;reason:string},signal?:AbortSignal){
   const op=input.operation;
   if(!['grant','promote','founding','pause','resume'].includes(op)||op==='founding'&&input.subjectType!=='trainer')throw invalid();
   const withDays=op==='grant'||op==='promote'||op==='founding';
   const r=await mutation('/business/mutate',{subjectType:subject(input.subjectType),subjectId:id(input.subjectId),operation:op,...(withDays?{days:integer(input.days,1,op==='promote'?7:730)}:{}),reason:str(input.reason.trim(),300)},signal);
   if(r.subjectType!==input.subjectType||r.subjectId!==input.subjectId)throw invalid();return {created:bool(r.created)};
  }
 };
}
export type RussianAdminClient=ReturnType<typeof createRussianAdminClient>;
