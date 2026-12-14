import {EntryBrand} from './EntryBrand';
import { InstallApp } from './InstallApp';
import { Modal } from './Modal';
import { LegalSection } from './LegalSection';
import { recordRegistrationLegalAcceptance } from '../services/legalAcceptance';
import { nativeVkAuthorizeUrl, exchangeNativeVkCallback } from '../services/nativeVk';
import { beginVkRedirect, consumeVkRedirect, cleanVkCallback, type VkAuthFlowContext } from '../services/vkRedirect';
import { isBetaActive } from '../lib/release';
import { useEffect, useRef, useState } from 'react';
import * as VKID from '@vkid/sdk';
import { motion } from 'framer-motion';
import {
  AlertCircle, ArrowLeft, Activity, Users, Route,
  Mail, Lock, User as UserIcon, Eye, EyeOff, ChevronDown
} from 'lucide-react';
import type { AuthAccount } from '../lib/types';
import {
  loginWithVK, TRIAL_DAYS,
  registerAccount, loginWithPassword, requestPasswordRecovery, logout as clearLocalAuthSession
} from '../services/auth';
import {
  getHighQualityVKAvatar,
  VKID_WEB_APP_ID,
  VKID_WEB_REDIRECT_URL,
  VKID_ANDROID_REDIRECT_URL
} from '../services/vkid';
import { triggerHapticImpact } from '../services/native';
import { isNativeApp } from '../services/media';

// This screen uses the VK ID Web SDK (OAuthList) in both the browser and
// the Capacitor WebView. The Android VK ID app (54714060) is for the native
// VK ID Android SDK and must not be passed to the Web SDK: doing so opens
// id.vk.ru but VK cannot load the authorization page.
//
// Android still gets its own callback URL so the HTTPS App Link can return
// the OAuth result to the APK. The existing web app (54699979) must have
// https://sportbuddy78.pro/vk-callback in its trusted redirect URLs.
const VK_APP_ID = VKID_WEB_APP_ID;
const VK_REDIRECT_URL = isNativeApp ? VKID_ANDROID_REDIRECT_URL : VKID_WEB_REDIRECT_URL;
const VK_PENDING_CALLBACK_KEY = 'sportbuddy_vk_pending_callback';

import { CITIES,type CityId } from '../../shared/cities.js';
interface Props {
  city:CityId;
  onCity:(city:CityId)=>void;
  /** `vkAvatar` передаётся, когда вход выполнен через VK ID */
  onAuthenticated: (account: AuthAccount, isNewAccount: boolean, vkAvatar?: string) => void;
  /** Shown after a security-triggered logout, e.g. missed verification deadline. */
  initialNotice?: string;
  onBrowse?: () => void;
  initialMode?: 'login' | 'register';
}

export function AuthScreen({ onAuthenticated, initialNotice = '', onBrowse, initialMode='login',city,onCity }: Props) {
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(initialNotice);
  const [vkBusy, setVkBusy] = useState(false);

  // E-mail + password flow (Firebase Auth) alongside VK ID.
  const [showEmail] = useState(true);
  const [isRegister, setIsRegister] = useState(initialMode==='register');
  const [showSocial, setShowSocial] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [recoverySent, setRecoverySent] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [personalDataAccepted, setPersonalDataAccepted] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  // Gender is chosen once at registration and locked afterwards.
  const [regGender, setRegGender] = useState<'male' | 'female' | null>(null);

  const oAuthContainerRef = useRef<HTMLDivElement>(null);
  const termsAcceptedRef = useRef(false);
  const personalDataAcceptedRef = useRef(false);
  const registrationModeRef = useRef(initialMode==='register');
  const vkInFlight = useRef(false);

  const currentVkFlow = (): VkAuthFlowContext => ({
    registrationMode: registrationModeRef.current,
    termsAccepted: termsAcceptedRef.current,
    personalDataAccepted: personalDataAcceptedRef.current
  });

  // Shared tail of the VK ID flow: exchange code → profile → local account.
  const finishVkLogin = async (
    code: string,
    deviceId: string,
    callbackUrl?: string,
    restoredFlow?: VkAuthFlowContext
  ) => {
    if (vkInFlight.current) return;
    vkInFlight.current = true;
    setError('');
    setVkBusy(true);
    try {
      let flow = restoredFlow ?? currentVkFlow();
      const tokens = isNativeApp
        ? await exchangeNativeVkCallback(localStorage, callbackUrl || '')
        : await VKID.Auth.exchangeCode(code, deviceId);
      if (isNativeApp && 'flow' in tokens) flow = tokens.flow;
      let u: Record<string, unknown> = {};
      try {
        if (isNativeApp) throw new Error('Profile is verified by our server');
        const info = await VKID.Auth.userInfo(tokens.access_token);
        u = (info.user || {}) as Record<string, unknown>;
      } catch {
        /* некоторые провайдеры OAuthList не отдают профиль — используем токены */
      }

      const vkId = String(u.user_id ?? tokens.user_id ?? '');
      const fullName =
        `${(u.first_name as string) ?? ''} ${(u.last_name as string) ?? ''}`.trim() || 'Спортсмен VK';

      const result = await loginWithVK(
        vkId,
        (u.email as string) || `vk_${vkId}@sportbuddy78.pro`,
        fullName,
        getHighQualityVKAvatar((u.avatar as string) || ''),
        tokens.access_token,
        flow.registrationMode
      );

      if (!result.ok || !result.account) {
        setError(result.error || 'Не удалось войти. Попробуйте позже.');
        return;
      }

      if (result.isNewAccount) {
        if (!flow.termsAccepted || !flow.personalDataAccepted) {
          clearLocalAuthSession();
          setError('Для создания нового аккаунта сначала отдельно примите Пользовательское соглашение и Согласие на обработку персональных данных.');
          return;
        }
        try {
          await recordRegistrationLegalAcceptance('vk');
        } catch (consentError) {
          clearLocalAuthSession();
          setError(consentError instanceof Error ? consentError.message : 'Не удалось зафиксировать юридические согласия.');
          return;
        }
      }

      const verifiedAvatar = getHighQualityVKAvatar(result.avatar || (u.avatar as string) || '');
      onAuthenticated(result.account, result.isNewAccount ?? false, verifiedAvatar);
    } catch (error) {
      if (isNativeApp) { setError(error instanceof Error ? error.message : 'Не удалось завершить вход (VK-EXCHANGE).'); }
      else setError('Не удалось обменять код VK ID (VK-EXCHANGE). Начните вход заново. Если окно ВК закрывается или зависает, используйте вход в этой вкладке.');
    } finally {
      vkInFlight.current = false;
      setVkBusy(false);
    }
  };

  useEffect(() => {
    // Инициализация VK ID и рендер виджета OAuthList «3 в 1» (VK ID + Mail.ru + OK).
    // Важно: callback-listener НЕ должен завершать effect раньше рендера виджета.
    let disposed = false;
    let cleanup: (() => void) | undefined;

    const consumePendingCallback = () => {
      try {
        const raw = sessionStorage.getItem(VK_PENDING_CALLBACK_KEY);
        if (!raw) return;
        sessionStorage.removeItem(VK_PENDING_CALLBACK_KEY);
        const pending = JSON.parse(raw) as { code?: string; device_id?: string; url?: string };
        if (pending.code && pending.device_id) {
          void finishVkLogin(pending.code, pending.device_id, pending.url);
        }
      } catch {
        // Ignore malformed/stale callback data.
      }
    };

    const consumeCurrentUrlCallback = () => {
      try {
        const url = new URL(window.location.href);
        if (!url.pathname.endsWith('/vk-callback')) return;
        const code = url.searchParams.get('code');
        const deviceId = url.searchParams.get('device_id');
        if (code && deviceId) {
          // This is also a fallback when Android App Links are not yet
          // verified and the callback opens in the browser/WebView.
          void finishVkLogin(code, deviceId, url.href);
          window.history.replaceState({}, document.title, '/');
        }
      } catch {
        // Ignore malformed callback URLs.
      }
    };

    const handleVkCallback = (e: Event) => {
      const customEvent = e as CustomEvent<{ code: string; device_id: string; url?: string }>;
      const { code, device_id, url } = customEvent.detail || {};
      sessionStorage.removeItem(VK_PENDING_CALLBACK_KEY);
      if (code && device_id) void finishVkLogin(code, device_id, url);
    };

    window.addEventListener('vk-oauth-callback', handleVkCallback);

    try {
      VKID.Config.init({
        app: VK_APP_ID,
        redirectUrl: VK_REDIRECT_URL,
        responseMode: VKID.ConfigResponseMode.Callback,
        mode: VKID.ConfigAuthMode.InNewTab,
        state: '', codeVerifier: '',
        source: VKID.ConfigSource.LOWCODE,
        scope: 'email'
      });

      // Redirect mode returns to the web root, not the Android App Link.
      const callbackUrl = new URL(window.location.href);
      if (!isNativeApp && callbackUrl.pathname === '/' &&
          (callbackUrl.searchParams.has('code') || callbackUrl.searchParams.has('error'))) {
        window.history.replaceState({}, document.title, cleanVkCallback(new URL(callbackUrl)));
        try {
          const tx = consumeVkRedirect(sessionStorage, callbackUrl);
          if (callbackUrl.searchParams.has('error')) {
            setError('Вход через ВК отменён или отклонён (VK-CANCELLED). Можно попробовать снова.');
          } else {
            const code = callbackUrl.searchParams.get('code');
            const deviceId = callbackUrl.searchParams.get('device_id');
            if (!code || !deviceId) throw new Error('incomplete callback');
            VKID.Config.update({ state: tx.state, codeVerifier: tx.codeVerifier, redirectUrl: tx.redirectUrl });
            void finishVkLogin(code, deviceId, undefined, tx.flow).finally(() => {
              VKID.Config.update({ state: '', codeVerifier: '' });
            });
          }
        } catch {
          setError('Сессия входа ВК истекла или открыта в другой вкладке (VK-SESSION). Начните вход заново в этой вкладке.');
        }
      }

      const container = oAuthContainerRef.current;
      if (container && !isNativeApp) {
        const oAuth = new VKID.OAuthList();
        oAuth
          .render({
            container,
            // «3 в 1»: VK ID + Mail.ru + OK в одном виджете
            oauthList: [VKID.OAuthName.VK, VKID.OAuthName.MAIL, VKID.OAuthName.OK],
            styles: { borderRadius: 16 }
          })
          .on(VKID.WidgetEvents.ERROR, () => {
            if (!disposed) setError('VK ID недоступен. Войдите по e-mail.');
          })
          .on(VKID.OAuthListInternalEvents.LOGIN_SUCCESS, (payload: { code: string; device_id: string }) => {
            void finishVkLogin(payload.code, payload.device_id);
          });
        cleanup = () => {
          try { oAuth.close?.(); } catch { /* ignore */ }
        };
      }

      // A browser/App-Link callback can arrive before React finishes mounting.
      // Consume both the native bridge copy and a callback that landed directly
      // in the current WebView/browser URL.
      consumePendingCallback();
      consumeCurrentUrlCallback();
    } catch {
      setError('VK ID недоступен. Войдите по e-mail.');
    }

    return () => {
      disposed = true;
      cleanup?.();
      window.removeEventListener('vk-oauth-callback', handleVkCallback);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => setNotice(initialNotice), [initialNotice]);

  const handleNativeVk = async () => {
    setError(''); setVkBusy(true);
    try {
      const url = await nativeVkAuthorizeUrl(localStorage, currentVkFlow());
      // Capacitor routes navigation to a foreign HTTPS host to Android ACTION_VIEW.
      // No localhost origin, iframe, popup or WebView cookie dependency.
      window.location.assign(url);
    } catch { setError('Не удалось открыть VK ID (VK-START). Повторите попытку.'); }
    finally { setVkBusy(false); }
  };

  const handleVkRedirect = async () => {
    if (vkInFlight.current) return;
    setError('');
    setVkBusy(true);
    try {
      const tx = beginVkRedirect(sessionStorage, VKID_WEB_REDIRECT_URL, currentVkFlow());
      VKID.Config.update({ mode: VKID.ConfigAuthMode.Redirect,
        responseMode: VKID.ConfigResponseMode.Redirect,
        state: tx.state, codeVerifier: tx.codeVerifier, redirectUrl: tx.redirectUrl });
      await VKID.Auth.login();
    } catch {
      setError('Не удалось начать вход ВК (VK-START). Проверьте, разрешено ли сайту сохранять данные, и повторите попытку.');
      VKID.Config.update({ mode: VKID.ConfigAuthMode.InNewTab,
        responseMode: VKID.ConfigResponseMode.Callback, state: '', codeVerifier: '' });
      setVkBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setEmailBusy(true);
    try {
      if (isRegister && !regGender) {
        setError('Выберите пол — он определяет подбор напарников и не меняется после регистрации');
        return;
      }
      if (isRegister && !termsAccepted) {
        setError('Отдельно примите Пользовательское соглашение.');
        return;
      }
      if (isRegister && !personalDataAccepted) {
        setError('Отдельно предоставьте Согласие на обработку персональных данных.');
        return;
      }
      const result = isRegister
        ? await registerAccount(name, email, password, regGender ?? undefined)
        : await loginWithPassword(email, password);

      if (!result.ok || !result.account) {
        setError(result.error || 'Ошибка входа');
        return;
      }
      if (isRegister && result.isNewAccount) {
        try {
          await recordRegistrationLegalAcceptance('email');
        } catch (consentError) {
          clearLocalAuthSession();
          setIsRegister(false);registrationModeRef.current=false;
          setError((consentError instanceof Error ? consentError.message : 'Не удалось зафиксировать юридические согласия.') + ' Аккаунт уже создан — войдите через вкладку «Войти» после восстановления соединения.');
          return;
        }
      }
      onAuthenticated(result.account, result.isNewAccount ?? false);
    } finally {
      setEmailBusy(false);
    }
  };

  const handlePasswordRecovery = async () => {
    setError('');
    setEmailBusy(true);
    try {
      const result = await requestPasswordRecovery(email);
      if (!result.ok) {
        setError(result.error || 'Не удалось отправить письмо');
        return;
      }
      setRecoverySent(true);
    } finally {
      setEmailBusy(false);
    }
  };

  return (
    <div className="sb-entry-shell sb-entry-auth min-h-[100dvh] pt-safe pb-safe">
      <header className="sb-entry-header">
        <EntryBrand/>
        {onBrowse&&<button type="button" onClick={onBrowse} aria-label="Посмотреть без регистрации" className="sb-entry-secondary sb-entry-browse"><ArrowLeft size={17} aria-hidden="true"/> <span>Без аккаунта</span></button>}
      </header>
      <main className="sb-entry-auth-main">
        <section className="sb-entry-auth-intro" aria-label="SportBuddy78 — спортивная экосистема">
          <div className="sb-entry-photo sb-entry-auth-photo">
            <img src="/elite/entry-auth-team.webp" alt="" width={1200} height={675} fetchPriority="high" decoding="async" draggable={false}/>
            <div className="sb-entry-photo-shade"/>
            <div className="sb-entry-photo-copy">
              <span className="sb-entry-eyebrow">ELITE PERFORMANCE 2.0</span>
              <h1>СПОРТ ОБЪЕДИНЯЕТ.<br/><em>ДВИГАЙСЯ ВМЕСТЕ.</em></h1>
            </div>
          </div>
          <p className="sb-entry-intro-description">Найди людей своего темпа, тренируйся, открывай новые маршруты и развивайся в сообществе.</p>
          <div className="sb-entry-pill-row" aria-label="Возможности">
            <span><Users size={16}/> Люди</span><span><Activity size={16}/> Активность</span><span><Route size={16}/> Маршруты</span>
          </div>
        </section>

        {/* Authentication panel */}
        <motion.section
          initial={isNativeApp ? false : { opacity: 0, y: 22, scale: 0.985 }}
          animate={isNativeApp ? undefined : { opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.2, type: 'spring', stiffness: 180, damping: 22 }}
          className={`sb-entry-form ${isNativeApp ? 'sb-entry-form-native' : ''}`}
        >
          <div className="sb-entry-form-heading">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-400">
                {isRegister ? 'НОВЫЙ АККАУНТ' : 'ВХОД В АККАУНТ'}
              </p>
              <h2 className="mt-1 text-xl font-black tracking-tight text-white">
                {isRegister ? 'Создай свой профиль' : 'С возвращением'}
              </h2>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                {isRegister
                  ? 'Один аккаунт для тренировок, общения и спортивного прогресса.'
                  : 'Продолжай с того места, где остановился.'}
              </p>
            </div>
            <span className="sb-entry-form-icon"><Activity size={23} aria-hidden="true"/></span>
          </div>

          <div className="sb-entry-trial">
            <p className="text-xs font-bold leading-relaxed">
              {isBetaActive() ? 'Premium бесплатно всем до 31 декабря 2026' : `${TRIAL_DAYS} дней Premium в подарок новым участникам`}
            </p>
          </div>

          {error && (
            <p role="alert" className="mb-3 flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </p>
          )}
          {notice && (
            <p role="status" className="mb-3 flex items-start gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/[0.08] p-3 text-xs leading-relaxed text-amber-100">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" /> {notice}
            </p>
          )}

          <div className="sb-entry-mode-switch">
            <button
              type="button"
              onClick={() => { setIsRegister(true); registrationModeRef.current = true; setError(''); setRecoverySent(false); }}
              aria-pressed={isRegister} className="sb-entry-mode"
            >
              Создать аккаунт
            </button>
            <button
              type="button"
              onClick={() => { setIsRegister(false); registrationModeRef.current = false; setError(''); setRecoverySent(false); }}
              aria-pressed={!isRegister} className="sb-entry-mode"
            >
              Войти
            </button>
          </div>

          {showEmail && (
            <form onSubmit={handleEmailSubmit} className="space-y-2.5">
              {isRegister&&<label className="block text-sm font-bold text-slate-300">Ваш город<select aria-label="Ваш город" value={city} onChange={e=>onCity(e.target.value as CityId)} className="mt-2 w-full min-h-12 rounded-2xl border border-slate-700 bg-slate-950 px-3 text-white">{Object.values(CITIES).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
              {isRegister && (
                <div className="relative">
                  <UserIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Имя и фамилия"
                    aria-label="Имя и фамилия"
                    autoComplete="name"
                    className="w-full rounded-2xl border border-slate-800 bg-slate-950 pl-10 pr-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              )}

              {isRegister && (
                <div className="rounded-2xl border border-slate-800 bg-slate-950/55 p-3">
                  <p className="mb-2 text-[11px] font-bold text-slate-400">
                    Пол <span className="text-slate-200">для корректного подбора напарников</span>
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRegGender('male')} aria-pressed={regGender==='male'}
                      className={`flex items-center justify-center gap-2 rounded-2xl border py-3 text-sm font-bold transition active:scale-[0.97] ${regGender === 'male'
                        ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-800 bg-slate-950 text-slate-400'}`}
                    >
                      Мужчина
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegGender('female')} aria-pressed={regGender==='female'}
                      className={`flex items-center justify-center gap-2 rounded-2xl border py-3 text-sm font-bold transition active:scale-[0.97] ${regGender === 'female'
                        ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-800 bg-slate-950 text-slate-400'}`}
                    >
                      Женщина
                    </button>
                  </div>
                  <p className="mt-1.5 flex items-center gap-1 text-[10px] text-slate-500">
                    <Lock className="h-3 w-3" /> Пол нельзя изменить после регистрации
                  </p>
                </div>
              )}

              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="E-mail"
                  aria-label="E-mail"
                  autoComplete="email"
                  className="w-full rounded-2xl border border-slate-800 bg-slate-950 pl-10 pr-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isRegister ? 'Придумайте пароль' : 'Пароль'}
                  aria-label={isRegister ? 'Придумайте пароль' : 'Пароль'}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  className="w-full rounded-2xl border border-slate-800 bg-slate-950 pl-10 pr-11 py-3 text-sm text-slate-100 placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500"
                  aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"} aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {isRegister && (
                <p className="px-1 text-[10px] leading-relaxed text-slate-500">
                  Минимум 6 символов, хотя бы одна буква и одна цифра.
                </p>
              )}

              {isRegister && (
                <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-950/55 p-3">
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => { setTermsAccepted(e.target.checked); termsAcceptedRef.current = e.target.checked; }}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-400"
                    />
                    <span className="text-[10px] leading-relaxed text-slate-300">
                      Я отдельно принимаю <b className="text-white">Пользовательское соглашение SportBuddy78</b>.
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={personalDataAccepted}
                      onChange={(e) => { setPersonalDataAccepted(e.target.checked); personalDataAcceptedRef.current = e.target.checked; }}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-400"
                    />
                    <span className="text-[10px] leading-relaxed text-slate-300">
                      Я отдельно предоставляю <b className="text-white">Согласие на обработку персональных данных</b> в указанном в документе объёме.
                    </span>
                  </label>
                  <button type="button" onClick={() => setLegalOpen(true)} className="text-[10px] font-bold text-emerald-300 underline underline-offset-2">
                    Открыть правовые документы до регистрации
                  </button>
                  <p className="text-[9px] leading-relaxed text-slate-600">
                    Согласие на публичное распространение данных сюда не включено и оформляется отдельно при использовании публичных функций.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={emailBusy}
                className="sb-entry-primary w-full"
              >
                {emailBusy ? 'Подождите…' : isRegister ? 'Создать профиль SportBuddy78' : 'Войти по e-mail'}
              </button>

              {!isRegister && (
                <button
                  type="button"
                  disabled={emailBusy}
                  onClick={handlePasswordRecovery}
                  className="w-full py-1 text-[11px] font-bold text-emerald-400 hover:text-emerald-300 disabled:text-slate-600"
                >
                  Забыли пароль? Восстановить по e-mail
                </button>
              )}

              {recoverySent && (
                <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-center text-[11px] font-bold text-emerald-300">
                  Если аккаунт существует, письмо для восстановления уже отправлено.
                </p>
              )}
            </form>
          )}


          <div className="my-4 flex items-center gap-3">
            <span className="h-px flex-1 bg-slate-800" />
            <span className="text-[10px] font-bold text-slate-600">другие способы</span>
            <span className="h-px flex-1 bg-slate-800" />
          </div>

          <button
            type="button"
            onClick={() => { triggerHapticImpact('light'); setShowSocial(!showSocial); setError(''); }}
            aria-expanded={showSocial} className="sb-entry-social-toggle"
          >
            <span>
              <span className="block text-xs font-black text-slate-300">Войти через VK ID</span>
              <span className="mt-0.5 block text-[10px] text-slate-600">VK, Mail.ru или Одноклассники</span>
            </span>
            <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${showSocial ? 'rotate-180' : ''}`} />
          </button>

          <div
            className={`overflow-hidden transition-all duration-300 ${showSocial
              ? 'mt-3 opacity-100'
              : 'max-h-0 opacity-0 pointer-events-none'}`}
            aria-hidden={!showSocial} inert={!showSocial}
          >
            <div className="rounded-2xl border border-slate-800 bg-slate-950/45 p-3">
              <div className="relative">
                {isNativeApp ? <button type="button" disabled={vkBusy} onClick={handleNativeVk}
                  className="w-full rounded-xl bg-blue-600 px-4 py-3 font-bold text-white disabled:opacity-50">Войти через VK ID</button>
                  : <div ref={oAuthContainerRef} className="w-full" />}
                {vkBusy && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-slate-950/70 backdrop-blur-sm">
                    <span className="text-xs font-bold text-slate-200">Открываем VK ID…</span>
                  </div>
                )}
              </div>

              {!isNativeApp && (
                <button
                  type="button"
                  disabled={vkBusy}
                  onClick={handleVkRedirect}
                  className="mt-2.5 w-full rounded-xl border border-sky-400/20 bg-sky-400/[0.06] px-3 py-2.5 text-[11px] font-semibold text-sky-200 disabled:opacity-50"
                >
                  Открыть VK ID в этой вкладке
                </button>
              )}

              <p className="mt-2 text-center text-[9px] leading-relaxed text-slate-600">
                Если VK ID работает нестабильно, используйте регистрацию или вход по e-mail выше.
              </p>
            </div>
          </div>

          <p className="mt-5 text-center text-[10px] leading-relaxed text-slate-600">
            Для нового аккаунта юридические согласия подтверждаются отдельными действиями и фиксируются сервером.
            <button type="button" onClick={() => setLegalOpen(true)} className="ml-1 text-emerald-300 underline">Правовые документы</button>
          </p>
        </motion.section>
        <div className="sb-entry-install"><InstallApp entryMode autoPromptEnabled={false}/></div>
      </main>
      <Modal isOpen={legalOpen} onClose={() => setLegalOpen(false)} title="Правовые документы SportBuddy78" subtitle="Действующие документы" variant="elite" maxWidth="xl">
        <LegalSection initialView="documents" />
      </Modal>
    </div>
  );
}

export default AuthScreen;
