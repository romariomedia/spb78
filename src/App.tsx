import {mergeChatHistoryResult} from '../shared/chat-cache-policy.js';
import {TrainerLevelBadge} from './components/TrainerLevelBadge';
import {TrainerBookings} from './components/TrainerBookings';
import { PersonalTrainerPanel } from './components/PersonalTrainerPanel';
import { BusinessBillingPanel } from './components/BusinessBillingPanel';
import { PersonalTrainers } from './components/PersonalTrainers';
import OnboardingAssistant from './components/OnboardingAssistant';
import {needsAuthScreen} from './services/guest';
const GuestApp=lazy(()=>import('./components/GuestApp').then(module=>({default:module.GuestApp})));
import { useDeferredFeed } from './services/useDeferredFeed';
import { socialIdentityKey } from './services/identityLoading';
import { useMobileNavigation, useBackLayer } from './hooks/useMobileNavigation';
import {useOperationalConfig} from './services/operationalConfig';
import { DistrictSelect } from './components/DistrictSelect';
import { districtLabel, getDistrict, matchesDistrict } from '../shared/districts.js';
import { PhotoEditor } from './components/PhotoEditor';
import { Stories } from './components/Stories';
import { AvatarImage } from './components/AvatarImage';
const EliteChatList=lazy(()=>import('./components/EliteMessaging').then(module=>({default:module.EliteChatList})));
const EliteChatPaywall=lazy(()=>import('./components/EliteMessaging').then(module=>({default:module.EliteChatPaywall})));
const EliteChatConversation=lazy(()=>import('./components/EliteMessaging').then(module=>({default:module.EliteChatConversation})));
const EliteNotifications=lazy(()=>import('./components/EliteMessaging').then(module=>({default:module.EliteNotifications})));
import { chatCategoryFor, threadUnread, visibleConversationThreads, appendConfirmedMessage, type ChatListFilter } from './lib/eliteMessaging';
import { startProductAnalytics } from './services/productAnalytics';
import { AppAnnouncements } from './components/AppAnnouncements';
import { subscribeNotifications,restorePush,readNotifications } from './services/notifications';
import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense, JSX } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { 
  Newspaper, MapPin, Heart,
  Filter, Share2, MessageCircle,
  ChevronRight,
  CheckCircle2,
  Calendar, ShieldAlert, Clock, Lock, UserPlus, Ticket, LogOut
} from 'lucide-react';

import { 
  UserProfile, Training, FeedPost, TabType, AppNotification, ChatThread, ChatMessage 
} from './lib/types';
import {
  loadChatThreads, loadCachedChatThreads, mergeKnownChatThreads, chatThreadsForCategory, sendChatMessage, sendTrainingGroupMessage, ensureTrainingGroupChat, ensureEventGroupChat, markThreadAsRead, deleteChatMessage, setChatTyping,
  buildChatId, clearChatCache, removeChatFromCache, loadChatHistory, subscribeChatThreads, isRevokedChat
} from './services/chats';
import { 
  loadAppData, loadPublicProfilePage, loadPublicProfilesByIds, createTraining, toggleJoinTraining, toggleLikeProfile,
  createPost, createComment, toggleLikePost, PremiumTrainingRequiredError,
  updateProfile, syncOfflineQueue, persistFreshProfile, syncProfileIdentity, setCurrentUserId, CURRENT_USER_ID, getOfflineQueue 
} from './services/repository';
import { getCurrentCoords, calculateDistanceKm, Coords, DEFAULT_COORDS } from './services/geolocation';
import { getAddressFromCoords } from './services/geocoding';
import {
  uploadToCloudinary, uploadMedia, uploadRemoteUrl,
  avatarUrl, photoUrl, cldUrl, videoPoster, CloudinaryUploadError
} from './services/cloudinary';
import { joinedTrainingIds } from './services/dataLoading';
import { subscribeAppInvalidation } from './services/realtime';
import { 
  triggerHapticImpact, triggerHapticNotification, takeAvatarPhoto,
  pickPhotoFromGallery, shareContent, setupDeepLinkListener, launchMatchConfetti,
  generateDemoNotifications, sendLocalNotification
} from './services/native';
import { isNativeApp } from './services/media';

import { AuthAccount } from './lib/types';
import { getSessionAccount, logout as clearLocalAuthSession, removeLocalAccount, syncLocalAccountIdentity } from './services/auth';
import { signOutTransport, ensureTransportSession } from './lib/firebase';
import { authReady, getFirebaseUid, signOutFirebase } from './services/firebaseAuth';
import { createFreshProfile } from './services/reset';
import { setJoinedTraining, clearJoinedTrainings } from './services/memberships';
import { syncSubscriptionPlan, isPremiumActive } from './services/promo';
import { AuthScreen } from './components/AuthScreen';
import { LegalReacceptanceGate } from './components/LegalReacceptanceGate';
import { SuccessScreen } from './components/SuccessScreen';
import { PromoSection } from './components/PromoSection';
const ProfileEditor = lazy(() => import('./components/ProfileEditor').then(module => ({ default: module.ProfileEditor })));
const LegalSection = lazy(() => import('./components/LegalSection').then(module => ({ default: module.LegalSection })));
const PricingSection = lazy(() => import('./components/PricingSection').then(module => ({ default: module.PricingSection })));
const Leaderboard=lazy(()=>import('./components/Leaderboard').then(module=>({default:module.Leaderboard})));
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { FriendsSection } from './components/FriendsSection';
import { RateParticipantsModal } from './components/RateParticipantsModal';
import { RateOrganizerModal } from './components/RateOrganizerModal';
import { CheckInPanel } from './components/CheckInPanel';
import { GoalsSection } from './components/GoalsSection';
import { buildArrivalNotification, getMyCheckIn } from './services/checkin';
import { UNSAFE_SUGGESTION_WARNING } from './legal/terms';
import { MedalsSection } from './components/MedalsSection';
import { ProfileSummary } from './components/ProfileSummary';
import { EliteProfileNav, EliteProfileQuickLinks } from './components/EliteProfile';
import { SportPassportCard } from './components/SportPassportCard';
import { SportPassportView } from './components/SportPassportView';
import { Virtuoso } from 'react-virtuoso';
import { TrainingCard } from './components/TrainingCard';
import { PostCard } from './components/PostCard';
import { PartnerFeedSection } from './components/PartnerFeedSection';
import { trainingShareCopy } from './services/shareLinks';
import { EliteSplash } from './components/EliteSplash';
import { EliteHeader } from './components/EliteHeader';
import type { CityCategory } from './lib/cityCatalog';
const CityHub=lazy(()=>import('./components/CityHub').then(module=>({default:module.CityHub})));
const CityMassage=lazy(()=>import('./components/MassageSection').then(module=>({default:module.MassageSection})));
import { ElitePeopleNav, ElitePeopleControls, EliteCandidateCard, ElitePeopleEmpty, EliteMatches, EliteMatchContent, type PeopleSection } from './components/ElitePeople';
import { EliteActivityHeader, EliteActivityStats, EliteActivityScope, EliteActivityEmpty, EliteTrainingIntro } from './components/EliteActivity';
import { selectActivityTrainings, trainingRegistration, trainingStatus, type ActivityScope, type ActivitySource, type ActivitySection } from './lib/eliteActivity';
import { EliteHome } from './components/EliteHome';
import type {VerifiedCourse} from '../shared/run-courses.js';
import {stopOtherNativeRuns} from './services/nativeRunGps';
import { syncPersonalRuns } from './services/personalRuns';
const RunPanel=lazy(()=>import('./components/RunPanel').then(module=>({default:module.RunPanel})));
import { ProfileStatsSection } from './components/ProfileStatsSection';
import { TrainingCalendar } from './components/TrainingCalendar';
import { UpcomingTrainings } from './components/UpcomingTrainings';
import {
  getTrainingDayKey, toDayKey, formatDayLabel, formatFullDate,
  getDueReminders, markReminderSent, getCountdown, formatCountdown, getActiveTrainings
} from './services/schedule';
import { claimDailyMedal, medalDayKey, syncProfileMedals } from './services/medals';
import { WorkoutProgress } from './components/WorkoutProgress';
import { ThemeSection } from './components/ThemeSection';
import { ThemePreferences } from './lib/themes';
import { isBetaActive, TEST_PERIOD_MESSAGE } from './lib/release';
import { initTheme, resetTheme } from './services/theme';
import { NearbyRadar } from './components/NearbyRadar';
import { VerificationCard } from './components/VerificationCard';
import { VerificationStepId, SPORTS, SPORT_FILTERS, SPORT_TAGS } from './lib/types';
import { getVerificationState, syncVerification, deleteExpiredUnverifiedProfile } from './services/verification';
import { seedPresence, registerMyPresence } from './services/presence';
import { OfficialEvents } from './components/OfficialEvents';
import { CitySportsEvents } from './components/CitySportsEvents';
import { OfficialEvent } from './lib/types';
import {
  isAdmin, toggleEventRegistration, isRegistered,
  getCategoryConfig, eventFillPercent, refreshEvents, verifiedTicketUrl
} from './services/events';
import { clearAdminSession } from './services/adminAuth';
import { checkMessageForUnsafeSuggestion, SAFETY_BANNER_TIMEOUT_MS } from './services/safety';
import { RatingSection } from './components/RatingSection';
import { ComplaintModal } from './components/ComplaintModal';
import { StarRating } from './components/StarRating';
import {
  completeTraining, isOrganizer, pendingRatings,
  pendingOrganizerRatings, getTrainingsAwaitingRating, computeAverageRating
} from './services/ratings';
import { creditWorkout, formatCooldown, msUntilNextCredit, refreshWorkoutCredits } from './services/workoutLog';
import { refreshRatings } from './services/ratings';
import { refreshMyCheckIns } from './services/checkin';
import { ChatCategory } from './lib/types';
import {
  initFriendsState, getFriendStatus, sendFriendRequest,
  acceptFriendRequest, cancelFriendRequest
} from './services/friends';
import { subscribeIncomingFriendRequests, subscribeOutgoingFriendRequests, subscribeFriendships } from './services/friendRealtime';
import { hasPersonalPhoto, hoursUntilDeletion, calculateAge, formatBirthDate, getDiscoveryPhoto } from './services/profile';
import { BottomNav } from './components/BottomNav';
import { Modal } from './components/Modal';
import { ProgressBar } from './components/ProgressBar';
import { RewardsSection } from './components/RewardsSection';
import { WelcomeGuide, hasSeenWelcomeGuide, markWelcomeGuideSeen } from './components/WelcomeGuide';
const PlacesSection = lazy(() => import('./components/PlacesSection').then(module => ({ default: module.PlacesSection })));
import { venueLocation } from './lib/venueLocation';
const LeisureSection = lazy(() => import('./components/LeisureSection'));
import { SportVenue } from './lib/venues';

/* Тяжёлые экраны грузятся по требованию: карта (~45 КБ gzip), админка
   и студия эфира не нужны при первом рендере. */
const LeafletMap = lazy(() => import('./components/LeafletMap').then(m => ({ default: m.LeafletMap })));
const AdminPanel = lazy(() => import('./components/AdminPanel').then(m => ({ default: m.AdminPanel })));
const LiveBroadcast = lazy(() => import('./components/LiveBroadcast').then(m => ({ default: m.LiveBroadcast })));
const AdminAccessModal = lazy(() => import('./components/AdminAccessModal').then(m => ({ default: m.AdminAccessModal })));

/** Скелетон карты вместо прыжка layout при подгрузке чанка. */
const MapFallback: React.FC<{ height?: string }> = ({ height = '380px' }) => (
  <div
    style={{ height }}
    className="flex w-full items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/60"
  >
    <span className="animate-pulse text-xs font-bold text-slate-500">Загрузка карты…</span>
  </div>
);

/**
 * Vertical gap between virtualised cards.
 * Defined outside the component so Virtuoso keeps the same reference and
 * never remounts rows on re-render.
 */
const VirtuosoSpacedItem: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children, ...props
}) => (
  <div {...props} className="pb-3">
    {children}
  </div>
);

/** Shown by Virtuoso when the feed has no posts yet */
const FeedEmptyPlaceholder: React.FC = () => (
  <div className="text-center py-12 px-4 bg-slate-900/50 rounded-3xl border border-slate-800 text-slate-400">
    <Newspaper className="w-12 h-12 text-slate-600 mx-auto mb-2 opacity-60" />
    <p className="font-semibold text-sm">В ленте пока пусто</p>
    <p className="text-xs mt-1">
      Публикуйте фото с тренировок и ведите трансляции — станьте первым!
    </p>
  </div>
);

/** Локальная заглушка: внешний Unsplash-фолбэк не работал офлайн. */
const AVATAR_FALLBACK = '/avatar-placeholder.svg';

export default function App(): JSX.Element {
  const reduceMotion = useReducedMotion();
  const operations=useOperationalConfig();
  // Auth State
  const [account, setAccount] = useState<AuthAccount | null>(() => getSessionAccount());
  const [authNotice, setAuthNotice] = useState('');
  const [showAuth,setShowAuth]=useState(()=>{try{return needsAuthScreen(window.location.href,sessionStorage);}catch{return needsAuthScreen(window.location.href);}});
  const [guestTab,setGuestTab]=useState<TabType>('trainings');
  useBackLayer(!account && (showAuth || !!authNotice),()=>{setShowAuth(false);setAuthNotice('');});
  const [loadError, setLoadError] = useState('');
  const [loadWarning, setLoadWarning] = useState('');
  const [publicProfilesStale, setPublicProfilesStale] = useState(true);
  const [profilesNextCursor, setProfilesNextCursor] = useState<string | null>(null);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [profilesError, setProfilesError] = useState('');
  const [socialIdentityError, setSocialIdentityError] = useState('');
  const [socialIdentityLoading, setSocialIdentityLoading] = useState(false);
  const [socialIdentityRetry, setSocialIdentityRetry] = useState(0);
  const [trainingIdentityError, setTrainingIdentityError] = useState('');
  const [trainingIdentityRetry, setTrainingIdentityRetry] = useState(0);
  const [rankingRefreshKey, setRankingRefreshKey] = useState(0);
  const directoryEpoch = useRef(0);
  const directoryRequest = useRef<number | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState(() => window.location.pathname === '/success');
  const [welcomeTrialShown, setWelcomeTrialShown] = useState<boolean>(false);
  // Set before async loading starts so a fresh registration can never inherit
  // stale cache/Firestore aggregates from a previous device user.
  const freshAccountRef = useRef<{ account: AuthAccount; vkAvatar?: string } | null>(null);

  // App Core State
  const [activeTab, setActiveTab] = useState<TabType>('feed');
  const [homeMode, setHomeMode] = useState<'overview'|'feed'>('overview');
  const [runView, setRunView] = useState<'start'|'routes'|'bike'|null>(null);
  const [runRevision, setRunRevision] = useState(0);
  const [creditSync,setCreditSync]=useState<{owner:string;status:'loading'|'ready'|'stale'}|null>(null);
  const [showHomeEvents, setShowHomeEvents] = useState(false);
  useEffect(()=>{if(activeTab==='feed'&&homeMode==='feed'&&showHomeEvents){const timer=window.setTimeout(()=>{document.getElementById('sb-home-events')?.scrollIntoView({block:'start',behavior:'smooth'});setShowHomeEvents(false);},400);return()=>window.clearTimeout(timer);}},[activeTab,homeMode,showHomeEvents]);
  const [leisureEventId, setLeisureEventId] = useState('');
  const [citySection,setCitySection]=useState<'hub'|'trainers'|'recovery'|'leisure'|'rinks'>('hub');
  const [cityTargetId,setCityTargetId]=useState('');
  const [placesInitialId,setPlacesInitialId]=useState('');
  const [direction, setDirection] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isOffline, setIsOffline] = useState<boolean>(!navigator.onLine);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(getOfflineQueue().length);

  // Data Store
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  useEffect(()=>{if(currentUser?.id)void stopOtherNativeRuns(currentUser.id).catch(()=>{});else if(!account)void stopOtherNativeRuns().catch(()=>{});},[currentUser?.id,account]);
  useEffect(()=>{const uid=currentUser?.id;if(!uid)return;let active=true;
    const refresh=()=>{void syncPersonalRuns(uid).then(result=>{if(active&&result.changed)setRunRevision(value=>value+1);});};
    refresh();window.addEventListener('online',refresh);const timer=window.setInterval(refresh,60000);
    return()=>{active=false;window.removeEventListener('online',refresh);window.clearInterval(timer);};
  },[currentUser?.id]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [trainings, setTrainings] = useState<Training[]>([]);
  const [feedPosts, setFeedPosts] = useState<FeedPost[]>([]);
  const {feedLoading, feedError, refreshFeed} = useDeferredFeed(
    currentUser?.id ?? null, activeTab === 'feed' && homeMode==='feed' && !isRefreshing && !isLoading && !isOffline, setFeedPosts);
  const [userCoords, setUserCoords] = useState<Coords>(DEFAULT_COORDS);
  const [hasCurrentLocation, setHasCurrentLocation] = useState(false);
  const [userLocationLabel, setUserLocationLabel] = useState<string>('Определение локации...');

  // Discovery Filter & View State
  const [discoverSportFilter, setDiscoverSportFilter] = useState<string>('Все');
  const [peopleSection, setPeopleSection] = useState<PeopleSection>('search');
  const [likePending, setLikePending] = useState(false);
  const likeBusy = useRef(false);
  const [discoverViewMode, setDiscoverViewMode] = useState<'cards' | 'map' | 'nearby'>('cards');
  const [isLocating, setIsLocating] = useState(false);
  const [swipedIds, setSwipedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('sportbuddy_swiped_ids_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        // Фильтруем старые свайпы (старше 24 часов)
        const now = Date.now();
        const valid = Object.entries(parsed)
          .filter(([_, timestamp]) => now - Number(timestamp) < 24 * 60 * 60 * 1000)
          .map(([id]) => id);
        return valid;
      }
    } catch {
      /* ignore */
    }
    return [];
  });
  const [matchedUser, setMatchedUser] = useState<UserProfile | null>(null);
  const [selectedUserModal, setSelectedUserModal] = useState<UserProfile | null>(null);

  // Training Creation & Filter State
  const [trainingDistrictFilter, setTrainingDistrictFilter] = useState('');
  const [newTrDistrict, setNewTrDistrict] = useState('');
  const [activitySection,setActivitySection]=useState<ActivitySection>('catalog');
  const [activityScope,setActivityScope]=useState<ActivityScope>('all');
  const [activitySource,setActivitySource]=useState<ActivitySource>('all');
  const [personalActivityScope,setPersonalActivityScope]=useState<ActivityScope>('all');
  const joiningTrainings=useRef(new Set<string>());
  const [trainingJoinPending,setTrainingJoinPending]=useState<Set<string>>(()=>new Set());
  const [trainingSportFilter, setTrainingSportFilter] = useState<string>('Все');
  const [trainingLevelFilter, setTrainingLevelFilter] = useState<'all' | 'amateur' | 'semi-pro' | 'pro'>('all');
  const [calendarDay, setCalendarDay] = useState<string | null>(null);
  // Bumps whenever the authenticated athlete joins/leaves a real training.
  const [onlyMyTrainings, setOnlyMyTrainings] = useState<boolean>(false);
  const [selectedTraining, setSelectedTraining] = useState<Training | null>(null);
  const [isCreateTrainingOpen, setIsCreateTrainingOpen] = useState<boolean>(false);

  // Create Training Form Fields
  const [newTrTitle, setNewTrTitle] = useState('');
  const [newTrSport, setNewTrSport] = useState('Бег');
  const [newTrDate, setNewTrDate] = useState(() =>
    toDayKey(new Date(Date.now() + 24 * 60 * 60 * 1000))
  );
  const [newTrTime, setNewTrTime] = useState('10:00');
  const [newTrLevel, setNewTrLevel] = useState<'amateur' | 'semi-pro' | 'pro'>('amateur');
  const [newTrMax, setNewTrMax] = useState(10);
  const [newTrGender, setNewTrGender] = useState<'any' | 'male' | 'female'>('any');
  const [newTrDesc, setNewTrDesc] = useState('');
  const [newTrCoords, setNewTrCoords] = useState<Coords>(DEFAULT_COORDS);
  const [newTrLocationSelected, setNewTrLocationSelected] = useState(false);
  const [newTrAddress, setNewTrAddress] = useState('Локация на карте');
  const [newTrCity, setNewTrCity] = useState('Санкт-Петербург');
  const [isMapSelectorOpen, setIsMapSelectorOpen] = useState(false);
  const [isPlacesOpen, setIsPlacesOpen] = useState(false);
  const [isVenuePickerOpen, setIsVenuePickerOpen] = useState(false);
  useEffect(()=>{if(!isPlacesOpen&&!isVenuePickerOpen)setPlacesInitialId('');},[isPlacesOpen,isVenuePickerOpen]);
  const [selectedVenueForTraining, setSelectedVenueForTraining] = useState<SportVenue | null>(null);
  const [venueRentalConfirmed, setVenueRentalConfirmed] = useState(false);

  // Feed State
  const [isCreatePostOpen, setIsCreatePostOpen] = useState(false);
  const [postContent, setPostContent] = useState('');
  const [postSportTag, setPostSportTag] = useState('Общее');
  const [editingFeedPhoto, setEditingFeedPhoto] = useState<File | null>(null);
  const [postMediaUrl, setPostMediaUrl] = useState('');
  const [postPublicConsent, setPostPublicConsent] = useState(false);
  const [activeCommentPostId, setActiveCommentPostId] = useState<string | null>(null);
  const [newCommentText, setNewCommentText] = useState('');

  // Chats State (Premium only)
  const [chatThreads, setChatThreads] = useState<ChatThread[]>([]);
  const [allChatThreads, setAllChatThreads] = useState<ChatThread[]>([]);
  const [chatListFilter,setChatListFilter]=useState<ChatListFilter>('all');
  const [chatCategory, setChatCategory] = useState<ChatCategory>('matches');
  const [openChatId, setOpenChatId] = useState<string | null>(null);
  const [chatDraft, setChatDraft] = useState('');
  const chatDrafts=useRef(new Map<string,string>());
  const chatSendBusy=useRef<symbol|null>(null);
  const chatContext=useRef<{uid:string;id:string|null;category:ChatCategory}>({uid:'',id:null,category:'matches'});
  chatContext.current={uid:currentUser?.id||'',id:openChatId,category:chatCategory};
  const [chatSearch, setChatSearch] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatMessagesOffline, setChatMessagesOffline] = useState(false);
  const [chatReplyTarget, setChatReplyTarget] = useState<ChatMessage | null>(null);
  const [chatDeleteTargetId, setChatDeleteTargetId] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const [complaintContactId, setComplaintContactId] = useState<string | undefined>();
  const [complaintChatId, setComplaintChatId] = useState<string | undefined>();
  // Safety banner shown when a companion suggests a non-sport meeting
  const [safetyWarning, setSafetyWarning] = useState<string | null>(null);

  // Profile & Notifications
  const [localNotifications, setLocalNotifications] = useState<AppNotification[]>(() => import.meta.env.DEV ? generateDemoNotifications() : []);
  const [isNotifModalOpen, setIsNotifModalOpen] = useState(false);
  const [serverNotifications,setServerNotifications]=useState<AppNotification[]>([]);
  const [notificationsOffline,setNotificationsOffline]=useState(false);
  const safeServerNotifications = Array.isArray(serverNotifications) ? serverNotifications : [];
  const safeLocalNotifications = Array.isArray(localNotifications) ? localNotifications : [];
  const notifications=[...safeServerNotifications,...safeLocalNotifications.filter(n=>!safeServerNotifications.some(x=>x.id===n.id))];
  useEffect(()=>{
    setServerNotifications([]);setLocalNotifications([]);
    if(!currentUser?.id)return;
    void restorePush(currentUser.id).catch(()=>undefined);
    return subscribeNotifications(currentUser.id,setServerNotifications,setNotificationsOffline);
  },[currentUser?.id]);

  useEffect(()=>{
    if(!currentUser?.id)return;
    return startProductAnalytics(currentUser.id);
  },[currentUser?.id]);

  const [rewardModal, setRewardModal] = useState<{ title: string; subtitle: string; content: React.ReactNode } | null>(null);
  // Refresh date-based feature gates even when the app stays open across midnight.
  const [, refreshAccessClock] = useState(0);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState !== 'hidden') refreshAccessClock(v => v + 1); };
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, []);

  // Server transaction makes retries and concurrent tabs safe. Calendar follows Moscow.
  useEffect(() => {
    if (!currentUser?.id) return;
    let cancelled = false;
    let pending = false;
    const check = async () => {
      if (pending || document.visibilityState === 'hidden') return;
      if (currentUser.medalProgress?.lastClaimDayKey === medalDayKey()) return;
      pending = true;
      const result = await claimDailyMedal(currentUser);
      pending = false;
      if (!cancelled && result.ok) setCurrentUser(previous => previous?.id === currentUser.id
        ? syncProfileMedals({...previous, medalProgress:result.progress}) : previous);
    };
    void check();
    const timer = window.setInterval(check, 60000);
    const visible = () => { void check(); };
    document.addEventListener('visibilitychange', visible);
    return () => { cancelled = true; clearInterval(timer); document.removeEventListener('visibilitychange', visible); };
  }, [currentUser?.id, currentUser?.medalProgress?.lastClaimDayKey]);

  const [profileSection, setProfileSection] = useState<'overview' | 'passport' | 'edit' | 'tariff' | 'legal'>('overview');
  const [versionTapCount, setVersionTapCount] = useState(0);
  // Interface personalisation — applied on first render
  const [theme, setTheme] = useState<ThemePreferences>(() => initTheme());
  const [isBroadcastOpen, setIsBroadcastOpen] = useState(false);
  const [ratingTraining, setRatingTraining] = useState<Training | null>(null);
  const [organizerRatingTraining, setOrganizerRatingTraining] = useState<Training | null>(null);
  const [isComplaintOpen, setIsComplaintOpen] = useState(false);
  // Official SportBuddy events & admin panel
  const [selectedEvent, setSelectedEvent] = useState<OfficialEvent | null>(null);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isAdminAccessOpen, setIsAdminAccessOpen] = useState(false);
  const [adminSessionVersion, setAdminSessionVersion] = useState(0);
  const [eventsRefreshKey, setEventsRefreshKey] = useState(0);
  const mediaInputRef = React.useRef<HTMLInputElement>(null);

  /* --- Загрузка медиа: прогресс, отмена, подпись, неблокирующие тосты --- */
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  useEffect(() => () => uploadAbortRef.current?.abort(), []);

  // Модалка подписи вместо window.prompt: в iOS WebView и PWA prompt блокируется
  const [pendingMedia, setPendingMedia] = useState<{ file: File; isVideo: boolean } | null>(null);
  const [pendingCaption, setPendingCaption] = useState('');
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);

  const [toast, setToast] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);
  const notify = useCallback((text: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ text, kind });
    triggerHapticNotification(kind === 'ok' ? 'success' : 'warning');
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  // Предпросмотр через objectURL — освобождаем, иначе утечка памяти
  useEffect(() => {
    if (!pendingMedia) { setPendingPreview(null); return; }
    const url = URL.createObjectURL(pendingMedia.file);
    setPendingPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingMedia]);

  // A new application launch is treated as a new admin login attempt.
  // The owner must request a fresh 4-digit e-mail code before event management.
  useEffect(() => {
    clearAdminSession();
    setAdminSessionVersion((v) => v + 1);
  }, []);

  const fetchAllData = useCallback(async () => {
    const epoch = ++directoryEpoch.current;
    directoryRequest.current = null;
    setProfilesLoading(false);
    setProfilesError('');
    setIsRefreshing(true);
    try {
      await authReady;
      const firebaseUid = getFirebaseUid();
      // Ensure every repository call is scoped to the actual logged-in account,
      // not the old shared demo identity.
      const activeSession = getSessionAccount();
      if (!firebaseUid && !activeSession) return;
      if (firebaseUid) setCurrentUserId(firebaseUid);
      else if (activeSession) setCurrentUserId(activeSession.firebaseUid ?? activeSession.id);
      const data = await loadAppData({deferFeed: true});
      if (directoryEpoch.current !== epoch || getSessionAccount()?.id !== activeSession?.id) return;
      const creditOwner=CURRENT_USER_ID;
      setCreditSync({owner:creditOwner,status:'loading'});
      void refreshWorkoutCredits(creditOwner).then(()=>{
        if(directoryEpoch.current===epoch&&CURRENT_USER_ID===creditOwner)setCreditSync({owner:creditOwner,status:'ready'});
      }).catch(()=>{
        if(directoryEpoch.current===epoch&&CURRENT_USER_ID===creditOwner)setCreditSync({owner:creditOwner,status:'stale'});
      });
      void refreshRatings(CURRENT_USER_ID).catch(() => {});
      void refreshMyCheckIns(CURRENT_USER_ID).catch(() => {});

      // Merge the authenticated account into the profile and apply subscription rules
      let profile = data.currentUser;
      const session = activeSession ?? getSessionAccount();
      const freshAccount = freshAccountRef.current;
      const isFreshAccount = Boolean(freshAccount);

      if (freshAccount && data.profileMissing) {
        // A brand-new athlete has no historical workouts, medals, ratings,
        // rewards, friends, chats or pre-existing training attendance.
        profile = createFreshProfile(CURRENT_USER_ID, {
          ...data.currentUser,
          name: freshAccount.account.name,
          email: freshAccount.account.email,
          avatar: freshAccount.vkAvatar || '',
          hasRealPhoto: Boolean(freshAccount.vkAvatar),
          registeredAt: freshAccount.account.createdAt,
          // Gender chosen at registration is locked; VK logins confirm it in
          // the onboarding gate right after the first login.
          ...(freshAccount.account.gender
            ? { gender: freshAccount.account.gender, genderSet: true }
            : { genderSet: false }),
          // VK ID accounts are fully verified on arrival: VK already proved
          // identity and supplies a real photo. E-mail signups keep the
          // standard photo + portfolio verification within 24 hours.
          ...(freshAccount.account.provider === 'vk'
            ? {
                isVerified: true,
                hasRealPhoto: true,
                verifiedAt: new Date().toISOString()
              }
            : {})
        });
        clearJoinedTrainings(freshAccount.account.id);
      }

      if (session) {
        // Firestore is authoritative for an existing public profile. The local
        // auth mirror must never overwrite its name (an older build derived
        // that mirror from the e-mail local-part on a new device).
        if (data.profileMissing) {
          profile = { ...profile, name: session.name, email: session.email };
        } else {
          try {
            const identity = await syncProfileIdentity(session.name);
            if (identity.profile) {
              profile = { ...profile, name: identity.profile.name, email: identity.profile.email ?? profile.email };
              const synced = syncLocalAccountIdentity(identity.profile.name, identity.profile.email ?? session.email);
              if (synced) setAccount(current => current?.id === synced.id ? synced : current);
            }
          } catch {
            // Identity repair is self-healing but not allowed to block access.
            // The already loaded Firestore profile remains authoritative.
          }
        }
        if (isFreshAccount) {
          setWelcomeTrialShown(true);
        }
      }
      profile = syncSubscriptionPlan(profile);
      profile = initFriendsState(profile, data.allUsers);
      // Recalculate medal totals & tier (burns the cycle if a day was missed)
      profile = syncProfileMedals(profile);

      // Expired verification requires support review; never assume deletion succeeded.
      if (getVerificationState(profile).expired) {
        const deleted = await deleteExpiredUnverifiedProfile(profile);
        if (deleted && session) removeLocalAccount(session.id);
        clearLocalAuthSession();
        void stopOtherNativeRuns().catch(()=>{});
        void signOutFirebase();
        void signOutTransport();
        setAuthNotice(deleted
          ? 'Аккаунт удалён: верификация не была завершена в течение 24 часов.'
          : 'Срок верификации истёк. Данные аккаунта сохранены. Для восстановления доступа напишите в support@sportbuddy78.ru.');
        setAccount(null);
        setCurrentUser(null);
        return;
      }

      // Create the new account profile through Vercel. The server returns the
      // authoritative profile, including the one-time 30-day welcome Premium.
      if (freshAccount || data.profileMissing) {
        (profile as UserProfile & { provider?: string }).provider = session?.provider === 'vk' ? 'vk' : 'email';
        profile = await persistFreshProfile(profile);
        const synced = syncLocalAccountIdentity(profile.name, profile.email ?? session?.email);
        if (synced) setAccount(current => current?.id === synced.id ? synced : current);
        freshAccountRef.current = null;
        profile = initFriendsState(profile, data.allUsers);
        profile = syncProfileMedals(profile);
      }

      if (directoryEpoch.current !== epoch || getSessionAccount()?.id !== activeSession?.id) return;
      setCurrentUser(profile);
      setAllUsers(data.allUsers.map(u => (u.id === profile.id ? profile : u)));
      // Server participantIds are shared across devices; local journals cannot override them.
      setTrainings(getActiveTrainings(data.trainings));
      setLoadError('');
      setLoadWarning(data.loadWarning ?? '');
      setRankingRefreshKey(value=>value+1);
      setPublicProfilesStale(data.publicProfilesStale === true);
      setProfilesNextCursor(data.publicProfilesNextCursor ?? null);
      setFeedPosts(data.feedPosts);
      refreshFeed();
      setIsOffline(data.isOffline);
      setPendingSyncCount(getOfflineQueue().length);
    } catch (err) {
      if (directoryEpoch.current !== epoch) return;
      console.error('Data loading failure:', err);
      setLoadError('Не удалось загрузить данные. Проверьте соединение и повторите попытку.');
    } finally {
      if (directoryEpoch.current === epoch) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [account?.id]);

  const loadMoreProfiles = useCallback(async (complete = false) => {
    if (!profilesNextCursor || !currentUser || isRefreshing || isOffline || directoryRequest.current !== null) return;
    const epoch = directoryEpoch.current;
    const uid = currentUser.id;
    directoryRequest.current = epoch;
    setProfilesLoading(true);
    setProfilesError('');
    let cursor: string | null = profilesNextCursor;
    const seen = new Set<string>();
    try {
      do {
        if (seen.has(cursor)) throw new Error('Повтор страницы анкет');
        seen.add(cursor);
        const page = await loadPublicProfilePage(cursor, complete ? 200 : 40);
        if (directoryEpoch.current !== epoch || CURRENT_USER_ID !== uid) return;
        setAllUsers(previous => {
          const merged = new Map(previous.map(user => [user.id, user]));
          for (const user of page.profiles) if (user.id !== uid) merged.set(user.id, user);
          return [...merged.values()];
        });
        cursor = page.nextCursor;
      } while (complete && cursor);
      setProfilesNextCursor(cursor);
    } catch {
      if (directoryEpoch.current === epoch) {
        setProfilesNextCursor(cursor);
        setProfilesError('Не удалось загрузить следующие анкеты. Уже загруженные данные сохранены.');
      }
    } finally {
      if (directoryEpoch.current === epoch) {
        directoryRequest.current = null;
        setProfilesLoading(false);
      }
    }
  }, [profilesNextCursor, currentUser?.id, isRefreshing, isOffline]);

  // Feed authors travel with posts; leisure loads only opened meeting identities.
  const needsFullDirectory = activeTab === 'discover' && peopleSection === 'search' && discoverViewMode !== 'cards';
  useEffect(() => {
    if (needsFullDirectory && !profilesError) void loadMoreProfiles(true);
  }, [needsFullDirectory, loadMoreProfiles, profilesError]);

  const relatedTrainingIds = useMemo(() => {
    const activities = [...(activeTab === 'trainings' ? trainings : []), ...[selectedTraining, ratingTraining, organizerRatingTraining].filter((item): item is Training => !!item)];
    return [...new Set(activities.flatMap(training => [training.createdBy, ...(training.participantIds || [])]))].filter(Boolean);
  }, [activeTab, trainings, selectedTraining, ratingTraining, organizerRatingTraining]);
  useEffect(() => {
    if (!currentUser || isRefreshing || isOffline) return;
    let cancelled=false;
    const uid=currentUser.id, epoch=directoryEpoch.current;
    const loaded=new Set(allUsers.map(user=>user.id));
    const missing=relatedTrainingIds.filter(id=>!loaded.has(id));
    setTrainingIdentityError('');
    if (!missing.length) return;
    loadPublicProfilesByIds(missing).then(profiles=>{
      if(cancelled || epoch!==directoryEpoch.current || CURRENT_USER_ID!==uid)return;
      setAllUsers(previous=>{
        const merged=new Map(previous.map(user=>[user.id,user]));
        for(const user of profiles)if(user.id!==uid)merged.set(user.id,user);
        return [...merged.values()];
      });
    }).catch(()=>{
      if(!cancelled && epoch===directoryEpoch.current)setTrainingIdentityError('Не удалось загрузить имена и фото части участников тренировок.');
    });
    return ()=>{cancelled=true;};
    // Missing/deleted profiles must not cause an automatic retry loop.
  }, [relatedTrainingIds, currentUser?.id, isRefreshing, isOffline, trainingIdentityRetry]);

  /**
   * Realtime Firestore invalidation: posts, profiles and trainings published
   * by other devices appear without a manual reload. Repository remains the
   * sole normalizer/cache layer, so this listener stays intentionally thin.
   *
   * Если изменилась только лента (чужие лайки, комментарии, публикации),
   * перечитываем лишь её: полный fetchAllData() читал бы профиль, всех
   * пользователей, тренировки и приватные поля при каждом лайке.
   */
  useEffect(() => {
    if (!account) return;
    const unsubscribe = subscribeAppInvalidation((sections) => {
      if (sections.has('feed')) refreshFeed();
      if (document.visibilityState === 'hidden') return;
      const feedOnly = sections.size === 1 && sections.has('feed');
      if (feedOnly) return;
      void fetchAllData();
    }, account.id);
    return unsubscribe;
  }, [account?.id, fetchAllData]);

  /**
   * Приветственное окно о возможностях проекта.
   *
   * Показывается один раз на устройстве и только после того, как закрыт экран
   * первого входа, — иначе два окна наложились бы друг на друга. Повторно
   * открыть его можно кнопкой со звёздочкой в шапке.
   */
  useEffect(() => {
    if (!currentUser || isLoading || welcomeTrialShown) return;
    if (hasSeenWelcomeGuide()) return;
    setIsGuideOpen(true);
  }, [currentUser, isLoading, welcomeTrialShown]);

  const closeGuide = useCallback(() => {
    setIsGuideOpen(false);
    markWelcomeGuideSeen();
  }, []);

  // Swipe Card gesture tracking

  // 1. Initial Load & Geolocation & Deep Links


  const handleAuthenticated = (
    authAccount: AuthAccount,
    isNewAccount: boolean,
    vkAvatar?: string
  ) => {
    // A fresh application login always requires a fresh admin OTP.
    clearAdminSession();
    setAdminSessionVersion((v) => v + 1);
    setCurrentUserId(authAccount.firebaseUid ?? authAccount.id);
    if (isNewAccount) {
      freshAccountRef.current = { account: authAccount, vkAvatar };
    }
    setShowAuth(false);
    setAccount(authAccount);
    setWelcomeTrialShown(false);
    setIsLoading(true);
    // Provider photos are used only by fresh-profile bootstrap above.
    // Signing in on another device must never replace a saved personal photo.
    fetchAllData();
  };

  // Gender onboarding: chosen once after the first login, locked afterwards.
  const [pendingGender, setPendingGender] = useState<'male' | 'female' | null>(null);
  const needsGenderGate = Boolean(account && currentUser && currentUser.genderSet === false);

  const confirmGender = async () => {
    if (!currentUser || !pendingGender) return;
    const next: UserProfile = { ...currentUser, gender: pendingGender, genderSet: true };
    setCurrentUser(next);
    setAllUsers(prev => prev.map(u => (u.id === next.id ? next : u)));
    await updateProfile({ gender: pendingGender, genderSet: true }).catch(() => {
      /* offline-first */
    });
    triggerHapticNotification('success');
    setPendingGender(null);
  };

  const handleLogout = () => {
    void stopOtherNativeRuns().catch(()=>{});
    setRunView(null);setHomeMode('overview');setCitySection('hub');setCityTargetId('');setLeisureEventId('');
    ++directoryEpoch.current;
    directoryRequest.current = null;
    setProfilesNextCursor(null);
    setProfilesLoading(false);
    setProfilesError('');
    // Full local reset: session, admin OTP session and app state.
    // Firebase identity (e-mail or transport) is dropped in the background.
    if(currentUser?.id)clearChatCache(currentUser.id);
    clearAdminSession();
    clearLocalAuthSession();
    void signOutFirebase();
    void signOutTransport();
    setShowAuth(false);
    setAccount(null);
    setCurrentUser(null);
    setAllUsers([]);
    setTrainings([]);
    setFeedPosts([]);
    chatSendBusy.current=null;setChatSending(false);
    setChatThreads([]);
    setAllChatThreads([]);
    setLocalNotifications(import.meta.env.DEV ? generateDemoNotifications() : []);
    setActiveTab('discover');
    setProfileSection('overview');
    setOpenChatId(null);
    setSelectedTraining(null);
  };

  const handlePaymentSuccessContinue = () => {
    window.history.replaceState({}, '', '/');
    setPaymentSuccess(false);
    setActiveTab('profile');
    void fetchAllData();
  };

  const handleVersionTap = () => {
    setVersionTapCount(prev => {
      const next = prev + 1;
      if (next >= 5) {
        triggerHapticNotification('success');
        setIsAdminAccessOpen(true);
        notify('Секретный вход в админку открыт 🔑');
        console.log('Secret trigger activated', versionTapCount);
        return 0;
      }
      triggerHapticImpact('light');
      return next;
    });
  };

  useEffect(() => {
    // Re-establish the silent Firestore transport identity for returning users
    // (VK ID already mints a custom token during login). Never blocks the UI.
    void ensureTransportSession();

    fetchAllData();

    // Hard failsafe: the splash screen must never block the app, even on a stalled network
    const splashFailsafe = setTimeout(() => {
      setIsLoading(false);
      setIsRefreshing(false);
    }, 6000);

    // Setup Geolocation
    if (getSessionAccount()) getCurrentCoords().then(async (coords) => {
      setUserCoords(coords);
      setHasCurrentLocation(true);
      // Register this device on the radar and scatter the community around it
      setAllUsers(prev => (prev.length > 0 ? seedPresence(prev, coords) : prev));
      try {
        const addr = await getAddressFromCoords(coords.lat, coords.lng);
        setUserLocationLabel(addr.shortAddress || 'Санкт-Петербург');
      } catch {
        setUserLocationLabel('Местоположение определено');
      }
    }).catch(() => {
      setHasCurrentLocation(false);
      setUserLocationLabel('Геолокация не определена');
    });

    // Deep Link Listener: trainings + VK ID OAuth callback.
    // The browser version keeps its existing redirect; only native Android
    // receives the App Link and forwards code/device_id to AuthScreen.
    const removeLinkListener = setupDeepLinkListener(
      (trainingId) => {
        if (!getSessionAccount()) { setGuestTab('trainings'); return; }
        loadAppData({deferFeed: true}).then(data => {
          const found = data.trainings.find(t => t.id === trainingId);
          if (found) {
            setSelectedTraining(found);
            setActiveTab('trainings');
          }
        });
      },
      (code, deviceId, callbackUrl) => {
        setShowAuth(true);
        window.dispatchEvent(new CustomEvent('vk-oauth-callback', {
          detail: { code, device_id: deviceId, url: callbackUrl }
        }));
      }
    );

    // Network status monitoring
    const handleOnline = async () => {
      setIsOffline(false);
      const count = await syncOfflineQueue();
      if (count > 0) {
        setPendingSyncCount(0);
        triggerHapticNotification('success');
        fetchAllData();
      }
    };
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      clearTimeout(splashFailsafe);
      removeLinkListener();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleTabChange = (newTab: TabType) => {
    if (newTab === 'feed') setHomeMode('overview');
    if (newTab === 'leisure') {setCitySection('hub');setCityTargetId('');setLeisureEventId('');}
    if (newTab === activeTab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const tabOrder: TabType[] = ['feed', 'discover', 'trainings', 'leisure', 'profile', 'chats'];
    const oldIdx = tabOrder.indexOf(activeTab);
    const newIdx = tabOrder.indexOf(newTab);
    setDirection(newIdx > oldIdx ? 1 : -1);
    setActiveTab(newTab);
    if (newTab !== 'chats') setOpenChatId(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAssistantNavigate = (tab: TabType, topicId?: string) => {
    if (tab === 'profile') setProfileSection(topicId === 'premium' ? 'tariff' : topicId === 'profile' ? 'edit' : 'overview');
    if (tab === 'chats') {
      setOpenChatId(null);
      if (topicId === 'friends') {setChatCategory('friends');setChatListFilter('friends');}
    }
    handleTabChange(tab);
  };

  const mobileGestures = useMobileNavigation(activeTab, handleTabChange, () => {
    if (!account) return false;
    if (openChatId) { setOpenChatId(null); return true; }
    if (activeTab === 'profile' && profileSection !== 'overview') { setProfileSection('overview'); return true; }
    if(activeTab==='leisure'&&citySection!=='hub'){setCitySection('hub');setCityTargetId('');setLeisureEventId('');return true;}
    if (activeTab !== 'feed') { handleTabChange('feed'); return true; }
    if(homeMode==='feed'){setHomeMode('overview');return true;}
    return false;
  }, !!openChatId || (activeTab === 'profile' && profileSection === 'edit'));

  const isPremium = currentUser ? isPremiumActive(currentUser) : false;
  /** Feed posts, gallery media and broadcasts require Premium + trusted verification. */
  const canPublishToFeed = isPremium && currentUser?.isVerified === true;

  const requirePublishingVerification = (): boolean => {
    if (!currentUser) return false;
    if (!isPremium) {
      notify('Публикации доступны с Premium-статусом.', 'err');
      setProfileSection('tariff');
      handleTabChange('profile');
      return false;
    }
    if (!currentUser.isVerified) {
      notify('Завершите верификацию: личное фото + одно фото в портфолио.', 'err');
      setProfileSection('edit');
      setActiveTab('profile');
      return false;
    }
    return true;
  };

  // Refresh chat threads whenever matches, friends or category change
  useEffect(() => {
    if (!currentUser) return;
    const selected=loadChatThreads(currentUser, allUsers, chatCategory);
    setChatThreads(previous=>chatThreadsForCategory(currentUser,chatCategory,mergeKnownChatThreads(currentUser.id,selected,[...allChatThreads,...previous])));
    const matches=loadChatThreads(currentUser,allUsers,'matches');
    const friends=loadChatThreads(currentUser,allUsers,'friends');
    setAllChatThreads(previous=>mergeKnownChatThreads(currentUser.id,[...matches,...friends,...loadCachedChatThreads(currentUser.id)],previous));
  }, [currentUser, chatCategory]);

  useEffect(() => {
    if (!currentUser) return;
    return subscribeChatThreads(currentUser, chatCategory, setChatThreads, setAllChatThreads);
  }, [currentUser, chatCategory]);

  useEffect(() => {
    if (!currentUser || !openChatId) {
      setChatMessagesOffline(false);
      return;
    }
    const thread=chatThreads.find(item=>item.id===openChatId);
    if(!thread || (!thread.messageCount && thread.messages.length===0)) {
      setChatMessagesOffline(false);
      return;
    }
    let cancelled=false;
    void loadChatHistory(openChatId,currentUser.id)
      .then(messages=>{
        if(cancelled||chatContext.current.uid!==currentUser.id||isRevokedChat(currentUser.id,openChatId))return;
        setChatMessagesOffline(false);
        const patch=(item:ChatThread)=>item.id===openChatId?{...item,messages:mergeChatHistoryResult(item.messages,messages,currentUser.id,Number(item.readAt?.[currentUser.id]||0))}:item;
        setChatThreads(previous=>previous.map(patch));setAllChatThreads(previous=>previous.map(patch));
      })
      .catch(()=>{if(!cancelled)setChatMessagesOffline(true);});
    return ()=>{cancelled=true;};
  }, [currentUser?.id, openChatId]);

  useEffect(() => {
    if (!openChatId) return;
    const frame=requestAnimationFrame(()=>{
      const box=chatScrollRef.current;if(!box)return;
      const last=chatThreads.find(thread=>thread.id===openChatId)?.messages.at(-1);
      if(box.dataset.chatId!==openChatId||box.scrollHeight-box.scrollTop-box.clientHeight<220||last?.senderId===CURRENT_USER_ID)
        box.scrollTo({top:box.scrollHeight,behavior:reduceMotion?'instant':'smooth'});
      box.dataset.chatId=openChatId;
    });
    return ()=>cancelAnimationFrame(frame);
  }, [openChatId, chatThreads.find(thread=>thread.id===openChatId)?.messages.length]);

  const [friendSyncErrors, setFriendSyncErrors] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!currentUser) return;
    const uid = currentUser.id;
    setFriendSyncErrors({});
    const error = (key: string) => (failed: boolean) => setFriendSyncErrors(previous => ({...previous, [key]: failed}));
    const patch = (updates: Partial<UserProfile>) => setCurrentUser(previous => previous?.id === uid ? {...previous, ...updates} : previous);
    const stops = [
      subscribeIncomingFriendRequests(uid, requests => patch({friendRequestsReceived: requests.map(r => r.fromId)}), error('incoming')),
      subscribeOutgoingFriendRequests(uid, requests => patch({friendRequestsSent: requests.map(r => r.toId)}), error('outgoing')),
      subscribeFriendships(uid, friendIds => patch({friendIds}), error('friends'))
    ];
    return () => stops.forEach(stop => stop());
  }, [currentUser?.id]);

  const socialIdsKey = socialIdentityKey(currentUser,
    [...allChatThreads, ...chatThreads.filter(thread=>thread.id===openChatId)], openChatId, isComplaintOpen);
  useEffect(() => {
    setSocialIdentityError('');
    setSocialIdentityLoading(false);
    if (!currentUser || isRefreshing || isOffline) return;
    const epoch=directoryEpoch.current, uid=currentUser.id;
    let cancelled=false;
    const loaded=new Set(allUsers.map(user=>user.id));
    const missing=(JSON.parse(socialIdsKey) as string[]).filter(id=>!loaded.has(id));
    if (!missing.length) return;
    setSocialIdentityLoading(true);
    loadPublicProfilesByIds(missing).then(profiles=>{
      if(cancelled || directoryEpoch.current!==epoch || CURRENT_USER_ID!==uid)return;
      setAllUsers(previous=>{
        const merged=new Map(previous.map(user=>[user.id,user]));
        for(const profile of profiles)if(profile.id!==uid)merged.set(profile.id,profile);
        return [...merged.values()];
      });
    }).catch(()=>{
      if(!cancelled && directoryEpoch.current===epoch)setSocialIdentityError('Не удалось загрузить часть имён и фотографий друзей и собеседников.');
    }).finally(()=>{
      if(!cancelled && directoryEpoch.current===epoch)setSocialIdentityLoading(false);
    });
    return ()=>{cancelled=true;};
    // Stable ID key avoids re-fetching missing profiles on each message/render.
    // Full refresh and explicit retry allow previously unavailable IDs to recover.
  }, [socialIdsKey, currentUser?.id, isRefreshing, isOffline, socialIdentityRetry]);

  // Scan the latest incoming message for unsafe (non-sport) meeting suggestions
  useEffect(() => {
    if (!openChatId) {
      setSafetyWarning(null);
      return;
    }
    const thread = chatThreads.find(t => t.id === openChatId);
    const last = thread?.messages[thread.messages.length - 1];
    if (!last || last.senderId === CURRENT_USER_ID) return;
    if (!last.read && document.visibilityState === 'visible') {
      void markThreadAsRead(openChatId).catch(() => undefined);
    }

    if (checkMessageForUnsafeSuggestion(last.text)) {
      setSafetyWarning(UNSAFE_SUGGESTION_WARNING);
      triggerHapticNotification('warning');
    }
  }, [chatThreads, openChatId]);

  // Auto-dismiss the safety banner after 10 seconds
  useEffect(() => {
    if (!safetyWarning) return;
    const timer = setTimeout(() => setSafetyWarning(null), SAFETY_BANNER_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [safetyWarning]);

  useEffect(()=>{
    if(!openChatId||!currentUser)return;
    if(!chatDraft.trim()){
      void setChatTyping(openChatId,false).catch(()=>undefined);
      return;
    }
    const start=window.setTimeout(()=>void setChatTyping(openChatId,true).catch(()=>undefined),250);
    const stop=window.setTimeout(()=>void setChatTyping(openChatId,false).catch(()=>undefined),3200);
    return ()=>{clearTimeout(start);clearTimeout(stop);};
  },[openChatId,currentUser?.id,chatDraft]);

  useEffect(()=>{chatDrafts.current.clear();setChatSearch('');setChatListFilter('all');},[currentUser?.id]);
  useEffect(()=>{
    setChatDraft(openChatId&&currentUser?chatDrafts.current.get(currentUser.id+':'+openChatId)||'':'');
    setChatReplyTarget(null);
    setChatDeleteTargetId(null);
  },[openChatId,currentUser?.id]);
  const updateChatDraft=(raw:string)=>{
    const value=raw.slice(0,2000);
    const {uid,id}=chatContext.current;
    if(uid&&id)chatDrafts.current.set(uid+':'+id,value);
    setChatDraft(value);
  };

    const friendsCount = (currentUser?.friendIds || []).length;
  const friendRequestsCount = (currentUser?.friendRequestsReceived || []).length;

  const allVisibleChatThreads=useMemo(()=>currentUser?visibleConversationThreads(currentUser,[...allChatThreads,...chatThreads],'all','',allUsers):[],[currentUser,allChatThreads,chatThreads,allUsers]);
  const chatUnreadCount=useMemo(()=>isPremium&&currentUser?allVisibleChatThreads.reduce((n,t)=>n+threadUnread(t,currentUser.id),0):0,[allVisibleChatThreads,isPremium,currentUser?.id]);
  const visibleChatThreads=useMemo(()=>currentUser?visibleConversationThreads(currentUser,allVisibleChatThreads,chatListFilter,chatSearch,allUsers):[],[currentUser,allVisibleChatThreads,chatListFilter,chatSearch,allUsers]);

  /** Report targets come only from real conversations containing messages. */
  const reportableChatContacts = useMemo(() => {
    if (!currentUser) return [];
    return allChatThreads
      .filter(thread=>thread.participantIds.includes(currentUser.id)&&thread.messages.length>0)
      .flatMap(thread=>thread.participantIds
        .filter(id=>id!==currentUser.id)
        .map(id=>allUsers.find(candidate=>candidate.id===id))
        .filter((user):user is UserProfile=>Boolean(user))
        .map(user=>({user,thread})));
  }, [currentUser, allUsers, allChatThreads]);

  const [trainerRequestsVersion,setTrainerRequestsVersion]=useState(0);
  const [trainerRequestsOpen,setTrainerRequestsOpen]=useState(false);
  const [friendsNotificationVersion,setFriendsNotificationVersion]=useState(0);
  const [pendingNotificationLink,setPendingNotificationLink]=useState(()=>window.location.hash);
  useEffect(()=>{
    const hash=()=>setPendingNotificationLink(window.location.hash);
    const message=(e:MessageEvent)=>{if(e.data?.type==='sportbuddy-open-notification'&&typeof e.data.link==='string')setPendingNotificationLink(e.data.link);};
    window.addEventListener('hashchange',hash);navigator.serviceWorker?.addEventListener('message',message);
    return()=>{window.removeEventListener('hashchange',hash);navigator.serviceWorker?.removeEventListener('message',message);};
  },[]);
  useEffect(()=>{
    if(!currentUser||!pendingNotificationLink)return;
    const link=pendingNotificationLink;
    if(link.startsWith('#chat=')){
      let id;try{id=decodeURIComponent(link.slice(6));}catch{return;}
      setActiveTab('chats');
      const category:ChatCategory=allChatThreads.some(t=>t.id===id&&t.trainerBookingApproved)?'trainers':id.startsWith('training_')?'trainings':id.startsWith('event_')?'events':(currentUser.friendIds||[]).some(friend=>buildChatId(currentUser.id,friend)===id)?'friends':'matches';
      if(chatCategory!==category){setChatCategory(category);return;}
      if(!chatThreads.some(t=>t.id===id))return;
      setOpenChatId(id);
    }else if(link.startsWith('#training=')){
      let id;try{id=decodeURIComponent(link.slice(10));}catch{return;}
      setActiveTab('trainings');const training=trainings.find(t=>t.id===id);if(!training)return;setSelectedTraining(training);
    }else if(link==='#trainer-requests'){setTrainerRequestsOpen(true);setTrainerRequestsVersion(v=>v+1);setProfileSection('overview');setActiveTab('profile');setTimeout(()=>document.getElementById('trainer-requests')?.scrollIntoView({behavior:'smooth'}),150);}
    else if(link==='#profile-friends'){try{localStorage.setItem('sportbuddy_profile_friends_open_v1','1');}catch{/* UI preference only */}setFriendsNotificationVersion(v=>v+1);setProfileSection('overview');setActiveTab('profile');setTimeout(()=>document.getElementById('profile-friends')?.scrollIntoView({behavior:'smooth'}),100);}
    else if(link.startsWith('#event=')){
      let id;try{id=decodeURIComponent(link.slice(7));}catch{return;}
      setActiveTab('feed');setHomeMode('feed');
      void refreshEvents().then(events=>{const event=events.find(e=>e.id===id&&e.status==='published');if(event)setSelectedEvent(event);else notify('Событие больше недоступно','err');}).catch(()=>notify('Не удалось открыть событие','err'));
    }
    else if(link.startsWith('#leisure=')){try{setLeisureEventId(decodeURIComponent(link.slice(9)));setCitySection('leisure');setCityTargetId('');setActiveTab('leisure');}catch{/* malformed link */}}
    else if(link==='#events'){setActiveTab('feed');setHomeMode('feed');setShowHomeEvents(true);}
    else if(link==='#notifications')setIsNotifModalOpen(true);
    setPendingNotificationLink('');
  },[currentUser?.id,pendingNotificationLink,chatThreads,allChatThreads,trainings,chatCategory]);
  useEffect(()=>{
    if(openChatId)history.replaceState(null,'','#chat='+encodeURIComponent(openChatId));
    else if(window.location.hash.startsWith('#chat='))history.replaceState(null,'',window.location.pathname+window.location.search);
  },[openChatId]);

  const openChatThread = chatThreads.find(t => t.id === openChatId) || null;
  const openChatIsTraining = openChatThread?.kind === 'training';
  const openChatIsEvent = openChatThread?.kind === 'event';
  const openChatIsGroup = openChatIsTraining || openChatIsEvent;
  const openChatCompanion = openChatThread && !openChatIsGroup
    ? allUsers.find(u => u.id === openChatThread.companionId) || null
    : null;
  const typingUserIds = openChatThread
    ? openChatThread.participantIds.filter(id=>id!==CURRENT_USER_ID && Date.now()-Number(openChatThread.typingAt?.[id]||0)<5000)
    : [];
  const typingNames=typingUserIds.map(id=>allUsers.find(user=>user.id===id)?.name?.split(' ')[0]).filter(Boolean) as string[];

  const handleOpenChat = (chatId: string) => {
    triggerHapticImpact('light');
    void markThreadAsRead(chatId).catch(() => notify('Не удалось сохранить прочтение сообщений', 'err'));
    setOpenChatId(chatId);
    if (currentUser) setChatThreads(previous=>chatThreadsForCategory(currentUser,chatCategory,mergeKnownChatThreads(currentUser.id,loadChatThreads(currentUser,allUsers,chatCategory),[...allChatThreads,...previous])));
  };

  const selectChatFromList=(thread:ChatThread)=>{
    if(!currentUser)return;
    const category=chatCategoryFor(currentUser,thread);if(!category)return;
    triggerHapticImpact('light');
    if(threadUnread(thread,currentUser.id)>0)void markThreadAsRead(thread.id).catch(()=>notify('Не удалось сохранить прочтение сообщений','err'));
    setChatCategory(category);
    setChatThreads(previous=>chatThreadsForCategory(currentUser,category,mergeKnownChatThreads(currentUser.id,loadChatThreads(currentUser,allUsers,category),[...allChatThreads,...previous,thread])));
    setOpenChatId(thread.id);
  };
  const handleSendChatMessage = () => {
    if(chatSendBusy.current||!chatDraft.trim()||!openChatThread||!currentUser||!isPremium)return;
    if(!openChatIsGroup&&!openChatCompanion)return;
    if(openChatThread.archivedAt){notify('Чат завершённой тренировки доступен только для чтения','err');return;}
    const uid=currentUser.id,id=openChatThread.id,category=chatCategory,key=uid+':'+id;
    if(CURRENT_USER_ID!==uid||chatCategoryFor(currentUser,openChatThread)===null)return;
    const text=chatDraft.trim(),replyTarget=chatReplyTarget;
    const sendToken=Symbol(key);chatSendBusy.current=sendToken;setChatSending(true);triggerHapticImpact('light');
    updateChatDraft('');setChatReplyTarget(null);
    void setChatTyping(id,false).catch(()=>undefined);
    const sending=openChatIsGroup?sendTrainingGroupMessage(id,text,replyTarget?.id):sendChatMessage(id,openChatCompanion!.id,text,replyTarget?.id);
    void sending.then(message=>{
      if(chatSendBusy.current!==sendToken||chatContext.current.uid!==uid||CURRENT_USER_ID!==uid||isRevokedChat(uid,id))return;
      const patch=(thread:ChatThread)=>thread.id===id?appendConfirmedMessage(thread,message):thread;
      setAllChatThreads(previous=>previous.map(patch));
      if(chatContext.current.category===category)setChatThreads(previous=>previous.map(patch));
    }).catch(error=>{
      if(chatSendBusy.current!==sendToken||chatContext.current.uid!==uid||isRevokedChat(uid,id))return;
      chatDrafts.current.set(key,text);
      if(chatContext.current.id===id){setChatDraft(text);setChatReplyTarget(replyTarget);}
      notify(error instanceof Error?error.message:'Не удалось отправить сообщение','err');
    }).finally(()=>{if(chatSendBusy.current===sendToken){chatSendBusy.current=null;if(chatContext.current.uid===uid)setChatSending(false);}});
  };

  const openTrainingGroupChat=async(training:Training)=>{
    if(!currentUser||!training.participantIds.includes(currentUser.id)){
      notify('Чат доступен только участникам тренировки','err');return;
    }
    try{
      const result=await ensureTrainingGroupChat(training.id);
      setSelectedTraining(null);
      setChatCategory('trainings');
      handleTabChange('chats');
      setPendingNotificationLink('#chat='+encodeURIComponent(result.chatId));
    }catch(error){
      notify(error instanceof Error?error.message:'Не удалось открыть чат тренировки','err');
    }
  };

  const openEventGroupChat=async(event:OfficialEvent)=>{
    if(!currentUser||!event.participantIds.includes(currentUser.id)){
      notify('Чат доступен только тем, кто идёт на событие','err');return;
    }
    try{
      const result=await ensureEventGroupChat(event.id);
      setSelectedEvent(null);
      setChatCategory('events');
      handleTabChange('chats');
      setPendingNotificationLink('#chat='+encodeURIComponent(result.chatId));
    }catch(error){
      notify(error instanceof Error?error.message:'Не удалось открыть чат события','err');
    }
  };

  const handleDeleteMessage = (message:ChatMessage) => {
    if(!openChatThread||message.senderId!==CURRENT_USER_ID||message.deletedAt)return;
    const uid=currentUser?.id;if(!uid||CURRENT_USER_ID!==uid)return;
    setChatDeleteTargetId(null);
    void deleteChatMessage(openChatThread.id,message.id)
      .then(deleted=>{
        if(chatContext.current.uid!==uid)return;
        const patch=(thread:ChatThread)=>thread.id===openChatThread.id?{...thread,messages:thread.messages.map(item=>item.id===deleted.id?deleted:item),lastMessage:thread.lastMessage?.id===deleted.id?deleted:thread.lastMessage}:thread;
        setChatThreads(previous=>previous.map(patch));setAllChatThreads(previous=>previous.map(patch));
        if(chatReplyTarget?.id===deleted.id)setChatReplyTarget(null);
        notify('Сообщение удалено для всех','ok');
      })
      .catch(error=>notify(error instanceof Error?error.message:'Не удалось удалить сообщение','err'));
  };

  // Open a chat with a matched partner (used from the match celebration modal)
  const goToChatWith = (companion: UserProfile) => {
    if (!isPremium) {
      setMatchedUser(null);
      handleTabChange('chats');
      return;
    }
    const chatId = buildChatId(CURRENT_USER_ID, companion.id);
    setMatchedUser(null);
    setChatCategory('matches');
    handleTabChange('chats');
    setTimeout(() => handleOpenChat(chatId), 120);
  };

  // Open a chat with a friend (used from the friends list)
  const goToFriendChat = (friend: UserProfile) => {
    const chatId = buildChatId(CURRENT_USER_ID, friend.id);
    setChatCategory('friends');
    handleTabChange('chats');
    setTimeout(() => handleOpenChat(chatId), 120);
  };

  const friendActionBusy = useRef(false);
  const applyFriendUpdate = (updated: UserProfile) => {
    setCurrentUser(previous => previous?.id === updated.id ? {
      ...previous, friendIds: updated.friendIds,
      friendRequestsSent: updated.friendRequestsSent, friendRequestsReceived: updated.friendRequestsReceived
    } : previous);
  };
  // Shared handling for profile and training participant actions.
  const handleFriendAction = async (target: Pick<UserProfile, 'id'>) => {
    if (!currentUser || friendActionBusy.current) return;
    if (!isPremium) { notify('Добавление в друзья доступно с Premium.', 'err'); return; }
    friendActionBusy.current = true;
    try {
      const status = getFriendStatus(currentUser, target.id);
      let updated = currentUser;
      if (status === 'none') updated = await sendFriendRequest(currentUser, target.id);
      else if (status === 'received') updated = await acceptFriendRequest(currentUser, target.id);
      else if (status === 'sent') updated = await cancelFriendRequest(currentUser, target.id);
      applyFriendUpdate(updated);
      if (status !== 'friends') notify(updated.friendIds?.includes(target.id) ? 'Вы теперь друзья!' : status === 'sent' ? 'Заявка отменена' : 'Заявка отправлена', 'ok');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Не удалось изменить заявку. Попробуйте ещё раз.', 'err');
    } finally { friendActionBusy.current = false; }
  };

  // Filtered Discovery Candidates
  // Discovery is strictly opposite-gender: only confirmed profiles of the
  // other gender appear for swiping and likes.
  const discoverCandidates = useMemo(() => {
    if (!currentUser || currentUser.genderSet === false) return [];
    // Strict opposite-gender separation. Legacy Firestore profiles without the
    // genderSet flag are treated as confirmed as long as gender is present.
    const blocked = currentUser.blockedUserIds || [];
    return (Array.isArray(allUsers) ? allUsers : []).filter(u => {
      if (u.relationshipOnly || u.id === currentUser.id) return false;
      if (blocked.includes(u.id)) return false;
      if (u.genderSet === false || u.gender === currentUser.gender) return false;
      // Never surface faceless profiles: a personal photo is mandatory.
      if (!hasPersonalPhoto(u)) return false;
      if (swipedIds.includes(u.id)) return false;
      if (discoverSportFilter !== 'Все' && !u.sports.includes(discoverSportFilter)) return false;
      return u.activeLooking;
    });
  }, [allUsers, currentUser, swipedIds, discoverSportFilter]);

  const currentCandidate = discoverCandidates[0];

  // All filters remain composable; the calendar uses the same list before date selection.
  const calendarTrainings = useMemo(() => {
    const matching=(Array.isArray(trainings)?trainings:[]).filter(tr=>{
      if(!matchesDistrict(tr,trainingDistrictFilter))return false;
      if(trainingSportFilter!=='Все'&&tr.sport!==trainingSportFilter)return false;
      if(trainingLevelFilter!=='all'&&tr.level!==trainingLevelFilter)return false;
      if(onlyMyTrainings&&!tr.participantIds.includes(currentUser?.id||''))return false;
      return true;
    });
    return selectActivityTrainings(matching,activityScope,activitySource);
  },[trainings,trainingDistrictFilter,trainingSportFilter,trainingLevelFilter,onlyMyTrainings,activityScope,activitySource,currentUser?.id]);
  const filteredTrainings=useMemo(()=>calendarDay?calendarTrainings.filter(tr=>getTrainingDayKey(tr)===calendarDay):calendarTrainings,[calendarTrainings,calendarDay]);
  const personalTrainings=useMemo(()=>currentUser?selectActivityTrainings(trainings,personalActivityScope,'all',currentUser.id):[],[trainings,personalActivityScope,currentUser?.id]);
  const resetActivityFilters=()=>{setActivityScope('all');setActivitySource('all');setOnlyMyTrainings(false);setTrainingDistrictFilter('');setTrainingSportFilter('Все');setTrainingLevelFilter('all');setCalendarDay(null);};
  /** O(1) organiser lookup — avoids allUsers.find() inside every card */
  const creatorsById = useMemo(
    () => new Map(allUsers.map(u => [u.id, u])),
    [allUsers]
  );

  /** Membership comes from server data, including joins from another device. */
  const actualJoinedTrainingIds = useMemo(
    () => joinedTrainingIds(trainings, currentUser?.id),
    [trainings, currentUser?.id]
  );

  const actualJoinedTrainings = useMemo(
    () => (Array.isArray(trainings) ? trainings : []).filter((t) => actualJoinedTrainingIds.has(t.id)),
    [trainings, actualJoinedTrainingIds]
  );

  /* --- Stable feed callbacks so memoised PostCard rows skip re-renders --- */

  const handleToggleLikePost = useCallback(async (post: FeedPost) => {
    const liked = await toggleLikePost(post.id);
    setFeedPosts(prev => prev.map(p => {
      if (p.id !== post.id) return p;
      const likes = liked
        ? (p.likes.includes(CURRENT_USER_ID) ? p.likes : [...p.likes, CURRENT_USER_ID])
        : p.likes.filter(id => id !== CURRENT_USER_ID);
      return { ...p, likes };
    }));
  }, []);

  const handleToggleComments = useCallback((postId: string) => {
    triggerHapticImpact('light');
    setActiveCommentPostId(prev => (prev === postId ? null : postId));
  }, []);

  const handleSharePost = useCallback((post: FeedPost) => {
    shareContent(
      `SportBuddy Пост от ${post.authorName}`,
      post.content,
      window.location.href
    );
  }, []);

  const handleShareTraining = useCallback((training: Training) => {
    triggerHapticImpact('light');
    const payload = trainingShareCopy({
      id: training.id,
      title: training.title,
      sport: training.sport,
      locationName: training.locationName,
      dateLabel: training.dateLabel,
      isOfficial: training.isOfficial
    });
    void shareContent(payload.title, payload.text, payload.url);
  }, []);

  /* ---- Reminder scheduler: notify 2 hours before a signed-up training ---- */
  useEffect(() => {
    if (!currentUser) return;

    const check = () => {
      const due = getDueReminders(trainings, CURRENT_USER_ID);
      due.forEach((t) => {
        markReminderSent(t.id);
        const c = getCountdown(t);
        setLocalNotifications(prev => [{
          id: `notif_remind_${t.id}`,
          title: `⏰ Тренировка через ${formatCountdown(c)}`,
          message: `«${t.title}» • ${t.time} • ${t.locationName}. Не забудьте отметиться о прибытии!`,
          type: 'training_reminder',
          time: 'только что',
          read: false,
          link: `#training=${t.id}`
        }, ...prev]);
        triggerHapticNotification('warning');
        sendLocalNotification(
          `Тренировка через ${formatCountdown(c)}`,
          `${t.title} — ${t.locationName}`
        );
      });
    };

    check();
    const timer = setInterval(check, 60_000);
    return () => clearInterval(timer);
  }, [trainings, currentUser]);

  // Handlers for Discovery Like/Skip
  const markCandidateSwiped = (targetUserId: string) => {
    setSwipedIds(prev => prev.includes(targetUserId) ? prev : [...prev,targetUserId]);
    try {
      const parsed = JSON.parse(localStorage.getItem('sportbuddy_swiped_ids_v1') || '{}');
      parsed[targetUserId] = Date.now();
      localStorage.setItem('sportbuddy_swiped_ids_v1', JSON.stringify(parsed));
    } catch {}
  };
  const handleLikeCandidate = async (targetUser: UserProfile) => {
    if (!currentUser || likeBusy.current) return false;
    const uid=currentUser.id;
    likeBusy.current=true;setLikePending(true);
    triggerHapticImpact('medium');
    try {
      const result = await toggleLikeProfile(targetUser.id);
      if (CURRENT_USER_ID!==uid) return false;
      if (result.error) { notify(result.error, 'err'); return false; }
      markCandidateSwiped(targetUser.id);
      if (result.isMatch) {
        if (result.isLiked && !currentUser.matchIds.includes(targetUser.id)) {
          if (!reduceMotion) launchMatchConfetti();
          setMatchedUser(targetUser);
          notify('У вас новое совпадение', 'ok');
        }
        setCurrentUser(previous=>previous?.id===uid?{...previous,matchIds:[...new Set([...previous.matchIds,targetUser.id])]}:previous);
      }
      return true;
    } finally {likeBusy.current=false;setLikePending(false);}
  };
  const handleSkipCandidate = (targetUserId: string) => {
    if(likeBusy.current)return;
    triggerHapticImpact('light');markCandidateSwiped(targetUserId);
  };

  // Create new training submission
  const handleSubmitTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (newTrTitle.trim().length<2||newTrTitle.length>120) {notify('Название тренировки: от 2 до 120 символов','err');return;}
    if (!Number.isInteger(newTrMax)||newTrMax<2||newTrMax>100) {notify('Количество мест: целое число от 2 до 100','err');return;}
    if (newTrDesc.length>2000) {notify('Описание: не более 2000 символов','err');return;}
    if (!getDistrict(newTrDistrict)) { notify('Выберите район места встречи', 'err'); return; }
    if (!newTrLocationSelected) { notify('Выберите место встречи на карте', 'err'); return; }
    if (selectedVenueForTraining && !venueRentalConfirmed) {
      notify(selectedVenueForTraining.sports.includes('Фитнес-зал') ? 'Подтвердите, что условия посещения клуба уточнены' : 'Подтвердите, что аренда площадки согласована с владельцем', 'err');
      return;
    }

    // UI guard — Free athletes can still browse and join, but not organize.
    if (!isPremium) {
      triggerHapticNotification('warning');
      setIsCreateTrainingOpen(false);
      setProfileSection('tariff');
      handleTabChange('profile');
      return;
    }

    triggerHapticImpact('medium');
    let created: Training;
    try {
      created = await createTraining({
        title: newTrTitle,
        sport: newTrSport,
        dateLabel: `${formatFullDate(newTrDate)}, ${newTrTime}`,
        dateKey: newTrDate,
        time: newTrTime,
        districtId: newTrDistrict,
        locationName: newTrCity,
        address: newTrAddress,
        lat: newTrCoords.lat,
        lng: newTrCoords.lng,
        level: newTrLevel,
        participantsMax: newTrMax,
        participantGender: newTrGender,
        description: newTrDesc,
        ...(selectedVenueForTraining ? {
          venueId: selectedVenueForTraining.id,
          venueName: selectedVenueForTraining.name,
          venueRentalConfirmed
        } : {})
      }, currentUser);
    } catch (err) {
      if (err instanceof PremiumTrainingRequiredError) {
        triggerHapticNotification('warning');
        setIsCreateTrainingOpen(false);
        setProfileSection('tariff');
        handleTabChange('profile');
        return;
      }
      throw err;
    }

    setTrainings(prev => [created, ...prev]);
    // Creating an event means the organizer is genuinely registered for it.
    setJoinedTraining(account?.id, created.id, true);
    setIsCreateTrainingOpen(false);
    setSelectedTraining(created);

    // Reset fields
    setNewTrGender('any');
    setNewTrDistrict('');
    setNewTrTitle('');
    setNewTrDesc('');
    setSelectedVenueForTraining(null);
    setVenueRentalConfirmed(false);
  };

  /** Starts the organizer flow from a SportBuddy Places card. */
  const handleCreateTrainingFromVenue = (venue: SportVenue) => {
    triggerHapticImpact('medium');
    setIsPlacesOpen(false);
    setIsVenuePickerOpen(false);

    if (!isPremium) {
      triggerHapticNotification('warning');
      setProfileSection('tariff');
      handleTabChange('profile');
      return;
    }

    setSelectedVenueForTraining(venue);
    setVenueRentalConfirmed(false);
    setNewTrAddress(venue.address);
    setNewTrCity('Санкт-Петербург');
    setNewTrDistrict('');
    const point = venueLocation(venue);
    setNewTrCoords(point || DEFAULT_COORDS);
    setNewTrLocationSelected(!!point);

    const compatibleSport = venue.sports.includes(newTrSport) ? newTrSport : venue.sports.find(item => SPORTS.includes(item));
    if (compatibleSport) setNewTrSport(compatibleSport);

    setIsCreateTrainingOpen(true);
  };

  /** Entry point for the "Создать" button — Free users are sent to tariff. */
  const handleOpenCreateTraining = () => {
    triggerHapticImpact('medium');
    if (!isPremium) {
      triggerHapticNotification('warning');
      setProfileSection('tariff');
      handleTabChange('profile');
      return;
    }
    setSelectedVenueForTraining(null);
    setVenueRentalConfirmed(false);
    setIsCreateTrainingOpen(true);
  };

  const handleCreateTrainingFromCourse=(course:VerifiedCourse)=>{
    setRunView(null);handleOpenCreateTraining();if(!isPremium)return;
    const start=course.geometry[0];if(!start)return;
    setNewTrSport('Бег');setNewTrTitle(`SB78 RUN — ${course.name}`);setNewTrAddress(course.name);setNewTrCity('Санкт-Петербург');setNewTrDistrict(course.district);
    setNewTrCoords({lat:start.lat,lng:start.lng});setNewTrLocationSelected(true);
    setNewTrDesc(`Совместная пробежка по трассе SB78 RUN, ${(course.meters/1000).toLocaleString('ru-RU')} км. Версия трассы: ${course.revision}.`);
  };

  // Join/leave stays server-authoritative; one request per training at a time.
  const handleJoinTraining = async (tr: Training) => {
    if(!currentUser)return;
    const uid=currentUser.id, key=uid+':'+tr.id;
    if(CURRENT_USER_ID!==uid||joiningTrainings.current.has(key))return;
    const latest=trainings.find(item=>item.id===tr.id)||tr;
    const state=trainingRegistration(latest,uid,currentUser);
    if(state.genderError){notify(state.genderError,'err');return;}
    if(state.disabled)return;
    joiningTrainings.current.add(key);setTrainingJoinPending(new Set(joiningTrainings.current));
    try {
      const isJoined=await toggleJoinTraining(latest.id,!state.joined);
      if(CURRENT_USER_ID!==uid)return;
      const trainingChatId='training_'+latest.id;
      if(!isJoined){
        removeChatFromCache(trainingChatId,uid);
        setChatThreads(previous=>previous.filter(thread=>thread.id!==trainingChatId));
        setAllChatThreads(previous=>previous.filter(thread=>thread.id!==trainingChatId));
        setOpenChatId(previous=>previous===trainingChatId?null:previous);
      }
      setJoinedTraining(account?.id,latest.id,isJoined);
      const patch=(t:Training)=>t.id===latest.id?{...t,participantIds:isJoined?[...new Set([...t.participantIds,uid])]:t.participantIds.filter(id=>id!==uid)}:t;
      setTrainings(previous=>previous.map(patch));
      setSelectedTraining(previous=>previous?patch(previous):null);
    } catch (error) {
      if(CURRENT_USER_ID===uid)notify(error instanceof Error?error.message:'Не удалось изменить запись','err');
    } finally {
      joiningTrainings.current.delete(key);setTrainingJoinPending(new Set(joiningTrainings.current));
    }
  };

  // Create Post
  const handleCreatePost = async () => {
    if (!postContent.trim() || !currentUser) return;
    if (!requirePublishingVerification()) return;
    if (!postPublicConsent) {
      notify('Перед публикацией отдельно подтвердите распространение содержания записи и данных автора.', 'err');
      return;
    }

    let media = postMediaUrl.trim() || undefined;
    if (media) {
      try {
        setUploadProgress(0);
        media = await uploadRemoteUrl(media, {
          folder: 'sportbuddy/feed/image',
          tags: ['feed', 'remote', currentUser.id],
          onProgress: setUploadProgress
        });
      } catch {
        notify('Не удалось загрузить медиа по ссылке — публикуем без него.', 'err');
        media = undefined;
      } finally {
        setUploadProgress(null);
      }
    }

    const post = await createPost(postContent, postSportTag, media, 'image', currentUser, postPublicConsent);
    if (post) {
      setFeedPosts(prev => [post, ...prev]);
      setPostContent('');
      setPostMediaUrl('');
      setPostPublicConsent(false);
      setIsCreatePostOpen(false);
      triggerHapticNotification('success');
    } else {
      notify('Не удалось опубликовать. Проверьте Premium, верификацию и связь.', 'err');
    }
  };

  // The admin entry is reachable by anyone, but the modal itself enforces
  // server-side e-mail + password + OTP — so exposing the button is safe.
  const isAdminUser = useMemo(
    () => isAdmin(currentUser),
    [currentUser, adminSessionVersion]
  );
  const verification = currentUser ? getVerificationState(currentUser) : null;

  // Stable callback so memoised sections skip re-renders
  const openRewardModal = useCallback(
    (title: string, subtitle: string, content: React.ReactNode) =>
      setRewardModal({ title, subtitle, content }),
    []
  );

  useEffect(() => {
    if (currentUser?.isVerified) setWelcomeTrialShown(false);
  }, [currentUser?.isVerified]);

  // Revert to the free palette once Premium expires
  useEffect(() => {
    if (!currentUser || isPremium) return;
    const usesPremiumTheme = theme.accent !== 'emerald' || theme.surface !== 'midnight';
    if (usesPremiumTheme) setTheme(resetTheme());
  }, [isPremium, currentUser, theme.accent, theme.surface]);

  /** Requests GPS, registers the device on the radar and refreshes presence */
  const handleRefreshLocation = async () => {
    if (!currentUser) return;
    setIsLocating(true);
    try {
      const coords = await getCurrentCoords();
      setUserCoords(coords);
      setHasCurrentLocation(true);
      setUserLocationLabel('Местоположение определено');

      const updatedMe = await registerMyPresence(currentUser, coords);
      const verified = await syncVerification(updatedMe);
      setCurrentUser(verified);

      // Refresh presence of every registered device around
      setAllUsers(prev =>
        seedPresence(prev, coords).map(u => (u.id === verified.id ? verified : u))
      );

      try {
        const addr = await getAddressFromCoords(coords.lat, coords.lng);
        setUserLocationLabel(addr.shortAddress || 'Санкт-Петербург');
      } catch {
        /* keep previous label */
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Не удалось обновить геолокацию', 'err');
    } finally {
      setIsLocating(false);
    }
  };

  /** Routes the user to the screen that completes the requested step */
  const handleVerificationStep = (step: VerificationStepId) => {
    if (step === 'geo') {
      handleRefreshLocation();
      return;
    }
    setProfileSection('edit');
    handleTabChange('profile');
  };


  // Register / cancel registration for an official SportBuddy event
  const handleToggleEventRegistration = (event: OfficialEvent) => {
    if (!currentUser) return;
    void toggleEventRegistration(event.id, currentUser.id).then((updated) => {
      if (!updated) return;
      setSelectedEvent(updated);
      setEventsRefreshKey(k => k + 1);
    }).catch((error) => setAuthNotice(error instanceof Error ? error.message : 'Не удалось изменить регистрацию'));
  };

  // Participant confirmed arrival → organizer gets a push-style notification
  const handleCheckedIn = (updatedTraining: Training) => {
    setTrainings(prev => prev.map(t => (t.id === updatedTraining.id ? updatedTraining : t)));
    setSelectedTraining(updatedTraining);

    const myCheckIn = currentUser ? getMyCheckIn(updatedTraining.id, currentUser.id) : undefined;
    if (myCheckIn && updatedTraining.createdBy !== CURRENT_USER_ID) {
      // Notify the organizer (delivered locally + via FCM in the native build)
      setLocalNotifications(prev => [buildArrivalNotification(myCheckIn, updatedTraining), ...prev]);
    }

  };

  // Organizer opens a chat with an arrived participant
  const handleMessageParticipant = (participant: UserProfile) => {
    setSelectedTraining(null);
    if (!isPremium) {
      notify('Чат с участниками доступен с Premium.', 'err');
      return;
    }
    const isFriend = (currentUser?.friendIds || []).includes(participant.id);
    const chatId = buildChatId(CURRENT_USER_ID, participant.id);
    setChatCategory(isFriend ? 'friends' : 'matches');
    handleTabChange('chats');
    setTimeout(() => handleOpenChat(chatId), 120);
  };

  // Organizer finishes a training → rating flow unlocks
  const handleCompleteTraining = async (training: Training) => {
    if (!currentUser) return;
    try {
      const updated = await completeTraining(training);
      setTrainings(prev => prev.map(t => (t.id === updated.id ? updated : t)));
      if (selectedTraining?.id === updated.id) setSelectedTraining(updated);

      // The creator earns a daily credit only for a training they actually
      // GPS-checked into and completed on its scheduled day.
      const credit = await creditWorkout(currentUser, 'organizer-completion', updated);
      if (credit.ok) {
        setCurrentUser(credit.user);
        setAllUsers(prev => prev.map(u => (u.id === credit.user.id ? credit.user : u)));
        setLocalNotifications(prev => [{
          id: `notif_organizer_credit_${updated.id}`,
          title: '🏋️ Проведённая тренировка засчитана',
          message: `«${updated.title}» подтверждена. Всего тренировок: ${credit.total}.`,
          type: 'reward', time: 'только что', read: false
        }, ...prev]);
      }

      if (pendingRatings(updated).length > 0) {
        setSelectedTraining(null);
        setRatingTraining(updated);
      }
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      const messages: Record<string, string> = {
        'not-training-day': 'Завершить тренировку можно только в её календарный день.',
        'missing-training-date': 'У тренировки не указана корректная дата — создайте её заново через календарь.',
        'training-not-started': 'Сначала должно наступить время начала тренировки.',
        'organizer-not-checked-in': 'Сначала отметьтесь на месте по GPS как организатор.'
      };
      notify(messages[code] || 'Не удалось завершить тренировку.', 'err');
    }
  };

  // A participant has been rated by the organizer
  const handleParticipantRated = (updatedTraining: Training, participant: UserProfile) => {
    setTrainings(prev => prev.map(t => (t.id === updatedTraining.id ? updatedTraining : t)));
    setRatingTraining(updatedTraining);
    setAllUsers(prev => prev.map(u => (u.id === participant.id ? participant : u)));
    if (currentUser?.id === participant.id) setCurrentUser(participant);
  };

  /** Participant completed the short post-training survey about the organizer. */
  const handleOrganizerRated = async (updatedTraining: Training, organizer: UserProfile) => {
    if (!currentUser) return;
    setTrainings(prev => prev.map(t => (t.id === updatedTraining.id ? updatedTraining : t)));
    setAllUsers(prev => prev.map(u => (u.id === organizer.id ? organizer : u)));
    setOrganizerRatingTraining(null);

    // This is the ONLY participant path to a workout credit.
    const credit = await creditWorkout(currentUser, 'participant-completion', updatedTraining);
    if (credit.ok) {
      setCurrentUser(credit.user);
      setAllUsers(prev => prev.map(u => (u.id === credit.user.id ? credit.user : u)));
      setLocalNotifications(prev => [{
        id: `notif_participant_credit_${updatedTraining.id}`,
        title: '🏋️ Тренировка подтверждена',
        message: `«${updatedTraining.title}» засчитана в прогресс. Всего тренировок: ${credit.total}.`,
        type: 'reward', time: 'только что', read: false
      }, ...prev]);
    } else if (credit.reason === 'already-credited') {
      setLocalNotifications(prev => [{
        id: `notif_daily_limit_${updatedTraining.id}`,
        title: 'Участие подтверждено ✅',
        message: `Сегодня уже есть зачёт тренировки. Оценка сохранена, следующий зачёт доступен через ${formatCooldown(credit.cooldownMs ?? msUntilNextCredit())}.`,
        type: 'system', time: 'только что', read: false
      }, ...prev]);
    } else {
      setLocalNotifications(prev => [{
        id: `notif_credit_blocked_${updatedTraining.id}`,
        title: 'Оценка сохранена ✅',
        message: 'Тренировка не добавлена в прогресс: зачёт возможен только в календарный день тренировки после подтверждённого участия.',
        type: 'system', time: 'только что', read: false
      }, ...prev]);
    }
  };

  const trainingsAwaitingRating = useMemo(
    () => getTrainingsAwaitingRating(trainings),
    [trainings]
  );

  // Завершённая видеозапись тренировки уходит в ленту через тот же диалог
  // подписи, что и обычное видео из галереи. Выдуманных зрителей нет:
  // приложение не ведёт трансляцию, а записывает видео на устройстве.
  const handlePublishBroadcast = (title: string, durationSec: number, file: File | null) => {
    if (!currentUser) return;
    if (!requirePublishingVerification()) return;

    const mins = Math.floor(durationSec / 60);
    const secs = durationSec % 60;
    const duration = mins > 0 ? `${mins} мин ${secs} сек` : `${secs} сек`;

    if (!file) {
      notify('Устройство не поддержало видеозапись — опубликуйте видео или фото из галереи', 'err');
      return;
    }

    openCaptionDialog(file, true);
    setPendingCaption(`🎥 Запись тренировки «${title}» · ${duration} · ${currentUser.locationName}`);
    notify('Запись готова — добавьте подпись и опубликуйте');
  };

  /** Готовит выбранный файл и открывает модалку подписи. */
  const openCaptionDialog = useCallback((file: File, isVideo?: boolean) => {
    setPostPublicConsent(false);
    setPendingMedia({ file, isVideo: isVideo ?? file.type.startsWith('video') });
    setPendingCaption(
      (isVideo ?? file.type.startsWith('video'))
        ? 'Моё видео с тренировки в Санкт-Петербурге 🎥'
        : 'Фото с тренировки в Санкт-Петербурге 📸'
    );
  }, []);

  /** Кнопка «Из галереи»: native — системный picker, web — input[type=file]. */
  const handleOpenGallery = async () => {
    triggerHapticImpact('medium');
    if (!requirePublishingVerification()) return;
    if (!isNativeApp) { mediaInputRef.current?.click(); return; }
    try {
      const file = await pickPhotoFromGallery();
      if (file) setEditingFeedPhoto(file);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Галерея недоступна', 'err');
    }
  };

  /** Web-ветка input[type=file]: фото и видео. */
  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !currentUser) return;
    if (!requirePublishingVerification()) return;

    const isVideo = file.type.startsWith('video');
    if (isVideo) openCaptionDialog(file, true);
    else setEditingFeedPhoto(file);
  };

  /** Публикация подготовленного медиа в ленту. */
  const publishPendingMedia = async () => {
    if (!pendingMedia || !currentUser || uploadProgress !== null) return;
    if (!postPublicConsent) {
      notify('Перед публикацией отдельно подтвердите распространение содержания записи и данных автора.', 'err');
      return;
    }
    const { file, isVideo } = pendingMedia;

    uploadAbortRef.current?.abort();
    const ctrl = new AbortController();
    uploadAbortRef.current = ctrl;
    setUploadProgress(0);

    try {
      const { secureUrl } = await uploadMedia(file, {
        folder: isVideo ? 'sportbuddy/feed/video' : 'sportbuddy/feed/image',
        resourceType: isVideo ? 'video' : 'image',
        tags: ['feed', currentUser.id],
        onProgress: setUploadProgress,
        signal: ctrl.signal
      });

      if (CURRENT_USER_ID !== currentUser.id) throw new Error('Аккаунт изменился. Откройте публикацию заново.');
      const post = await createPost(
        pendingCaption.trim() || 'Новая публикация',
        currentUser.sports[0] || 'Общее',
        secureUrl,
        isVideo ? 'video' : 'image',
        currentUser,
        postPublicConsent
      );
      if (!post) {
        notify('Публикация недоступна: проверьте Premium и верификацию.', 'err');
        return;
      }
      setFeedPosts(prev => [post, ...prev]);
      setPendingMedia(null);
      setPendingCaption('');
      setPostPublicConsent(false);
      notify('Публикация добавлена в ленту');
    } catch (error) {
      if (!ctrl.signal.aborted) {
        notify(error instanceof Error ? error.message : 'Не удалось опубликовать файл', 'err');
      }
    } finally {
      setUploadProgress(null);
    }
  };

  // Create Comment
  const handleSendComment = async (postId: string) => {
    if (!newCommentText.trim()) return;
    const comment = await createComment(postId, newCommentText);
    setFeedPosts(prev => prev.map(p => {
      if (p.id === postId) {
        const comments = p.comments || [];
        return {
          ...p,
          comments: [...comments, comment],
          commentsCount: comments.length + 1
        };
      }
      return p;
    }));
    setNewCommentText('');
    triggerHapticImpact('light');
  };

  // Capacitor Camera -> Cloudinary -> профиль
  const handleUpdateAvatar = async () => {
    if (!currentUser || uploadProgress !== null) return;

    let file: File | null = null;
    try {
      file = await takeAvatarPhoto();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Камера недоступна', 'err');
      return;
    }
    if (!file) return;

    uploadAbortRef.current?.abort();
    const ctrl = new AbortController();
    uploadAbortRef.current = ctrl;
    setUploadProgress(0);

    try {
      const avatar = await uploadToCloudinary(file, {
        folder: 'sportbuddy/avatars',
        tags: ['avatar', currentUser.id],
        onProgress: setUploadProgress,
        signal: ctrl.signal
      });

      const next = await updateProfile({ avatar }) ?? { ...currentUser, avatar };
      setCurrentUser(next);
      // Раньше allUsers не обновлялся — аватар оставался старым в списках
      setAllUsers(prev => prev.map(u => (u.id === next.id ? next : u)));
      const verified = await syncVerification(next);
      setCurrentUser(verified);
      setAllUsers(prev => prev.map(u => u.id === verified.id ? verified : u));
      notify('Фото обновлено — верификация пересчитана');
    } catch (error) {
      if (!ctrl.signal.aborted) {
        notify(error instanceof CloudinaryUploadError
          ? error.message
          : 'Не удалось загрузить фото', 'err');
      }
    } finally {
      setUploadProgress(null);
    }
  };

  // YooKassa return page works without react-router and returns to Profile.
  if (paymentSuccess) {
    return <SuccessScreen onContinue={handlePaymentSuccessContinue} />;
  }

  // Guests use a separate read-only shell; authenticated state is never simulated.
  if (!account) {
    if (showAuth || authNotice) return <AuthScreen initialNotice={authNotice} onAuthenticated={handleAuthenticated}
      onBrowse={()=>{setShowAuth(false);setAuthNotice('');}} />;
    return <Suspense fallback={<EliteSplash />}>
      <GuestApp initialTab={guestTab} onSignIn={tab=>{setGuestTab(tab);setActiveTab(tab);if(tab==='feed')setHomeMode('feed');setShowAuth(true);}} />
    </Suspense>;
  }

  if (loadError && !currentUser && !isLoading) {
    return <div className="min-h-[100svh] bg-slate-950 text-slate-100 flex flex-col items-center justify-center gap-4 p-6 text-center">
      <p role="alert">{loadError}</p>
      <button disabled={isRefreshing} onClick={() => void fetchAllData()} className="rounded-xl bg-emerald-500 px-5 py-3 text-slate-950 disabled:opacity-50">
        {isRefreshing ? 'Загрузка…' : 'Повторить попытку'}
      </button>
    </div>;
  }

  if (currentUser?.isSuspended) {
    return <div className="flex min-h-[100svh] items-center justify-center bg-slate-950 px-6 text-slate-100">
      <div className="w-full max-w-sm rounded-[28px] border border-rose-500/40 bg-slate-900/95 p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl border border-rose-500/40 bg-rose-500/10 text-3xl">⛔</div>
        <h2 className="mt-4 text-lg font-black text-white">Аккаунт временно ограничен</h2>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          Доступ к действиям SportBuddy78 приостановлен администрацией. Для уточнения обратитесь в поддержку.
        </p>
        <a href="mailto:support@sportbuddy78.ru" className="mt-4 block rounded-2xl bg-emerald-500 px-4 py-3 text-xs font-black text-slate-950">
          Написать в поддержку
        </a>
        <button onClick={handleLogout} className="mt-2 w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-xs font-bold text-slate-300">
          Выйти из аккаунта
        </button>
      </div>
    </div>;
  }

  // Gender onboarding gate: mandatory once, immutable afterwards. It drives
  // the opposite-gender discovery feed, so it must be set before entry.
  if (needsGenderGate && currentUser) {
    return (
      <div className="flex min-h-[100svh] items-center justify-center bg-slate-950 px-6 text-slate-100">
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          className="w-full max-w-sm rounded-[28px] border border-slate-700/70 bg-slate-900/90 p-6 shadow-2xl"
        >
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl border-2 border-emerald-400/60 bg-emerald-500/10 text-3xl">
            🤝
          </div>
          <h2 className="text-center text-xl font-black tracking-tight text-white">
            Почти готово, {currentUser.name.split(' ')[0] || 'чемпион'}!
          </h2>
          <p className="mt-2 text-center text-xs leading-relaxed text-slate-400">
            Укажите пол — мы покажем вам анкеты противоположного пола для знакомств
            и симпатий. <b className="text-slate-200">Изменить выбор после этого нельзя.</b>
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              onClick={() => { setPendingGender('male'); }}
              className={`flex flex-col items-center gap-2 rounded-2xl border py-5 transition active:scale-[0.97] ${
                pendingGender === 'male'
                  ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-800 bg-slate-950 text-slate-400'
              }`}
            >
              <span className="text-3xl">🙋‍♂️</span>
              <span className="text-sm font-bold">Мужчина</span>
            </button>
            <button
              onClick={() => { setPendingGender('female'); }}
              className={`flex flex-col items-center gap-2 rounded-2xl border py-5 transition active:scale-[0.97] ${
                pendingGender === 'female'
                  ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-800 bg-slate-950 text-slate-400'
              }`}
            >
              <span className="text-3xl">🙋‍♀️</span>
              <span className="text-sm font-bold">Женщина</span>
            </button>
          </div>

          <button
            onClick={confirmGender}
            disabled={!pendingGender}
            className="mt-4 w-full rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-400 py-3.5 text-sm font-black text-slate-950 transition active:scale-[0.98] disabled:opacity-40"
          >
            Подтвердить и продолжить
          </button>
          <p className="mt-3 flex items-center justify-center gap-1 text-center text-[10px] text-slate-600">
            <Lock className="h-3 w-3" /> Выбор сохраняется навсегда
          </p>
        </motion.div>
      </div>
    );
  }

  if (isLoading) {
    return <EliteSplash />;
  }

  const openCityTrainer = async (id:string) => {
    const epoch=directoryEpoch.current,uid=CURRENT_USER_ID;
    const user=id===currentUser?.id?currentUser:(await loadPublicProfilesByIds([id]))[0];
    if(epoch!==directoryEpoch.current||uid!==CURRENT_USER_ID)return;
    if(!user)throw new Error('Анкета недоступна');
    setSelectedUserModal(user);
  };
  const openCityCategory = (category:CityCategory,id?:string) => {
    if(['leisure','rinks','recovery'].includes(category)&&!operations.featureFlags.activeLeisureEnabled)return;
    if(category==='places'){setPlacesInitialId(id||'');setIsPlacesOpen(true);return;}
    if(category==='events'){
      handleTabChange('feed');setHomeMode('feed');setShowHomeEvents(true);
      if(id){const epoch=directoryEpoch.current,uid=CURRENT_USER_ID;void refreshEvents().then(events=>{if(epoch!==directoryEpoch.current||uid!==CURRENT_USER_ID)return;const event=events.find(e=>e.id===id&&e.status==='published'&&e.category==='spectator');if(event)setSelectedEvent(event);else notify('Событие больше недоступно','err');}).catch(()=>notify('Не удалось открыть событие','err'));}
      return;
    }
    if(category==='trainers'&&id){void openCityTrainer(id).catch(()=>notify('Анкета тренера недоступна','err'));return;}
    setCityTargetId(id||'');setLeisureEventId('');setCitySection(category);
    window.scrollTo({top:0,behavior:'smooth'});
  };
  const backToCity=()=>{setCitySection('hub');setCityTargetId('');setLeisureEventId('');window.scrollTo({top:0,behavior:'smooth'});};

  const unreadNotifCount = notifications.filter(n => !n.read).length;
  const markNotifications=(ids:string[])=>{
    if(!currentUser||!ids.length)return;
    const uid=currentUser.id,selected=new Set(ids);
    setLocalNotifications(previous=>previous.map(n=>selected.has(n.id)?{...n,read:true}:n));
    const serverIds=safeServerNotifications.filter(n=>selected.has(n.id)&&!n.read).map(n=>n.id);
    if(serverIds.length)void readNotifications(serverIds).then(()=>{
      if(CURRENT_USER_ID===uid)setServerNotifications(previous=>previous.map(n=>selected.has(n.id)?{...n,read:true}:n));
    }).catch(()=>{if(CURRENT_USER_ID===uid)notify('Не удалось отметить уведомления','err');});
  };
  const handleNotificationOpen=(n:AppNotification)=>{
    triggerHapticImpact('light');markNotifications([n.id]);
    if(n.link){setIsNotifModalOpen(false);setPendingNotificationLink(n.link);}
  };

  return (
    <div className={`sb-app-shell ${(activeTab==='feed'||activeTab==='leisure'||activeTab==='discover'||activeTab==='trainings'||activeTab==='chats'||activeTab==='profile')?'sb-elite-shell':''} relative min-h-[100svh] bg-slate-950 text-slate-100 pb-24 font-sans antialiased`}>
      <AmbientBackdrop />

      {/* 1. Header Bar */}
      <EliteHeader currentUser={currentUser} userLocationLabel={userLocationLabel} isOffline={isOffline} isRefreshing={isRefreshing} isPremium={isPremium}
        messagesActive={activeTab==='chats'} unreadNotifCount={unreadNotifCount} chatUnreadCount={chatUnreadCount} installAutoPrompt={!welcomeTrialShown&&!isGuideOpen}
        onNotifications={()=>setIsNotifModalOpen(true)} onMessages={()=>handleTabChange('chats')}
        onProfile={()=>{setProfileSection('overview');handleTabChange('profile');}} onGuide={()=>{triggerHapticImpact('light');setIsGuideOpen(true);}} onRefresh={fetchAllData}/>
      {(loadError || loadWarning) && <div role="status" className="mx-4 my-2 rounded-xl bg-amber-500/15 p-3 text-sm text-amber-200">
        {loadError || loadWarning}
      </div>}
      {(operations.maintenanceMode||operations.error)&&<div role="status" className="mx-4 my-3 rounded-xl bg-amber-950 p-4 text-sm text-amber-100">{operations.maintenanceMode?operations.maintenanceMessage:operations.error}</div>}
      {((activeTab==='discover'&&!operations.featureFlags.datingEnabled)||(activeTab==='leisure'&&['leisure','rinks','recovery'].includes(citySection)&&!operations.featureFlags.activeLeisureEnabled)||(activeTab==='profile'&&profileSection==='passport'&&!operations.featureFlags.sportPassportEnabled))&&<div role="status" className="mx-4 my-3 rounded-xl bg-slate-900 p-4 text-slate-200">Раздел временно отключён. Другие разделы доступны через нижнее меню.</div>}
      <AppAnnouncements placement={activeTab} />
      {currentUser && (activeTab==='profile' || activeTab==='chats' || activeTab==='discover' || isComplaintOpen) && (socialIdentityLoading || socialIdentityError) &&
        <div role="status" className="mx-4 my-3 rounded-xl bg-slate-900 p-3 text-sm text-slate-300">
          {socialIdentityLoading ? 'Загружаем имена и фотографии…' : socialIdentityError}
          {!socialIdentityLoading && <button type="button" disabled={isOffline || isRefreshing}
            onClick={()=>setSocialIdentityRetry(value=>value+1)} className="ml-2 text-lime-300 underline disabled:opacity-50">Повторить</button>}
        </div>}

      {currentUser && profilesNextCursor && (activeTab === 'discover' || needsFullDirectory) && <div role="status" className="mx-4 my-3 rounded-2xl border border-emerald-400/20 bg-slate-900 p-4 text-sm text-slate-300">
        <p>{profilesError || (profilesLoading ? 'Загружаем анкеты…' : needsFullDirectory
          ? 'Для полного списка людей и рейтинга нужно загрузить остальные анкеты.'
          : 'Есть ещё анкеты. Посмотрите следующую подборку.')}</p>
        {!profilesLoading && <button type="button" disabled={isRefreshing || isOffline}
          onClick={() => void loadMoreProfiles(needsFullDirectory)}
          className="mt-3 rounded-xl bg-lime-300 px-4 py-2 font-bold text-slate-950 disabled:opacity-50">
          {profilesError ? 'Повторить загрузку' : 'Загрузить ещё анкеты'}
        </button>}
      </div>}


      {/* Offline Pending Action Toast */}
      {pendingSyncCount > 0 && (
        <div className="relative z-10 mx-auto w-full max-w-md px-4 mt-2 lg:max-w-5xl">
          <div className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-2.5 flex items-center justify-between text-xs text-slate-200">
            <span className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
              <span>В очереди <b>{pendingSyncCount}</b> действий (отправка при сети)</span>
            </span>
            <button
              onClick={() => syncOfflineQueue().then(c => { if(c>0) setPendingSyncCount(0); })}
              className="text-emerald-400 font-bold hover:underline"
            >
              Синхронизировать
            </button>
          </div>
        </div>
      )}

      {/* 2. Main Tab Body with Framer Motion Animation */}
      <main {...mobileGestures} className="sb-main relative z-10 mx-auto w-full max-w-md px-4 pt-3 lg:max-w-5xl">
            {currentUser && !isGuideOpen && operations.featureFlags.assistantEnabled && <OnboardingAssistant key={currentUser.id} visible={activeTab === 'chats'} onNavigate={handleAssistantNavigate} />}
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={activeTab}
            custom={direction}
            initial={{ opacity: 0, x: reduceMotion ? 0 : direction * 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: reduceMotion ? 0 : direction * -40 }}
            transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 350, damping: 30 }}
          >
            {/* ==================== TAB 1: DISCOVER (ЗНАКОМСТВА) ==================== */}

            {activeTab === 'discover' && operations.featureFlags.datingEnabled && (
              <div className="sb-people">
                <ElitePeopleNav section={peopleSection} onChange={setPeopleSection} matchCount={currentUser?.matchIds.length||0} requestCount={currentUser?.friendRequestsReceived?.length||0}/>
                {peopleSection==='matches' && currentUser && <EliteMatches user={currentUser} allUsers={allUsers} loading={socialIdentityLoading} onSearch={()=>setPeopleSection('search')} onOpen={setSelectedUserModal} onChat={goToChatWith} isPremium={isPremium}/>}
                {peopleSection==='friends' && currentUser && <FriendsSection key={friendsNotificationVersion} elite user={currentUser} allUsers={allUsers} syncError={Object.values(friendSyncErrors).some(Boolean)} isPremium={isPremium} onUpdateUser={applyFriendUpdate} onOpenProfile={setSelectedUserModal} onOpenChat={goToFriendChat} onGoPremium={()=>{setProfileSection('tariff');handleTabChange('profile');}}/>}
                {peopleSection==='search' && <>
                <ElitePeopleControls sports={SPORT_FILTERS} sport={discoverSportFilter} mode={discoverViewMode} onSport={setDiscoverSportFilter} onMode={mode=>{setDiscoverViewMode(mode);if(mode==='nearby')handleRefreshLocation();}}/>
                {/* Verification banner — unlocks the nearby radar */}
                {currentUser && verification && !verification.isVerified && discoverViewMode !== 'nearby' && (
                  <VerificationCard user={currentUser} onStepAction={handleVerificationStep} />
                )}

                {/* VIEW 0: NEARBY RADAR (5 km) */}
                {discoverViewMode === 'nearby' && currentUser ? (
                  <NearbyRadar
                    currentUser={currentUser}
                    allUsers={allUsers.filter(u=>!u.relationshipOnly)}
                    myCoords={hasCurrentLocation ? userCoords : null}
                    locationLabel={userLocationLabel}
                    onSelectUser={(u) => setSelectedUserModal(u)}
                    onRefreshLocation={handleRefreshLocation}
                    onFixVerification={() => handleVerificationStep('avatar')}
                    isLocating={isLocating}
                  />
                ) : /* VIEW 1: MAP OF ALL PROFILES */
                discoverViewMode === 'map' ? (
                  <div className="space-y-3">
                    <div className="bg-slate-900/60 p-3 rounded-2xl border border-slate-800 flex items-center justify-between text-xs">
                      <span className="text-slate-300">Спортсмены, поделившиеся местоположением</span>
                      <span className="text-emerald-400 font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {hasCurrentLocation ? 'Местоположение определено' : 'Обзор Санкт-Петербурга'}
                      </span>
                    </div>
                    <Suspense fallback={<MapFallback height="460px" />}>
                      <LeafletMap
                        center={userCoords}
                        showCurrentLocation={hasCurrentLocation}
                        zoom={12}
                        users={allUsers.filter(u => !u.relationshipOnly && u.id !== CURRENT_USER_ID && u.hasUsedGeolocation)}
                        onSelectUser={(u) => setSelectedUserModal(u)}
                        height="460px"
                      />
                    </Suspense>
                  </div>
                ) : (
                  <div>
                    {currentCandidate ? <EliteCandidateCard key={currentCandidate.id} user={currentCandidate}
                      image={photoUrl(getDiscoveryPhoto(currentCandidate),800)}
                      location={districtLabel(currentCandidate.districtId)||currentCandidate.locationName}
                      distance={hasCurrentLocation&&currentCandidate.hasUsedGeolocation?calculateDistanceKm(userCoords.lat,userCoords.lng,currentCandidate.lat,currentCandidate.lng):undefined}
                      busy={likePending} onLike={()=>void handleLikeCandidate(currentCandidate)} onSkip={()=>handleSkipCandidate(currentCandidate.id)} onOpen={()=>setSelectedUserModal(currentCandidate)}/>
                    : <ElitePeopleEmpty
                      title={publicProfilesStale?'Анкеты пока не загрузились':profilesNextCursor?'Посмотрим следующие анкеты?':'Вы просмотрели всех кандидатов!'}
                      description={publicProfilesStale?'Не удалось получить список с сервера. Попробуйте снова.':profilesNextCursor?'В этой подборке больше нет подходящих анкет. Загрузите следующую страницу с теми же фильтрами.':'Загляните позже или сбросьте фильтры, чтобы посмотреть анкеты снова.'}
                      disabled={profilesLoading||isRefreshing||(isOffline&&!!profilesNextCursor)}
                      action={profilesLoading?'Загружаем…':publicProfilesStale?'Повторить загрузку':profilesNextCursor?'Следующие анкеты':'Смотреть анкеты заново'}
                      onAction={()=>{if(publicProfilesStale){void fetchAllData();return;}if(profilesNextCursor){void loadMoreProfiles();return;}triggerHapticImpact('light');setSwipedIds([]);try{localStorage.removeItem('sportbuddy_swiped_ids_v1');}catch{}}}/>}
                  </div>
                )}
                </>}
              </div>
            )}

            {/* ==================== TAB 2: TRAININGS (ТРЕНИРОВКИ) ==================== */}
            {activeTab === 'trainings' && (
              <div className="sb-activity">
                <EliteActivityHeader section={activitySection} onChange={setActivitySection} isPremium={isPremium}
                  onRun={()=>setRunView('start')} onRoutes={()=>setRunView('routes')} onBike={()=>setRunView('bike')} onCreate={handleOpenCreateTraining}
                  onPlaces={()=>{triggerHapticImpact('light');setIsPlacesOpen(true);}}/>
                {currentUser&&activitySection!=='ranking'&&<EliteActivityStats user={currentUser} runRevision={runRevision} creditsStatus={isOffline?'stale':creditSync?.owner===currentUser.id?creditSync.status:'loading'} expanded={activitySection==='personal'}
                  onProfile={()=>{setProfileSection('overview');handleTabChange('profile');}}/>}
                {/* Pending participant ratings for the organizer */}
                {trainingsAwaitingRating.length > 0 && (
                  <div className="space-y-2">
                    {trainingsAwaitingRating.map(t => (
                      <button
                        key={t.id}
                        onClick={() => { triggerHapticImpact('medium'); setRatingTraining(t); }}
                        className="w-full bg-gradient-to-r from-amber-950/60 via-slate-900 to-amber-950/60 border-2 border-amber-500/60 rounded-3xl p-3.5 flex items-center gap-3 text-left active:scale-[0.99] transition shadow-xl"
                      >
                        <span className="text-2xl shrink-0">⭐️</span>
                        <div className="flex-1 min-w-0">
                          <h4 className="text-xs font-black text-white truncate">
                            Оцените участников тренировки
                          </h4>
                          <p className="text-[11px] text-slate-300 truncate">
                            «{t.title}» • ждут оценки: {pendingRatings(t).length}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-amber-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                {trainingIdentityError && <div role="status" className="rounded-xl bg-slate-900 p-3 text-sm text-amber-200">
                  {trainingIdentityError} <button type="button" className="underline" onClick={()=>setTrainingIdentityRetry(value=>value+1)}>Повторить</button>
                </div>}
                {activitySection==='catalog'&&<>
                  <div className="sb-activity-section-head"><div><h2 className="sb-elite-heading">КАТАЛОГ ТРЕНИРОВОК</h2><p>Официальные SB78 и спортивное сообщество</p></div></div>
                  <TrainingCalendar trainings={calendarTrainings} selectedDay={calendarDay} onSelectDay={setCalendarDay}/>
                  <div className="sb-elite-card sb-activity-filters">
                    <EliteActivityScope scope={activityScope} onChange={setActivityScope} source={activitySource} onSource={setActivitySource}/>
                    <div className="sb-activity-filter-head"><span><Filter size={15}/> Вид спорта</span><button type="button" aria-pressed={onlyMyTrainings} onClick={()=>setOnlyMyTrainings(value=>!value)}>Мои записи</button></div>
                    <div className="sb-activity-chips" aria-label="Фильтр по виду спорта">{SPORT_FILTERS.map(sport=><button type="button" key={sport} aria-pressed={trainingSportFilter===sport} onClick={()=>setTrainingSportFilter(sport)}>{sport}</button>)}</div>
                    <DistrictSelect value={trainingDistrictFilter} onChange={setTrainingDistrictFilter} label="Район места встречи" emptyLabel="Все районы"/>
                    <div className="sb-activity-filter-quick">{getDistrict(currentUser?.districtId)&&<button type="button" onClick={()=>setTrainingDistrictFilter(currentUser?.districtId||'')}>Мой район</button>}{trainingDistrictFilter&&<button type="button" onClick={()=>setTrainingDistrictFilter('')}>Все районы</button>}</div>
                    {trainingDistrictFilter&&<p className="sb-activity-note">Тренировки без указанного района доступны в разделе «Все районы».</p>}
                    <div className="sb-activity-chips" aria-label="Уровень тренировки">{([{id:'all',label:'Любой уровень'},{id:'amateur',label:'Начинающие'},{id:'semi-pro',label:'Любители+'},{id:'pro',label:'Профи'}] as const).map(item=><button type="button" key={item.id} aria-pressed={trainingLevelFilter===item.id} onClick={()=>setTrainingLevelFilter(item.id)}>{item.label}</button>)}</div>
                  </div>
                {/* Official SportBuddy events */}
                {currentUser && (
                  <OfficialEvents
                    elite
                    currentUser={currentUser}
                    onOpenEvent={(e) => setSelectedEvent(e)}
                    isAdminUser={isAdminUser}
                    onOpenAdmin={() => {
                      if (isAdminUser) setIsAdminOpen(true);
                      else setIsAdminAccessOpen(true);
                    }}
                    refreshKey={eventsRefreshKey}
                  />
                )}

                <PersonalTrainers userId={CURRENT_USER_ID} onBooked={()=>setTrainerRequestsVersion(v=>v+1)} key={CURRENT_USER_ID} refreshKey={rankingRefreshKey} onSelectUser={candidate=>openCityTrainer(candidate.id)}/>

                <TrainerBookings key={`trainer-out-${CURRENT_USER_ID}`} refreshKey={trainerRequestsVersion} onChat={id=>setPendingNotificationLink('#chat='+encodeURIComponent(id))}/>
                </>}
                {activitySection==='personal'&&<>
                  <div className="sb-activity-section-head"><div><h2 className="sb-elite-heading">МОИ ТРЕНИРОВКИ</h2><p>Записи, организованные тренировки и история</p></div></div>
                  <EliteActivityScope scope={personalActivityScope} onChange={setPersonalActivityScope}/>
                  <TrainerBookings key={`trainer-personal-${CURRENT_USER_ID}`} refreshKey={trainerRequestsVersion} onChat={id=>setPendingNotificationLink('#chat='+encodeURIComponent(id))}/>
                </>}
                {activitySection==='ranking'&&<>
                  <div className="sb-activity-section-head"><div><h2 className="sb-elite-heading">РЕЙТИНГ СПБ</h2><p>Результаты спортивного сообщества</p></div></div>
                {/* Community leaderboard */}
                <Suspense fallback={<div role="status" className="sb-elite-card p-4 text-sm text-slate-300">Загружаем рейтинг…</div>}><Leaderboard
                  onConfigureVisibility={()=>{setActiveTab('profile');setProfileSection('edit');}}
                  currentUserId={CURRENT_USER_ID}
                  refreshKey={rankingRefreshKey}
                  onSelectUser={async (id) => {
                    const epoch=directoryEpoch.current, uid=CURRENT_USER_ID;
                    const user=id===currentUser?.id?currentUser:(await loadPublicProfilesByIds([id]))[0];
                    if(epoch!==directoryEpoch.current || CURRENT_USER_ID!==uid)return;
                    if(!user)throw new Error('Анкета недоступна');
                    setSelectedUserModal(user);
                  }}
                /></Suspense>

                </>}
                {activitySection!=='ranking'&&(()=>{
                  const rows=activitySection==='catalog'?filteredTrainings:personalTrainings;
                  return rows.length===0?<EliteActivityEmpty
                    title={activitySection==='catalog'?'Тренировок не найдено':'Пока нет тренировок'}
                    description={activitySection==='catalog'?'Измените параметры поиска или организуйте свою тренировку.':'Здесь появятся ваши записи и завершённые тренировки. Запись не означает подтверждённое участие.'}
                    onReset={activitySection==='catalog'?resetActivityFilters:undefined}/>
                    :<Virtuoso key={activitySection} useWindowScroll data={rows} increaseViewportBy={{top:300,bottom:600}} computeItemKey={(_,tr)=>tr.id}
                      itemContent={(_,tr)=><TrainingCard training={tr} creator={creatorsById.get(tr.createdBy)} currentUserId={CURRENT_USER_ID}
                        currentUser={currentUser} userCoords={hasCurrentLocation?userCoords:null}
                        pending={trainingJoinPending.has(CURRENT_USER_ID+':'+tr.id)} onSelect={setSelectedTraining} onJoin={handleJoinTraining} onShare={handleShareTraining}/>}
                      components={{Item:VirtuosoSpacedItem}}/>;
                })()}
              </div>
            )}

            {/* ==================== TAB 3: CHATS (ЧАТЫ) — PREMIUM ONLY ==================== */}
            {activeTab === 'leisure' && currentUser && (
              <div className="sb-city-container">
                <div hidden={citySection!=='hub'}><Suspense fallback={<p role="status" className="p-8 text-slate-400">Загружаем город…</p>}><CityHub leisureEnabled={operations.featureFlags.activeLeisureEnabled} onOpen={openCityCategory}/></Suspense></div>
                {citySection!=='hub'&&<div className="sb-city-subsection">
                  <button type="button" className="sb-elite-card sb-city-back" onClick={backToCity}><ChevronRight className="rotate-180" size={19}/> Город</button>
                  {citySection==='trainers'&&<PersonalTrainers userId={CURRENT_USER_ID} initialOpen onBooked={()=>setTrainerRequestsVersion(v=>v+1)} key={`city-trainers-${CURRENT_USER_ID}`} refreshKey={rankingRefreshKey} onSelectUser={candidate=>openCityTrainer(candidate.id)}/>}
                  {citySection==='recovery'&&operations.featureFlags.activeLeisureEnabled&&<Suspense fallback={<p role="status" className="p-8 text-slate-400">Загружаем восстановление…</p>}><CityMassage key={`city-massage-${cityTargetId}`} initialItemId={cityTargetId}/></Suspense>}
                  {(citySection==='leisure'||citySection==='rinks')&&operations.featureFlags.activeLeisureEnabled&&<Suspense fallback={<p role="status" className="p-8 text-slate-400">Загружаем активный отдых…</p>}>
                    <LeisureSection key={currentUser.id+citySection+cityTargetId} user={currentUser} users={allUsers} isPremium={isPremium} initialEventId={leisureEventId} initialCategory={citySection==='rinks'?'rink':'destination'} initialDestinationId={cityTargetId}
                      onOpenUser={setSelectedUserModal} onOpenTariff={()=>{setProfileSection('tariff');handleTabChange('profile');}}/>
                  </Suspense>}
                </div>}
              </div>
            )}

            {activeTab==='chats'&&currentUser&&(<Suspense fallback={<p role="status" className="sb-elite-card p-4 text-sm">Загружаем сообщения…</p>}>
              {!isPremium?<EliteChatPaywall user={currentUser} users={allUsers} unread={unreadNotifCount}
                onNotifications={()=>setIsNotifModalOpen(true)} onPremium={()=>{setProfileSection('tariff');handleTabChange('profile');}}/>
              :openChatThread&&(openChatCompanion||openChatIsGroup)&&chatCategoryFor(currentUser,openChatThread)!==null
                ?<EliteChatConversation key={currentUser.id+':'+openChatThread.id} thread={openChatThread} user={currentUser} users={allUsers} companion={openChatCompanion}
                  scrollRef={chatScrollRef} offline={chatMessagesOffline} safetyWarning={safetyWarning} typingNames={typingNames} draft={chatDraft} sending={chatSending}
                  replyTarget={chatReplyTarget} deleteTarget={chatDeleteTargetId} trainings={trainings}
                  onBack={()=>{triggerHapticImpact('light');setOpenChatId(null);}} onReport={id=>{setComplaintContactId(id);setComplaintChatId(openChatThread.id);setIsComplaintOpen(true);}}
                  onDraft={updateChatDraft} onSend={handleSendChatMessage} onReply={setChatReplyTarget} onDeleteTarget={setChatDeleteTargetId} onDelete={handleDeleteMessage}
                  onDismissWarning={()=>{triggerHapticImpact('light');setSafetyWarning(null);}} onTraining={setSelectedTraining}/>
                :<EliteChatList user={currentUser} users={allUsers} threads={visibleChatThreads} allThreads={allVisibleChatThreads} filter={chatListFilter}
                  onFilter={value=>{triggerHapticImpact('light');setChatListFilter(value);setOpenChatId(null);if(value!=='all')setChatCategory(value);}}
                  search={chatSearch} onSearch={setChatSearch} onOpen={selectChatFromList} onDiscover={()=>{
                    if(chatListFilter==='trainers'||chatListFilter==='trainings'||chatListFilter==='events'){setActivitySection('catalog');handleTabChange('trainings');}
                    else{setPeopleSection('search');handleTabChange('discover');}
                  }}
                  onRequests={()=>{if(operations.featureFlags.datingEnabled){setPeopleSection('friends');handleTabChange('discover');}else{setProfileSection('overview');handleTabChange('profile');}}} requestCount={friendRequestsCount} notificationsUnread={unreadNotifCount} onNotifications={()=>setIsNotifModalOpen(true)}/>}
            </Suspense>)}

            {/* ==================== TAB 4: FEED (ЛЕНТА) ==================== */}
            {activeTab === 'feed' && (
              <div className="sb-elite-home">
                <div className="sb-elite-segments" aria-label="Разделы главной">
                  <button type="button" aria-pressed={homeMode==='overview'} onClick={()=>setHomeMode('overview')}>Обзор</button>
                  <button type="button" aria-pressed={homeMode==='feed'} onClick={()=>setHomeMode('feed')}>Лента</button>
                </div>
                {homeMode==='overview'&&currentUser&&<EliteHome user={currentUser} trainings={trainings} joinedIds={actualJoinedTrainingIds} runRevision={runRevision}
                  onRun={()=>setRunView('start')} onRoutes={()=>setRunView('routes')} onCreate={handleOpenCreateTraining}
                  onTrainings={()=>{setActivitySection('catalog');resetActivityFilters();handleTabChange('trainings');}}
                  onPlaces={()=>setIsPlacesOpen(true)} onEvents={()=>{setHomeMode('feed');setShowHomeEvents(true);}}
                  onProfile={()=>{setProfileSection('overview');handleTabChange('profile');}} onTraining={setSelectedTraining}/>}
                {homeMode==='feed'&&<div className="sb-elite-feed">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-black text-white tracking-tight">Лента сообщества</h2>
                    <p className="text-xs text-slate-400">Достижения и тренировки сообщества</p>
                  </div>
                  
                  <button
                    onClick={() => {
                      triggerHapticImpact('medium');
                      if (!requirePublishingVerification()) return;
                      setIsCreatePostOpen(true);
                    }}
                    className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 transition shadow shrink-0 ${
                      canPublishToFeed
                        ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 shadow-[0_0_15px_rgba(245,158,11,0.4)]'
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}
                  >
                    <Newspaper className="w-4 h-4" /> 
                    <span>Пост {canPublishToFeed ? '' : '🔒'}</span>
                  </button>
                </div>

                {/* Спортивная афиша — медиа и поиск компании, не тренировки */}
                {currentUser && (
                  <div id="sb-home-events"><CitySportsEvents currentUser={currentUser}
                    onOpenChat={(event)=>void openEventGroupChat(event)}
                    refreshKey={eventsRefreshKey} /></div>
                )}

                {currentUser && operations.featureFlags.storiesEnabled && <Stories key={currentUser.id} user={currentUser} canPublish={canPublishToFeed} onLocked={()=>{requirePublishingVerification();}}/>}

                {/* Live broadcast & gallery publishing */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => {
                      triggerHapticImpact('medium');
                      if (!requirePublishingVerification()) return;
                      setIsBroadcastOpen(true);
                    }}
                    className={`p-3.5 rounded-3xl border-2 text-left transition active:scale-95 ${
                      canPublishToFeed
                        ? 'bg-gradient-to-br from-rose-950/60 to-slate-900 border-rose-500/60 shadow-[0_0_18px_rgba(244,63,94,0.2)]'
                        : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="relative flex h-2 w-2">
                        <span className={`absolute inline-flex h-full w-full rounded-full ${canPublishToFeed ? 'bg-rose-400 animate-ping' : 'bg-slate-600'} opacity-75`} />
                        <span className={`relative inline-flex rounded-full h-2 w-2 ${canPublishToFeed ? 'bg-rose-500' : 'bg-slate-600'}`} />
                      </span>
                      <span className={`text-xs font-black ${canPublishToFeed ? 'text-rose-300' : 'text-slate-400'}`}>
                        Видеозапись {canPublishToFeed ? '' : '🔒'}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-snug">
                      Запись видео с места тренировки
                    </p>
                  </button>

                  <button
                    onClick={handleOpenGallery}
                    disabled={uploadProgress !== null}
                    className={`p-3.5 rounded-3xl border-2 text-left transition active:scale-95 ${
                      canPublishToFeed
                        ? 'bg-gradient-to-br from-emerald-950/60 to-slate-900 border-emerald-500/60 shadow-[0_0_18px_rgba(16,185,129,0.2)]'
                        : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-base">🖼</span>
                      <span className={`text-xs font-black ${canPublishToFeed ? 'text-emerald-300' : 'text-slate-400'}`}>
                        Из галереи {canPublishToFeed ? '' : '🔒'}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-snug">
                      Фото или видео с телефона
                    </p>
                  </button>
                </div>

                <input
                  ref={mediaInputRef}
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleGalleryUpload}
                  className="hidden"
                />

                <PartnerFeedSection key={currentUser?.id} />

                {feedLoading && <p role="status" className="text-sm text-slate-400">Обновляем публикации…</p>}
                {feedError && <div role="alert" className="rounded-2xl border border-amber-500/30 p-4 text-sm text-amber-200">{feedError}<button type="button" className="mt-2 block min-h-11 font-bold" onClick={refreshFeed}>Повторить загрузку</button></div>}
                {/* Feed — virtualised: only visible posts stay mounted */}
                <Virtuoso
                  useWindowScroll
                  data={feedPosts}
                  increaseViewportBy={{ top: 400, bottom: 800 }}
                  computeItemKey={(_, post) => post.id}
                  itemContent={(_, post) => (
                    <PostCard
                      post={post}
                      currentUserId={CURRENT_USER_ID}
                      currentUserAvatar={currentUser?.avatar}
                      isCommentsOpen={activeCommentPostId === post.id}
                      commentDraft={newCommentText}
                      onToggleLike={handleToggleLikePost}
                      onToggleComments={handleToggleComments}
                      onShare={handleSharePost}
                      onCommentDraftChange={setNewCommentText}
                      onSendComment={handleSendComment}
                    />
                  )}
                  components={{
                    Item: VirtuosoSpacedItem,
                    EmptyPlaceholder: feedLoading || feedError ? () => null : FeedEmptyPlaceholder
                  }}
                />

                </div>}
              </div>
            )}

            {/* ==================== TAB 4: PROFILE (ПРОФИЛЬ) ==================== */}
            {activeTab === 'profile' && currentUser && (
              <div className="sb-profile pb-6">
                <EliteProfileNav section={profileSection} onChange={section=>{triggerHapticImpact('light');setProfileSection(section);window.scrollTo({top:0,behavior:reduceMotion?'instant':'smooth'});}}/>

                {/* Anti-fraud banner visible on every profile section */}
                {!hasPersonalPhoto(currentUser) && profileSection !== 'edit' && (
                  <button
                    onClick={() => setProfileSection('edit')}
                    className="w-full bg-rose-950/60 border-2 border-rose-500/60 rounded-3xl p-3.5 flex items-center gap-3 text-left transition active:scale-[0.99]"
                  >
                    <span className="text-2xl shrink-0">⚠️</span>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-black text-white">
                        Аккаунт будет удалён через {hoursUntilDeletion(currentUser)} ч
                      </h4>
                      <p className="text-[11px] text-slate-300 mt-0.5">
                        Загрузите личное фото — защита сообщества от мошенников
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-rose-400 shrink-0" />
                  </button>
                )}

                {profileSection === 'edit' && (<Suspense fallback={<div role="status" className="p-6 text-center text-slate-400">Загружаем раздел…</div>}>
                  <ProfileEditor
                    user={currentUser}
                    onUpdateUser={(u) => {
                      setCurrentUser(u);
                      setAllUsers(prev => prev.map(x => (x.id === u.id ? u : x)));
                    }}
                  />
                </Suspense>)}

                {profileSection === 'tariff' && (<Suspense fallback={<div role="status" className="p-6 text-center text-slate-400">Загружаем раздел…</div>}>
                  <PricingSection
                    user={currentUser} boxEnabled={operations.featureFlags.boxEnabled}
                  />
                </Suspense>)}

                {profileSection === 'legal' && (<Suspense fallback={<div role="status" className="p-6 text-center text-slate-400">Загружаем раздел…</div>}>
                  <LegalSection
                    onReport={() => {
                      triggerHapticNotification('warning');
                      setIsComplaintOpen(true);
                    }}
                    onAdminTrigger={handleVersionTap}
                  />
                </Suspense>)}

                {profileSection === 'passport' && operations.featureFlags.sportPassportEnabled && (
                  <SportPassportView key={currentUser.id}
                    user={currentUser}
                    onBack={() => setProfileSection('overview')}
                    onUserUpdate={(next) => {
                      setCurrentUser(previous=>previous?.id===next.id?{...previous,sportPassport:next.sportPassport}:previous);
                      setAllUsers(prev => prev.map(item => item.id===next.id?{...item,sportPassport:next.sportPassport}:item));
                    }}
                  />
                )}

                {profileSection === 'overview' && (
                  <>
                {/* Profile Card & Avatar */}
                <div className="sb-elite-card sb-profile-main-card">
                  <ProfileSummary
                    user={currentUser}
                    friendsCount={friendsCount}
                    isPremium={isPremium}
                    avatar={avatarUrl(currentUser.avatar, 160) || AVATAR_FALLBACK}
                    onUpdateAvatar={handleUpdateAvatar}
                    birthday={currentUser.birthDate ? (currentUser.hideBirthDate
                      ? `${calculateAge(currentUser.birthDate) ?? currentUser.age} лет · дата рождения скрыта`
                      : `День рождения · ${formatBirthDate(currentUser.birthDate)}`) : undefined}
                  />

                  {/* Bio & Sports */}
                  <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-2">
                    <p className="text-xs text-slate-300 leading-relaxed italic">"{currentUser.bio}"</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {currentUser.sports.map(s => (
                        <span key={s} className="text-[11px] bg-emerald-500/10 text-emerald-400 px-2.5 py-1 rounded-full border border-emerald-500/30 font-semibold">
                          #{s}
                        </span>
                      ))}
                    </div>

                    {/* Photo portfolio preview */}
                    {(currentUser.photoPortfolio?.length || 0) > 0 && (
                      <div className="pt-2">
                        <p className="text-[11px] font-bold text-slate-400 mb-1.5">
                          📸 Портфолио ({currentUser.photoPortfolio?.length}/5)
                        </p>
                        <div className="flex gap-2 overflow-x-auto no-scrollbar">
                          {currentUser.photoPortfolio?.map((url, i) => (
                            <img
                              key={i}
                              src={cldUrl(url, { width: 160, height: 160, crop: 'fill' })}
                              alt={`Спортивное фото ${i + 1}`}
                              loading="lazy"
                              className="w-20 h-20 rounded-2xl object-cover border border-slate-700 shrink-0"
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {operations.featureFlags.sportPassportEnabled && <SportPassportCard
                  user={currentUser}
                  onOpen={() => {
                    triggerHapticImpact('light');
                    setProfileSection('passport');
                  }}
                />}

                <EliteProfileQuickLinks boxEnabled={operations.featureFlags.boxEnabled}
                  onProgress={()=>document.getElementById('profile-progress')?.scrollIntoView({block:'start',behavior:reduceMotion?'instant':'smooth'})}
                  onPremium={()=>{setProfileSection('tariff');window.scrollTo({top:0,behavior:'instant'});}}
                  onBox={()=>document.getElementById('profile-box')?.scrollIntoView({block:'start',behavior:reduceMotion?'instant':'smooth'})}/>
                <div id="profile-progress"><MedalsSection key={currentUser.id}
                  user={currentUser}
                  onUpdateUser={updated=>setCurrentUser(previous=>previous?.id===updated.id?{...previous,medalProgress:updated.medalProgress,medalTier:updated.medalTier,totalDailyMedals:updated.totalDailyMedals,dailyMedalStreak:updated.dailyMedalStreak,lastClaimedDate:updated.lastClaimedDate}:previous)}
                  onOpenModal={(title,subtitle,content)=>{if(CURRENT_USER_ID===currentUser.id)openRewardModal(title,subtitle,content);}}
                /></div>
                <WorkoutProgress user={currentUser}/>
                <div id="profile-box"><RewardsSection key={currentUser.id}
                  boxEnabled={operations.featureFlags.boxEnabled} user={currentUser}
                  onUpdateUser={updated=>setCurrentUser(previous=>previous?.id===updated.id?{...previous,claimedBoxTiers:updated.claimedBoxTiers,rewardItems:updated.rewardItems}:previous)}
                  onOpenModal={(title,subtitle,content)=>{if(CURRENT_USER_ID===currentUser.id)openRewardModal(title,subtitle,content);}}
                /></div>
                <PromoSection key={currentUser.id} user={currentUser}
                  onUpdateUser={updated=>setCurrentUser(previous=>previous?.id===updated.id?{...previous,subscriptionPlan:updated.subscriptionPlan,premiumUntil:updated.premiumUntil,rewardPremiumEndsAt:updated.rewardPremiumEndsAt,redeemedPromoCodes:updated.redeemedPromoCodes}:previous)}/>
                {/* Countdown to the next signed-up training */}
                <div className="space-y-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-400 px-1 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-400" /> Мои ближайшие тренировки
                  </h4>
                  <UpcomingTrainings
                    // Account-specific journal prevents stale demo/cache
                    // participant records from appearing for a new athlete.
                    trainings={actualJoinedTrainings}
                    joinedTrainingIds={actualJoinedTrainingIds}
                    userId={CURRENT_USER_ID}
                    onOpenTraining={(t) => setSelectedTraining(t)}
                  />
                </div>

                {/* Compact stats with expandable full breakdown */}
                <ProfileStatsSection
                  user={currentUser}
                  trainings={trainings}
                  joinedTrainingIds={actualJoinedTrainingIds}
                />

                <div id="trainer-requests"><TrainerBookings key={`trainer-in-${CURRENT_USER_ID}`} incoming={currentUser.personalTrainer?.enabled===true} refreshKey={trainerRequestsVersion} forceOpen={trainerRequestsOpen} onChat={id=>setPendingNotificationLink('#chat='+encodeURIComponent(id))}/></div>
                {operations.featureFlags.sportPassportEnabled&&<PersonalTrainerPanel userId={currentUser.id} onOpenVerification={()=>{setProfileSection('passport');setTimeout(()=>document.getElementById('personal-trainer-verification')?.scrollIntoView({block:'start',behavior:'smooth'}),150);}} onChanged={trainer=>setCurrentUser(old=>old?{...old,personalTrainer:trainer}:old)}/>}
                <BusinessBillingPanel />
                {/* Admin entry point — only visible to actual administrators or via secret tap trigger */}
                {isAdminUser && (
                  <button
                    onClick={() => {
                      triggerHapticImpact('medium');
                      if (isAdminUser) setIsAdminOpen(true);
                      else setIsAdminAccessOpen(true);
                    }}
                    className="w-full bg-gradient-to-r from-amber-950/60 via-slate-900 to-amber-950/60 border-2 border-amber-500/60 rounded-3xl p-4 flex items-center gap-3 text-left active:scale-[0.99] transition shadow-xl"
                  >
                    <div className="w-11 h-11 rounded-2xl bg-amber-500 flex items-center justify-center shrink-0">
                      <ShieldAlert className="w-5 h-5 text-slate-950" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-black text-white">
                        {isAdminUser ? 'Кабинет администратора' : 'Подтвердить вход администратора'}
                      </h4>
                      <p className="text-[11px] text-slate-300 truncate">
                        Создание официальных мероприятий SportBuddy
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-amber-400 shrink-0" />
                  </button>
                )}

                {/* Interface theme customisation (Premium) */}
                <ThemeSection
                  theme={theme}
                  onChange={setTheme}
                  isPremium={isPremium}
                  onGoPremium={() => setProfileSection('tariff')}
                />

                {/* Personal goals & progress tracking */}
                <GoalsSection user={currentUser} />

                {/* Participant rating from organizers */}
                <RatingSection user={currentUser} compact />

                {/* Friends list (Premium) */}
                <div id="profile-friends" /><FriendsSection key={friendsNotificationVersion}
                  user={currentUser}
                  allUsers={allUsers}
                  syncError={Object.values(friendSyncErrors).some(Boolean)}
                  isPremium={isPremium}
                  onUpdateUser={applyFriendUpdate}
                  onOpenProfile={(u) => setSelectedUserModal(u)}
                  onOpenChat={goToFriendChat}
                  onGoPremium={() => setProfileSection('tariff')}
                />

                  </>
                )}

                <div className="border-t border-slate-800 pt-5">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHapticImpact('medium');
                      handleLogout();
                    }}
                    className="flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl border border-rose-400/25 bg-rose-500/5 px-5 py-4 text-base font-bold text-rose-300 transition hover:bg-rose-500/10 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                  >
                    <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
                    Выйти из аккаунта
                  </button>
                  <p className="mt-2 text-center text-xs leading-relaxed text-slate-500">
                    Профиль, фотографии и награды сохранятся.
                  </p>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Official event details */}
      <Modal
        isOpen={!!selectedEvent}
        onClose={() => setSelectedEvent(null)}
        title={selectedEvent?.category==='spectator'?'Спортивное событие Петербурга':'Мероприятие SportBuddy'}
        subtitle={selectedEvent ? getCategoryConfig(selectedEvent.category).label : undefined}
        maxWidth="lg"
        footer={
          selectedEvent && currentUser && (() => {
            const registered = isRegistered(selectedEvent, currentUser.id);
            const full = selectedEvent.participantIds.length >= selectedEvent.participantsMax;
            if(selectedEvent.category==='spectator'){
              const ticketUrl=verifiedTicketUrl(selectedEvent);
              return (
                <div className="grid grid-cols-2 gap-2 w-full">
                  <button
                    onClick={() => shareContent(
                      `Идём на: ${selectedEvent.title}`,
                      `${selectedEvent.tagline} • ${selectedEvent.dateLabel} • ${selectedEvent.locationName}`,
                      window.location.href
                    )}
                    className="px-3 py-3 bg-slate-800 text-slate-200 font-bold rounded-2xl text-xs flex items-center justify-center gap-1.5"
                  >
                    <Share2 className="w-4 h-4" /> Поделиться
                  </button>
                  {ticketUrl ? (
                    <a href={ticketUrl} target="_blank" rel="noopener noreferrer"
                      className="px-3 py-3 bg-amber-400/10 border border-amber-400/40 text-amber-300 font-black rounded-2xl text-xs flex items-center justify-center gap-1.5">
                      <Ticket className="w-4 h-4"/> Купить билет
                    </a>
                  ) : <span />}
                  {registered && (
                    <button onClick={()=>void openEventGroupChat(selectedEvent)}
                      className="px-3 py-3 bg-sky-500/15 border border-sky-500/40 text-sky-300 font-black rounded-2xl text-xs">
                      💬 Чат события
                    </button>
                  )}
                  <button
                    onClick={() => handleToggleEventRegistration(selectedEvent)}
                    disabled={!registered && full}
                    className={`py-3 font-black rounded-2xl text-xs transition ${registered?'bg-rose-500 text-white':full?'bg-slate-800 text-slate-500':'bg-sky-400 text-slate-950'}`}
                  >
                    {registered?'Не иду':full?'Лимит группы достигнут':'Иду / ищу компанию'}
                  </button>
                </div>
              );
            }
            return (
              <div className="flex gap-2 w-full">
                <button
                  onClick={() => shareContent(
                    `Мероприятие SportBuddy: ${selectedEvent.title}`,
                    `${selectedEvent.tagline} • ${selectedEvent.dateLabel} • ${selectedEvent.locationName}`,
                    window.location.href
                  )}
                  className="px-4 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-2xl text-xs transition flex items-center gap-1.5"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleToggleEventRegistration(selectedEvent)}
                  disabled={!registered && full}
                  className={`flex-1 py-3 font-black rounded-2xl text-xs transition active:scale-95 ${
                    registered
                      ? 'bg-rose-500 text-white'
                      : full
                      ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-gradient-to-r from-emerald-500 to-emerald-400 text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.45)]'
                  }`}
                >
                  {registered ? 'Отменить участие ❌' : full ? 'Мест больше нет' : '🏆 Зарегистрироваться'}
                </button>
              </div>
            );
          })()
        }
      >
        {selectedEvent && (
          <div className="space-y-4 text-xs">
            {selectedEvent.coverUrl && (
              <img
                src={cldUrl(selectedEvent.coverUrl, { width: 720, height: 360, crop: 'fill' })}
                width={720} height={360} loading="lazy" decoding="async"
                alt={selectedEvent.title}
                className="w-full h-40 object-cover rounded-2xl border border-slate-800"
              />
            )}

            {selectedEvent.videoUrl && (
              <video
                src={selectedEvent.videoUrl}
                poster={videoPoster(selectedEvent.videoUrl)}
                preload="metadata"
                controls playsInline
                className="w-full max-h-56 rounded-2xl border border-slate-800 bg-black"
              />
            )}

            <div>
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase bg-emerald-500 text-slate-950 px-2 py-1 rounded-lg mb-2">
                ✓ {selectedEvent.category==='spectator'?'Источник и билеты проверены':'Официальное мероприятие'}
              </span>
              <h3 className="text-lg font-black text-white leading-snug">{selectedEvent.title}</h3>
              <p className="text-emerald-400 font-semibold mt-0.5">{selectedEvent.tagline}</p>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 space-y-2">
              <p className="flex items-center gap-2 text-slate-200">
                <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
                {selectedEvent.dateLabel} • {selectedEvent.time}
              </p>
              <p className="flex items-center gap-2 text-slate-200">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
                {selectedEvent.locationName} ({selectedEvent.address})
              </p>
              {selectedEvent.prizePool && (
                <p className="flex items-center gap-2 text-amber-300 font-bold">
                  🏆 {selectedEvent.prizePool}
                </p>
              )}
              {selectedEvent.entryFee && (
                <p className="text-slate-300">🎟 Участие: {selectedEvent.entryFee}</p>
              )}
            </div>

            <p className="text-slate-200 leading-relaxed bg-slate-950 p-3.5 rounded-2xl border border-slate-800">
              {selectedEvent.description}
            </p>

            <ProgressBar
              percentage={eventFillPercent(selectedEvent)}
              label={`Участники: ${selectedEvent.participantIds.length} / ${selectedEvent.participantsMax}`}
              subLabel={`Свободно ${Math.max(0, selectedEvent.participantsMax - selectedEvent.participantIds.length)}`}
              color={eventFillPercent(selectedEvent) > 85 ? 'amber' : 'emerald'}
              height="sm"
            />

            <Suspense fallback={<MapFallback height="180px" />}>
              <LeafletMap
                center={{ lat: selectedEvent.lat, lng: selectedEvent.lng }}
                zoom={14}
                height="180px"
              />
            </Suspense>
          </div>
        )}
      </Modal>

      {/* Admin panel — only for support@sportbuddy78.ru */}
      {currentUser && (
        <Suspense fallback={null}>
          <AdminPanel
            isOpen={isAdminOpen}
            onClose={() => setIsAdminOpen(false)}
            currentUser={currentUser}
            authorized={isAdminUser}
            onEventsChanged={() => setEventsRefreshKey(k => k + 1)}
          />
        </Suspense>
      )}

      {/* Mandatory OTP step: support@sportbuddy78.ru receives a new code on every login */}
      <Suspense fallback={null}>
        <AdminAccessModal
          isOpen={isAdminAccessOpen}
          onClose={() => setIsAdminAccessOpen(false)}
          onVerified={() => {
            setAdminSessionVersion((v) => v + 1);
            setIsAdminAccessOpen(false);
            setIsAdminOpen(true);
          }}
        />
      </Suspense>

      {/* First sign-in after registration: public 30-day beta welcome */}
      <Modal
        isOpen={welcomeTrialShown}
        onClose={() => setWelcomeTrialShown(false)}
        title="Добро пожаловать в SportBuddy78"
        subtitle={isBetaActive() ? "Premium бесплатно до конца 2026 года · подтвердите профиль для публикаций" : "Пройдите верификацию — откройте 30 дней Premium"}
        footer={
          <button
            onClick={() => setWelcomeTrialShown(false)}
            className="w-full rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-400 py-3.5 text-sm font-black text-slate-950 active:scale-[0.98]"
          >
            Начать свой путь
          </button>
        }
      >
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl border-2 border-amber-400/60 bg-gradient-to-br from-amber-500/30 to-emerald-500/20 text-4xl shadow-[0_0_30px_rgba(251,191,36,0.2)]">
            {currentUser?.isVerified ? '🎉' : '🛡️'}
          </div>
          <div>
            {currentUser?.isVerified ? (
              <>
                <h3 className="sb-display text-base font-black text-white">{isBetaActive() ? 'Premium открыт до конца 2026 года' : '30 дней Premium активированы'}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  Вход через VK ID подтвердил вашу личность — верификация пройдена автоматически.
                  {isBetaActive() ? 'Чаты и публикации открыты. SportBuddy BOX станет доступен с 1 января 2027 года.' : 'Чаты, публикации и SportBuddy BOX доступны по условиям Premium.'}
                  На бесплатном тарифе доступны 5 совпадений за 7 дней; Premium снимает это ограничение.
                </p>
              </>
            ) : (
              <>
                <h3 className="sb-display text-base font-black text-white">{isBetaActive() ? 'Подтвердите профиль для публикаций' : 'Верификация открывает Premium'}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  {isBetaActive() ? 'Premium уже открыт для всех до конца 2026 года. Добавьте личное фото и одно фото в портфолио, чтобы подтвердить профиль и публиковать в ленте. SportBuddy BOX откроется 1 января 2027 года.' : 'Добавьте личное фото и одно фото в портфолио — после проверки получите 30 дней Premium бесплатно: чаты, публикации и BOX по условиям программы. На бесплатном тарифе доступны 5 совпадений за 7 дней; Premium снимает лимит.'}
                </p>
              </>
            )}
          </div>
          {!currentUser?.isVerified && (
            <div className="rounded-2xl border border-slate-700 bg-slate-950/70 p-3 text-left">
              <p className="text-[11px] font-bold text-slate-300">Что нужно для верификации:</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                📸 Личное фото лица · 🖼 одно спортивное фото в портфолио · ⏱ в течение 24 часов.
                Без верификации аккаунт удаляется, но вы сможете зарегистрироваться заново.
              </p>
            </div>
          )}

          {isBetaActive() && (
            <div className="rounded-2xl border border-amber-400/45 bg-amber-400/[0.08] p-3.5 text-left">
              <p className="text-[11px] font-black text-amber-300">🎁 О призовых SportBuddy BOX</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{TEST_PERIOD_MESSAGE}</p>
            </div>
          )}

          <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/[0.07] p-3.5 text-left">
            <p className="text-[11px] font-black text-emerald-300">Помогите сделать SportBuddy78 лучше</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
              Пользуйтесь сервисом: создавайте и посещайте тренировки, отмечайтесь по GPS,
              пробуйте календарь, чаты и медали. Если заметите проблему или неудобный сценарий,
              сообщите нам через раздел «Право» или поддержку.
            </p>
          </div>

          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
            Культ спорта и здоровых отношений • Санкт-Петербург
          </p>
        </div>
      </Modal>

      {/* Возможности проекта: показываются новичку один раз, дальше — по кнопке в шапке */}
      <WelcomeGuide
        isOpen={isGuideOpen}
        onClose={closeGuide}
        userName={currentUser?.name}
        onStart={() => {
          closeGuide();
          setActiveTab('discover');
        }}
      />

      {/* Safety complaint: choose a real chat contact, then open a prefilled support email */}
      <ComplaintModal
        isOpen={isComplaintOpen}
        onClose={() => { setIsComplaintOpen(false); setComplaintContactId(undefined); setComplaintChatId(undefined); }}
        reporter={currentUser}
        contacts={reportableChatContacts}
        initialContactId={complaintContactId}
        initialChatId={complaintChatId}
      />

      {/* Rate participants after a finished training */}
      <RateParticipantsModal
        isOpen={!!ratingTraining}
        onClose={() => setRatingTraining(null)}
        training={ratingTraining}
        organizer={currentUser}
        allUsers={allUsers}
        onRated={handleParticipantRated}
      />

      {/* Participant survey: rates the organizer after a real completed session */}
      <RateOrganizerModal
        isOpen={!!organizerRatingTraining}
        onClose={() => setOrganizerRatingTraining(null)}
        training={organizerRatingTraining}
        participant={currentUser}
        organizer={
          organizerRatingTraining
            ? allUsers.find((u) => u.id === organizerRatingTraining.createdBy) ?? null
            : null
        }
        onSubmitted={handleOrganizerRated}
      />

      {/* Video recording studio (full screen) */}
      <Suspense fallback={null}>
        <LiveBroadcast
          isOpen={isBroadcastOpen}
          onClose={() => setIsBroadcastOpen(false)}
          authorName={currentUser?.name || 'Спортсмен'}
          locationLabel={userLocationLabel}
          onPublish={handlePublishBroadcast}
        />
      </Suspense>

      {(isPlacesOpen || isVenuePickerOpen) && <Suspense fallback={<div role="status" className="fixed inset-0 z-[80] grid place-items-center bg-slate-950 text-emerald-300">Загружаем площадки…</div>}>
        <PlacesSection
          isOpen={true}
          selectionMode={isVenuePickerOpen}
          eliteMode
          initialVenueId={isVenuePickerOpen?undefined:placesInitialId}
          onClose={() => { setIsPlacesOpen(false); setIsVenuePickerOpen(false); }}
          onCreateTraining={handleCreateTrainingFromVenue}
        />
      </Suspense>}

      {/* 3. Bottom Navigation Bar. Admin workspace owns the whole viewport. */}
      {!isAdminOpen && !isAdminAccessOpen && (
        <BottomNav
          elite
          activeTab={activeTab}
          onChangeTab={handleTabChange}
          unreadCount={unreadNotifCount}
          chatUnreadCount={chatUnreadCount}
          isPremium={isPremium}
        />
      )}

      {runView&&currentUser&&<Suspense fallback={<div role="status" className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/90">{runView==='bike'?'Загрузка SB78 BIKE…':'Загрузка SB78 RUN…'}</div>}><RunPanel key={currentUser.id+runView} userId={currentUser.id} initialView={runView==='routes'?'routes':'start'} initialActivity={runView==='bike'?'bike':'run'} onCreateCourseTraining={handleCreateTrainingFromCourse} onClose={()=>setRunView(null)} onSaved={()=>setRunRevision(value=>value+1)}/></Suspense>}

      {/* 4. MODALS */}

      {/* MODAL 1: MATCH CELEBRATION */}
      <Modal variant="elite"
        isOpen={!!matchedUser} onClose={()=>setMatchedUser(null)}
        title="ВЫ НА ОДНОЙ ВОЛНЕ!" subtitle="Общие интересы. Новые знакомства"
        footer={<div className="sb-match-actions">
          <button type="button" className="sb-elite-action" onClick={()=>{triggerHapticImpact('medium');if(matchedUser)goToChatWith(matchedUser);}}>{isPremium?<MessageCircle size={18}/>:<Lock size={18}/>} Начать общение</button>
          <button type="button" onClick={()=>setMatchedUser(null)}>Продолжить поиск</button>
        </div>}>
        {matchedUser&&<EliteMatchContent user={currentUser} match={matchedUser} isPremium={isPremium}/>}
      </Modal>

      {/* MODAL 2: USER PROFILE DETAILS */}
      <Modal
        isOpen={!!selectedUserModal}
        onClose={() => setSelectedUserModal(null)}
        title="Анкета спортсмена"
        variant="elite"
        footer={
          selectedUserModal && selectedUserModal.id !== CURRENT_USER_ID && !currentUser?.matchIds.includes(selectedUserModal.id) ? (
            <div className="flex gap-2 w-full">
              <button
                disabled={likePending} onClick={() => { handleSkipCandidate(selectedUserModal.id); setSelectedUserModal(null); }}
                className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-2.5 rounded-2xl text-xs transition"
              >
                Пропустить
              </button>
              <button
                onClick={() => { const target=selectedUserModal;void handleLikeCandidate(target).then(ok=>{if(ok)setSelectedUserModal(previous=>previous?.id===target.id?null:previous);}); }}
                disabled={likePending} className="flex-1 sb-elite-action py-2.5 rounded-2xl text-xs flex items-center justify-center gap-1"
              >
                <Heart className="w-4 h-4 fill-slate-950 stroke-none" /> Симпатия
              </button>
            </div>
          ) : undefined
        }
      >
        {selectedUserModal && (
          <div className="space-y-4">
            {/* Friend action (Premium) */}
            {currentUser && selectedUserModal.id !== CURRENT_USER_ID && (() => {
              const status = getFriendStatus(currentUser, selectedUserModal.id);
              const cfg = {
                none:     { text: '➕ Добавить в друзья', cls: 'bg-emerald-500 text-slate-950' },
                sent:     { text: '⏳ Заявка отправлена — отменить', cls: 'bg-slate-800 text-slate-300 border border-slate-700' },
                received: { text: '✅ Принять заявку в друзья', cls: 'bg-amber-500 text-slate-950' },
                friends:  { text: '👥 Вы друзья — написать', cls: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/50' }
              }[status];
              return (
                <button
                  onClick={() => {
                    if (status === 'friends') {
                      setSelectedUserModal(null);
                      goToFriendChat(selectedUserModal);
                    } else {
                      handleFriendAction(selectedUserModal);
                    }
                  }}
                  className={`w-full py-3 rounded-2xl font-black text-xs transition active:scale-95 ${cfg.cls} ${!isPremium ? 'opacity-70' : ''}`}
                >
                  {isPremium ? cfg.text : '🔒 Друзья — только для Premium'}
                </button>
              );
            })()}

            <div className="flex items-center gap-3">
              <AvatarImage src={avatarUrl(selectedUserModal.avatar, 128) || AVATAR_FALLBACK} alt="" width={64} height={64} loading="lazy" decoding="async" className="w-16 h-16 rounded-full object-cover border-2 border-emerald-500 shadow" />
              <div>
                <h3 className="text-lg font-black text-white">{selectedUserModal.name}, {selectedUserModal.age}</h3>
                {selectedUserModal.personalTrainer?.status==='verified'&&<div className="mt-2 space-y-2"><TrainerLevelBadge level={selectedUserModal.personalTrainer.trainerLevel} details/><p className="text-sm text-lime-300">{selectedUserModal.personalTrainer.sports.join(' · ')}</p></div>}
                {selectedUserModal.personalTrainer?.status==='verified'&&<div className="mt-3 space-y-2 rounded-xl bg-slate-950 p-3 text-left"><p className="font-bold text-lime-300">{selectedUserModal.personalTrainer.hourlyRate?`${selectedUserModal.personalTrainer.hourlyRate.toLocaleString('ru-RU')} ₽ / 60 минут`:'Стоимость ещё не указана'}</p>{selectedUserModal.personalTrainer.serviceDescription&&<p className="whitespace-pre-wrap break-words text-sm text-slate-300">{selectedUserModal.personalTrainer.serviceDescription}</p>}</div>}
                <p className="text-xs text-emerald-400 flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0" /> {districtLabel(selectedUserModal.districtId) || selectedUserModal.locationName}
                </p>
                <div className="mt-1">
                  <StarRating value={Math.round(computeAverageRating(selectedUserModal))} size="sm" readOnly />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-slate-950 p-3 rounded-2xl border border-slate-800 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px] font-medium">Рейтинг</span>
                <span className="text-amber-400 font-black text-sm">
                  ★ {computeAverageRating(selectedUserModal).toFixed(1)}
                </span>
                <span className="block text-[9px] text-slate-500">
                  {selectedUserModal.ratingCount || 0} оценок
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] font-medium">Тренировок</span>
                <span className="text-slate-200 font-black text-sm">{selectedUserModal.totalWorkouts}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] font-medium">Медалей</span>
                <span className="text-emerald-400 font-black text-sm">🏅 {selectedUserModal.totalDailyMedals}</span>
              </div>
            </div>

            <div>
              <h5 className="text-xs font-bold text-slate-400 mb-1.5">Спортивные дисциплины</h5>
              <div className="flex flex-wrap gap-1.5">
                {selectedUserModal.sports.map(s => (
                  <span key={s} className="text-xs font-bold bg-emerald-500/20 text-emerald-300 px-3 py-1 rounded-full border border-emerald-500/40">
                    {s}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <h5 className="text-xs font-bold text-slate-400 mb-1">О себе и тренировочных целях</h5>
              <p className="text-xs text-slate-200 leading-relaxed bg-slate-950 p-3.5 rounded-2xl border border-slate-800">
                "{selectedUserModal.bio}"
              </p>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL 3: CREATE TRAINING */}
      <Modal
        isOpen={isCreateTrainingOpen}
        variant="elite"
        onClose={() => {
          setIsCreateTrainingOpen(false);
          setSelectedVenueForTraining(null);
          setVenueRentalConfirmed(false);
        }}
        title={newTrSport === 'Походы' ? 'Новый поход' : 'Новая тренировка'}
        subtitle={newTrSport === 'Походы'
          ? 'Найдите компанию для активного отдыха и красивого маршрута'
          : 'Найдите компанию для зала, пробежки или игры'}
      >
        <form onSubmit={handleSubmitTraining} className="sb-activity-form space-y-4 text-xs">
          <button type="button" onClick={() => setIsVenuePickerOpen(true)}
            className="w-full flex items-center gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-left active:scale-[0.99]">
            <MapPin className="w-6 h-6 shrink-0 text-emerald-400" />
            <span><span className="block text-sm font-bold text-emerald-200">{selectedVenueForTraining ? 'Заменить площадку' : 'Выбрать площадку из каталога'}</span>
              <span className="block mt-1 text-xs text-slate-400">Клубы, залы, стадионы · поиск по адресу и карта</span></span>
            <ChevronRight className="w-5 h-5 ml-auto shrink-0" />
          </button>
          {selectedVenueForTraining && (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 space-y-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="font-black text-emerald-200">Площадка: {selectedVenueForTraining.name}</p>
                  <button type="button" onClick={() => { setSelectedVenueForTraining(null); setVenueRentalConfirmed(false); }}
                    className="min-h-11 text-xs text-slate-300 underline">Убрать привязку к площадке</button>
                  <p className="mt-0.5 text-[11px] text-slate-300">{selectedVenueForTraining.address}</p>
                  <p className="mt-1 text-[10px] text-slate-500">
                    {selectedVenueForTraining.sports.includes('Фитнес-зал') ? 'Для входа каждому участнику нужен абонемент или согласованный гостевой визит. Выберите на карте точное место встречи.' : 'SportBuddy не бронирует площадку автоматически. Сначала согласуйте дату и время с владельцем.'}
                  </p>
                </div>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-slate-700 bg-slate-950/70 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={venueRentalConfirmed}
                  onChange={event => setVenueRentalConfirmed(event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-emerald-500"
                />
                <span className="text-[11px] leading-relaxed text-slate-200">
                  {selectedVenueForTraining.sports.includes('Фитнес-зал') ? 'Я уточнил условия посещения клуба и сообщу участникам, какой абонемент или гостевой визит им потребуется.' : 'Я самостоятельно связался с площадкой и подтверждаю, что аренда на выбранное время согласована.'}
                </span>
              </label>
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-300 mb-1">Название тренировки *</label>
            <input
              type="text"
              required
              placeholder={newTrSport === 'Походы'
                ? 'Например: Поход к Линдуловской роще'
                : 'Например: Утренняя интервальная беговая'}
              maxLength={120}
              value={newTrTitle}
              onChange={e => setNewTrTitle(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-300 mb-1">Вид спорта</label>
              <select
                value={newTrSport}
                onChange={e => {
                  setNewTrSport(e.target.value);
                  if (selectedVenueForTraining && !selectedVenueForTraining.sports.includes(e.target.value)) {
                    setSelectedVenueForTraining(null); setVenueRentalConfirmed(false);
                  }
                }}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500 font-semibold"
              >
                {SPORTS.filter(s => s !== 'Активный отдых').map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-300 mb-1">
                {newTrSport === 'Походы' ? 'Сложность маршрута' : 'Уровень участников'}
              </label>
              <select
                value={newTrLevel}
                onChange={e => setNewTrLevel(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500 font-semibold"
              >
                <option value="amateur">{newTrSport === 'Походы' ? 'Лёгкий' : 'Начинающие'}</option>
                <option value="semi-pro">{newTrSport === 'Походы' ? 'Средний' : 'Любитель+'}</option>
                <option value="pro">{newTrSport === 'Походы' ? 'Сложный' : 'Профессионалы'}</option>
              </select>
            </div>
          </div>

          <DistrictSelect value={newTrDistrict} onChange={setNewTrDistrict} label="Район места встречи" emptyLabel="Выберите район" required />
          <p className="text-xs text-slate-400">Укажите район тренировки, даже если живёте в другом. Для похода — район старта.</p>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-bold text-slate-300 mb-1">Дата</label>
              <input
                type="date"
                value={newTrDate}
                min={toDayKey(new Date())}
                onChange={e => setNewTrDate(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-300 mb-1">Время старта</label>
              <input
                type="time"
                value={newTrTime}
                onChange={e => setNewTrTime(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2.5 text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
              />
              <p className="text-[9px] text-emerald-400 font-bold mt-1 truncate">
                {formatDayLabel(newTrDate)}, {newTrTime}
              </p>
            </div>

            <div>
              <label htmlFor="training-participant-gender" className="block font-bold text-slate-300 mb-1">Кто может записаться</label>
              <select id="training-participant-gender" value={newTrGender} onChange={e => setNewTrGender(e.target.value as 'any' | 'male' | 'female')} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2.5 text-slate-100">
                <option value="any">Любой</option>
                <option value="male">Мужчины</option>
                <option value="female">Женщины</option>
              </select>
              <p className="mt-2 text-xs text-slate-400">Ограничение для новых участников. При записи учитывается пол, указанный в профиле.</p>
            </div>
            <div>
              <label className="block font-bold text-slate-300 mb-1">Макс. мест</label>
              <input
                type="number"
                min={2}
                max={100}
                step={1}
                value={newTrMax}
                onChange={e => setNewTrMax(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2.5 text-slate-100 font-mono font-bold"
              />
            </div>
          </div>

          {/* Leaflet Map Point Picker Button */}
          <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-300 flex items-center gap-1">
                <MapPin className="w-4 h-4 text-emerald-400" /> {newTrSport === 'Походы' ? 'Точка старта:' : 'Локация тренировки:'}
              </span>
              <button
                type="button"
                onClick={() => setIsMapSelectorOpen(true)}
                className="text-xs bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 font-bold px-3 py-1 rounded-lg border border-emerald-500/30 transition"
              >
                {selectedVenueForTraining
                  ? (newTrLocationSelected ? '📍 Уточнить место встречи' : '📍 Указать точку площадки')
                  : newTrSport === 'Походы'
                    ? '📍 Выбрать точку старта'
                    : '📍 Выбрать на карте Leaflet'}
              </button>
            </div>
            <p className="font-semibold text-emerald-300 truncate">{newTrAddress}, {newTrCity}</p>
            <p className="text-[10px] text-slate-500 font-mono">Координаты: {newTrCoords.lat.toFixed(4)}, {newTrCoords.lng.toFixed(4)}</p>
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1">
              {newTrSport === 'Походы' ? 'Маршрут и план похода' : 'Описание и план тренировки'}
            </label>
            <textarea
              rows={3}
              placeholder={newTrSport === 'Походы'
                ? 'Куда идём, примерная дистанция, продолжительность, что взять с собой и где встречаемся...'
                : 'Что берем с собой, как находим друг друга, темп пробежки...'}
              maxLength={2000}
              value={newTrDesc}
              onChange={e => setNewTrDesc(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                setIsCreateTrainingOpen(false);
                setSelectedVenueForTraining(null);
                setVenueRentalConfirmed(false);
              }}
              className="px-4 py-2.5 bg-slate-800 text-slate-300 font-bold rounded-xl transition"
            >
              Отменить
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold rounded-xl transition shadow-[0_0_20px_rgba(16,185,129,0.5)] active:scale-95"
            >
              {newTrSport === 'Походы' ? 'Создать поход' : 'Создать тренировку'}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 4: INTERACTIVE MAP PIN SELECTOR FOR NEW TRAINING */}
      <Modal
        isOpen={isMapSelectorOpen}
        onClose={() => setIsMapSelectorOpen(false)}
        title={newTrSport === 'Походы' ? 'Выберите точку старта' : 'Выберите точку на карте'}
        subtitle={newTrSport === 'Походы' ? 'Отметьте место сбора группы' : 'Кликните в любое место OpenStreetMap'}
        maxWidth="lg"
        footer={
          <button
            onClick={() => {
              triggerHapticImpact('medium');
              if (!newTrLocationSelected) { notify('Сначала нажмите на место встречи на карте', 'err'); return; }
              setIsMapSelectorOpen(false);
            }}
            className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold px-6 py-2.5 rounded-xl transition shadow-[0_0_20px_rgba(16,185,129,0.5)] w-full"
          >
            Подтвердить выбранную локацию
          </button>
        }
      >
        <div className="space-y-2">
          <p className="text-xs text-slate-400">
            {newTrSport === 'Походы'
              ? 'Отметьте точку, где участники собираются перед стартом маршрута:'
              : 'Нажмите на любую спортивную площадку, парк или стадион, чтобы прикрепить адрес:'}
          </p>
          <Suspense fallback={<MapFallback height="380px" />}>
            <LeafletMap
              center={newTrCoords}
              zoom={13}
              interactiveSelect={true}
              selectedCoords={newTrLocationSelected ? newTrCoords : null}
              onSelectPoint={(coords, addr) => {
                setNewTrCoords(coords);
                setNewTrLocationSelected(true);
                setNewTrAddress(addr.shortAddress);
                setNewTrCity(addr.city);
              }}
              height="380px"
            />
          </Suspense>
        </div>
      </Modal>

      {/* MODAL 5: TRAINING DETAILS OVERVIEW */}
      <Modal
        isOpen={!!selectedTraining}
        variant="elite"
        onClose={() => setSelectedTraining(null)}
        title="Информация о тренировке"
        footer={
          selectedTraining && (
            trainingStatus(selectedTraining)==='cancelled' ? <div className="w-full space-y-2"><p className="sb-activity-note w-full text-center">Тренировка отменена</p><button type="button" onClick={()=>handleShareTraining(selectedTraining)} className="w-full bg-slate-800 text-slate-200 rounded-xl py-3 text-xs font-bold flex justify-center items-center gap-2"><Share2 size={16}/> Поделиться</button></div> :
            isOrganizer(selectedTraining, CURRENT_USER_ID) ? (
              <div className="w-full space-y-2">
                {trainingStatus(selectedTraining)!=='completed' ? (
                  <button
                    onClick={() => handleCompleteTraining(selectedTraining)}
                    className="w-full py-3 bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black rounded-2xl text-xs transition shadow-[0_0_20px_rgba(245,158,11,0.45)] active:scale-95 flex items-center justify-center gap-2"
                  >
                    🏁 Завершить тренировку и оценить участников
                  </button>
                ) : pendingRatings(selectedTraining).length > 0 ? (
                  <button
                    onClick={() => { setSelectedTraining(null); setRatingTraining(selectedTraining); }}
                    className="w-full py-3 bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black rounded-2xl text-xs transition shadow-[0_0_20px_rgba(245,158,11,0.45)] active:scale-95"
                  >
                    ⭐️ Оценить участников ({pendingRatings(selectedTraining).length})
                  </button>
                ) : (
                  <p className="w-full text-center py-3 bg-slate-950 border border-emerald-500/40 text-emerald-400 font-bold rounded-2xl text-xs">
                    ✅ Тренировка завершена, все подтвердившие участие оценены
                  </p>
                )}
                <button
                  onClick={() => handleShareTraining(selectedTraining)}
                  className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-4 h-4" /> Поделиться
                </button>
              </div>
            ) : trainingStatus(selectedTraining)==='completed' ? (
            <div className="w-full space-y-2">
              {(() => {
                const checkedIn = Boolean(getMyCheckIn(selectedTraining.id, CURRENT_USER_ID)?.verified);
                const pendingSurvey = pendingOrganizerRatings(selectedTraining).includes(CURRENT_USER_ID);
                if (checkedIn && pendingSurvey) {
                  return (
                    <button
                      onClick={() => { setSelectedTraining(null); setOrganizerRatingTraining(selectedTraining); }}
                      className="w-full py-3 bg-gradient-to-r from-emerald-500 to-emerald-400 text-slate-950 font-black rounded-2xl text-xs shadow-[0_0_20px_rgba(16,185,129,0.45)] active:scale-95"
                    >
                      ⭐ Как прошла тренировка? Оценить организатора
                    </button>
                  );
                }
                return (
                  <p className="w-full text-center py-3 bg-slate-950 border border-slate-700 text-slate-400 font-bold rounded-2xl text-xs">
                    {checkedIn ? '✅ Участие подтверждено, опрос уже заполнен' : '🏁 Тренировка завершена — GPS-присутствие не подтверждено'}
                  </p>
                );
              })()}
              <button
                onClick={() => handleShareTraining(selectedTraining)}
                className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-4 h-4" /> Поделиться
              </button>
            </div>
            ) : (
            <div className="flex gap-2 w-full">
              <button
                onClick={() => handleShareTraining(selectedTraining)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold px-4 py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-4 h-4" /> Поделиться
              </button>
              
              <button
                onClick={() => handleJoinTraining(selectedTraining)}
                disabled={trainingRegistration(selectedTraining,CURRENT_USER_ID,currentUser,trainingJoinPending.has(CURRENT_USER_ID+':'+selectedTraining.id)).disabled}
                className={`flex-1 font-black py-2.5 rounded-xl text-xs transition shadow flex items-center justify-center gap-1.5 ${
                  selectedTraining.isCompleted
                    ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    : selectedTraining.participantIds.includes(CURRENT_USER_ID)
                    ? 'bg-rose-500 text-white hover:bg-rose-600 shadow'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.5)]'
                }`}
              >
                {trainingRegistration(selectedTraining,CURRENT_USER_ID,currentUser,trainingJoinPending.has(CURRENT_USER_ID+':'+selectedTraining.id)).label}
              </button>
            </div>
            )
          )
        }
      >
        {selectedTraining && (
          <div className="space-y-4 text-xs">
            <EliteTrainingIntro training={selectedTraining}/>

            <div>
              <h5 className="font-bold text-slate-400 mb-1">Организатор и описание</h5>
              <p className="text-slate-200 leading-relaxed bg-slate-950 p-3 rounded-2xl border border-slate-800">
                "{selectedTraining.description}"
              </p>
            </div>

            {selectedTraining.participantIds.includes(CURRENT_USER_ID) && (
              <button
                onClick={()=>void openTrainingGroupChat(selectedTraining)}
                className="w-full rounded-2xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-left transition active:scale-[0.99] hover:bg-cyan-500/15"
              >
                <span className="flex items-center justify-between gap-3">
                  <span>
                    <span className="block text-xs font-black text-cyan-300">💬 Чат участников</span>
                    <span className="mt-0.5 block text-[10px] text-slate-400">
                      {selectedTraining.isCompleted ? 'Тренировка завершена — открыть архив переписки' : 'Договоритесь о встрече, месте сбора и деталях тренировки'}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-cyan-300"/>
                </span>
              </button>
            )}

            <div>
              <div className="flex justify-between items-center mb-2">
                <h5 className="font-bold text-slate-400">Участники группы ({selectedTraining.participantIds.length} / {selectedTraining.participantsMax})</h5>
              </div>
              <div className="space-y-1.5">
                {selectedTraining.participantIds.map(uid => {
                  const u = allUsers.find(user => user.id === uid);
                  const arrived = (selectedTraining.checkedInUserIds || []).includes(uid);
                  const isSelf = uid === CURRENT_USER_ID;
                  const isCreator = uid === selectedTraining.createdBy;
                  const iAmCreator = selectedTraining.createdBy === CURRENT_USER_ID;
                  const iAttended = (selectedTraining.checkedInUserIds || []).includes(CURRENT_USER_ID);
                  // Creator and attendees can add each other as friends.
                  const canBeFriend =
                    !isSelf && (isCreator || arrived) && (iAmCreator || iAttended);
                  const status = getFriendStatus(currentUser!, uid);
                  return (
                    <div key={uid} className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border ${
                      arrived ? 'bg-emerald-500/10 border-emerald-500/50' : 'bg-slate-950 border-slate-800'
                    }`}>
                      <AvatarImage src={avatarUrl(u?.avatar, 28) || AVATAR_FALLBACK} alt="" width={28} height={28} loading="lazy" decoding="async" className="w-7 h-7 rounded-full object-cover" />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-white truncate text-xs flex items-center gap-1">
                          {u?.name || (isSelf ? 'Вы' : 'Участник')}
                          {isCreator && <span className="text-[9px] text-amber-400 font-black">организатор</span>}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {arrived ? '📍 был(а) на тренировке' : 'записан(а)'}
                        </p>
                      </div>
                      {canBeFriend && status === 'none' && (
                        <button
                          onClick={() => void handleFriendAction({id: uid})}
                          className="flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1.5 text-[10px] font-black text-slate-950 active:scale-95 transition"
                        >
                          <UserPlus className="w-3 h-3" /> В друзья
                        </button>
                      )}
                      {canBeFriend && status === 'sent' && (
                        <span className="text-[10px] font-bold text-slate-500">Заявка отправлена</span>
                      )}
                      {canBeFriend && status === 'received' && (
                        <button
                          onClick={() => void handleFriendAction({id: uid})}
                          className="flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1.5 text-[10px] font-black text-slate-950 active:scale-95 transition"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Принять
                        </button>
                      )}
                      {canBeFriend && status === 'friends' && (
                        <span className="text-[10px] font-bold text-emerald-400">✓ Друзья</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* GPS arrival check-in */}
            {currentUser && (
              <CheckInPanel
                training={selectedTraining}
                currentUser={currentUser}
                allUsers={allUsers}
                isOrganizer={selectedTraining.createdBy === CURRENT_USER_ID}
                onCheckedIn={handleCheckedIn}
                onMessageParticipant={handleMessageParticipant}
              />
            )}

            {/* Minimap preview */}
            <div className="pt-2">
              <Suspense fallback={<MapFallback height="200px" />}>
                <LeafletMap
                  center={{ lat: selectedTraining.lat, lng: selectedTraining.lng }}
                  zoom={14}
                  trainings={[selectedTraining]}
                  height="200px"
                />
              </Suspense>
            </div>
          </div>
        )}
      </Modal>

      {editingFeedPhoto && <PhotoEditor file={editingFeedPhoto} onClose={()=>setEditingFeedPhoto(null)} onSave={file=>{setEditingFeedPhoto(null);openCaptionDialog(file);}}/>}

      {/* MODAL 6: CREATE POST */}
      <Modal
        isOpen={isCreatePostOpen}
        onClose={() => setIsCreatePostOpen(false)}
        title="Новая публикация"
        subtitle="Поделитесь достижением с сообществом"
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-300 mb-1">Спортивная дисциплина</label>
            <select
              value={postSportTag}
              onChange={e => setPostSportTag(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 focus:border-emerald-500 font-semibold"
            >
              {SPORT_TAGS.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1">Текст публикации</label>
            <textarea
              rows={4}
              placeholder="Сколько километров преодолели сегодня, какой темп и впечатления..."
              value={postContent}
              onChange={e => setPostContent(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1">URL фото или видео к посту (опционально)</label>
            <input
              type="url"
              placeholder="https://images.unsplash.com/photo-..."
              value={postMediaUrl}
              onChange={e => setPostMediaUrl(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 placeholder-slate-500"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-800 bg-slate-950 p-3">
            <input type="checkbox" checked={postPublicConsent} onChange={e=>setPostPublicConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-400"/>
            <span className="text-[10px] leading-relaxed text-slate-300">
              Я отдельно разрешаю распространение <b className="text-white">содержания этой публикации, моего имени и аватара</b>
              среди пользователей SportBuddy78.
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              onClick={() => setIsCreatePostOpen(false)}
              className="px-4 py-2 bg-slate-800 text-slate-300 font-bold rounded-xl transition"
            >
              Отмена
            </button>
            <button
              onClick={handleCreatePost}
              disabled={!postPublicConsent}
              className="px-6 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl transition shadow-[0_0_20px_rgba(16,185,129,0.5)] active:scale-95 disabled:opacity-50"
            >
              Опубликовать в ленту
            </button>
          </div>
        </div>
      </Modal>

      {/* Notification inbox and device preferences */}
      <Modal variant="elite" isOpen={isNotifModalOpen} onClose={()=>setIsNotifModalOpen(false)} title="Уведомления" subtitle="Сообщения, знакомства и спортивные события">
        <Suspense fallback={<p role="status" className="sb-elite-card p-4 text-sm">Загружаем уведомления…</p>}><EliteNotifications key={currentUser?.id||'guest'} items={notifications} offline={notificationsOffline}
          settings={!!currentUser} ownerId={currentUser?.id} onRead={handleNotificationOpen}
          onReadAll={()=>{triggerHapticImpact('light');markNotifications(notifications.filter(n=>!n.read).map(n=>n.id));}}/></Suspense>
      </Modal>

      {/* Подпись к медиа перед публикацией — заменяет window.prompt */}
      <Modal
        isOpen={!!pendingMedia}
        onClose={() => { if (uploadProgress === null) { setPendingMedia(null); setPendingCaption(''); } }}
        title={pendingMedia?.isVideo ? 'Публикация видео' : 'Публикация фото'}
        subtitle="Добавьте подпись — её увидит сообщество"
        footer={
          <div className="flex w-full gap-2">
            <button
              onClick={() => { setPendingMedia(null); setPendingCaption(''); }}
              disabled={uploadProgress !== null}
              className="px-4 py-3 bg-slate-800 text-slate-300 font-bold rounded-2xl text-xs transition disabled:opacity-40"
            >
              Отмена
            </button>
            <button
              onClick={publishPendingMedia}
              disabled={uploadProgress !== null || !postPublicConsent}
              className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-2xl text-xs transition shadow-[0_0_20px_rgba(16,185,129,0.45)] active:scale-95 disabled:opacity-60"
            >
              {uploadProgress !== null ? `Загрузка ${uploadProgress}%` : 'Опубликовать'}
            </button>
          </div>
        }
      >
        {pendingMedia && (
          <div className="space-y-3">
            {pendingPreview && (
              pendingMedia.isVideo ? (
                <video
                  src={pendingPreview}
                  controls playsInline preload="metadata"
                  className="w-full max-h-56 rounded-2xl border border-slate-800 bg-black"
                />
              ) : (
                <img
                  src={pendingPreview}
                  alt="Предпросмотр публикации"
                  className="w-full max-h-56 object-cover rounded-2xl border border-slate-800"
                />
              )
            )}
            <p className="text-[10px] text-slate-500 font-mono">
              {(pendingMedia.file.size / 1048576).toFixed(1)} МБ • {pendingMedia.file.type || 'unknown'}
            </p>
            <textarea
              rows={3}
              value={pendingCaption}
              onChange={(e) => setPendingCaption(e.target.value)}
              maxLength={500}
              placeholder="Подпись к публикации..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-800 bg-slate-950 p-3">
              <input type="checkbox" checked={postPublicConsent} onChange={e=>setPostPublicConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-400"/>
              <span className="text-[10px] leading-relaxed text-slate-300">
                Я отдельно разрешаю распространение этой фотографии/видео, подписи, моего имени и аватара в Ленте SportBuddy78.
              </span>
            </label>
            {uploadProgress !== null && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-emerald-500 transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                  role="progressbar"
                  aria-valuenow={uploadProgress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                />
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Неблокирующие уведомления вместо alert() */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            role="status"
            aria-live="polite"
            className={`fixed bottom-28 left-1/2 z-[60] -translate-x-1/2 max-w-[88vw] rounded-2xl px-4 py-3 text-xs font-bold shadow-2xl backdrop-blur ${
              toast.kind === 'ok'
                ? 'bg-emerald-500/95 text-slate-950'
                : 'bg-rose-500/95 text-white'
            }`}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Глобальный индикатор загрузки медиа (аватар вне модалки) */}
      <AnimatePresence>
        {uploadProgress !== null && !pendingMedia && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-20 left-1/2 z-[60] -translate-x-1/2 rounded-2xl border border-emerald-500/50 bg-slate-900/95 px-4 py-2.5 shadow-2xl backdrop-blur"
          >
            <p className="text-[11px] font-bold text-emerald-300">
              Загрузка фото… {uploadProgress}%
            </p>
            <div className="mt-1.5 h-1 w-40 overflow-hidden rounded-full bg-slate-800">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${uploadProgress}%` }} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 8: REWARD CELEBRATION & SPORTBUDDY BOX DETAILS */}
      <Modal
        isOpen={!!rewardModal}
        variant="elite"
        onClose={() => setRewardModal(null)}
        title={rewardModal?.title || 'Награда SportBuddy'}
        subtitle={rewardModal?.subtitle}
        footer={
          <button
            onClick={() => {
              triggerHapticImpact('light');
              setRewardModal(null);
            }}
            className="w-full py-3 bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black rounded-2xl text-sm transition shadow-[0_0_20px_rgba(16,185,129,0.5)] active:scale-95"
          >
            Отлично, спасибо! 🥳
          </button>
        }
      >
        {rewardModal?.content}
      </Modal>

      <LegalReacceptanceGate active={Boolean(account && currentUser && !isLoading)} />
    </div>
  );
}
