import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  DEFAULT_ADMIN_LOGIN_APPEARANCE,
  evaluatePasswordStrength,
  type AdminLoginAppearance,
} from '../../shared/adminAuth';
import { getPublicSiteUrl } from '../api';
import { SALIKRAM_ASSET_URLS } from '../../shared/salikramTemplateAssets';
import { STLogoMark } from '../components/BrandMark';

export type AuthScreenView = 'login' | 'forgot-password' | 'reset-password';

interface LoginAppearancePayload {
  appearance?: Partial<AdminLoginAppearance>;
  authMode?: string;
  configError?: string | null;
  turnstileSiteKey?: string;
  turnstileRequired?: boolean;
}

function StableTurnstile({
  siteKey,
  action,
  onToken,
}: {
  siteKey: string;
  action: string;
  onToken: (token: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  useEffect(() => {
    if (!siteKey || !containerRef.current) return;
    let cancelled = false;

    const mount = () => {
      if (cancelled || !containerRef.current || !window.turnstile || widgetIdRef.current) return;
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        action,
        theme: 'light',
        callback: (tok: string) => onTokenRef.current(tok),
        'expired-callback': () => onTokenRef.current(''),
        'error-callback': () => onTokenRef.current(''),
      });
    };

    if (window.turnstile) {
      mount();
    } else {
      let script = document.querySelector<HTMLScriptElement>('script[data-st-turnstile="1"]');
      if (!script) {
        script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.dataset.stTurnstile = '1';
        document.head.appendChild(script);
      }
      script.addEventListener('load', mount);
      return () => {
        cancelled = true;
        script?.removeEventListener('load', mount);
        if (widgetIdRef.current && window.turnstile?.remove) {
          window.turnstile.remove(widgetIdRef.current);
          widgetIdRef.current = null;
        }
      };
    }

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile?.remove) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, action]);

  if (!siteKey) return null;
  return <div ref={containerRef} className="min-h-[65px] flex items-center" />;
}

export function PasswordStrengthMeter({ password, locale = 'en' }: { password: string; locale?: 'en' | 'ne' }) {
  const result = useMemo(() => evaluatePasswordStrength(password), [password]);
  if (!password) return null;
  const barColors = [
    'bg-red-500',
    'bg-red-500',
    'bg-amber-500',
    'bg-emerald-600',
    'bg-[#081B32]',
  ];
  const activeColor = barColors[result.score] || 'bg-slate-300';
  return (
    <div className="space-y-1.5 pt-1" aria-live="polite">
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-[#475467] font-medium">
          {locale === 'ne' ? 'पासवर्ड मजबुती' : 'Password strength'}
        </span>
        <span className={`font-semibold ${result.score >= 3 ? 'text-emerald-700' : result.score === 2 ? 'text-amber-700' : 'text-red-700'}`}>
          {result.label}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className={`h-1.5 rounded-full transition-colors motion-reduce:transition-none ${
              result.score >= idx ? activeColor : 'bg-[#E4E7EC]'
            }`}
          />
        ))}
      </div>
      <ul className="space-y-0.5 text-[12px] text-[#475467]">
        {result.checks.map((c) => (
          <li key={c.id} className="flex items-center gap-1.5">
            <span className={c.passed ? 'text-emerald-600' : 'text-[#98A2B3]'}>
              {c.passed ? '✓' : '•'}
            </span>
            <span className={c.passed ? 'text-[#1D2939]' : ''}>{c.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function useLocalClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

export function AdminAuthShell({
  appearance,
  locale,
  onToggleLocale,
  children,
}: {
  appearance: AdminLoginAppearance;
  locale: 'en' | 'ne';
  onToggleLocale: (next: 'en' | 'ne') => void;
  children: React.ReactNode;
}) {
  const now = useLocalClock();
  const displayName = locale === 'ne' ? appearance.displayNameNe : appearance.displayName;
  const quote = locale === 'ne' ? appearance.quoteNe : appearance.quote;
  const accent = appearance.accentColor || '#FF7000';

  const formattedTime = useMemo(() => {
    try {
      return now.toLocaleTimeString(locale === 'ne' ? 'ne-NP' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return now.toTimeString().slice(0, 5);
    }
  }, [now, locale]);

  const formattedDate = useMemo(() => {
    try {
      return now.toLocaleDateString(locale === 'ne' ? 'ne-NP' : 'en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return now.toDateString();
    }
  }, [now, locale]);

  const overlayRgba = `rgba(8, 27, 50, ${Math.min(0.92, Math.max(0.15, appearance.overlayOpacity))})`;

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-white text-[#101828] flex flex-col lg:flex-row">
      {/* Left Visual Panel (Desktop) */}
      <aside className="hidden lg:flex lg:w-[50%] xl:w-[52%] relative bg-[#081B32] text-white flex-col justify-between p-12 overflow-hidden shrink-0">
        {appearance.showBackground && appearance.desktopBackgroundUrl && (
          <img
            src={appearance.desktopBackgroundUrl}
            alt=""
            aria-hidden="true"
            onError={(e) => {
              const el = e.currentTarget;
              if (el.dataset.fb !== '1' && appearance.desktopBackgroundUrl !== SALIKRAM_ASSET_URLS.admin.loginDesktop) {
                el.dataset.fb = '1';
                el.src = SALIKRAM_ASSET_URLS.admin.loginDesktop;
                return;
              }
              el.style.display = 'none';
            }}
            className="absolute inset-0 w-full h-full object-cover"
            style={{ objectPosition: appearance.backgroundFocalPoint || '50% 42%' }}
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: appearance.showBackground
              ? `linear-gradient(160deg, ${overlayRgba} 0%, rgba(8, 27, 50, 0.88) 100%)`
              : '#081B32',
          }}
        />
        <div className="relative z-10 flex items-center gap-3.5">
          {appearance.logoUrl ? (
            <img
              src={appearance.logoUrl}
              alt={displayName}
              onError={(e) => {
                const el = e.currentTarget;
                if (el.dataset.fb !== '1' && appearance.logoUrl !== SALIKRAM_ASSET_URLS.branding.logoAdmin) {
                  el.dataset.fb = '1';
                  el.src = SALIKRAM_ASSET_URLS.branding.logoAdmin;
                }
              }}
              className="w-11 h-11 rounded-full object-cover object-top ring-1 ring-[#FF7000]/50 bg-[#081B32]"
            />
          ) : (
            <STLogoMark size={44} name={displayName} />
          )}
          <div>
            <div
              className="text-[20px] font-semibold tracking-tight leading-tight text-white"
              style={{ fontFamily: 'Georgia, "Noto Serif Devanagari", serif' }}
            >
              {displayName}
            </div>
            <div className="text-[12px] tracking-[0.08em] uppercase text-white/75 mt-0.5">
              {locale === 'ne' ? 'निजी प्रशासन कन्सोल' : 'Private Administration Console'}
            </div>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-6 my-auto py-8">
          <div className="w-12 h-[3px]" style={{ backgroundColor: accent }} />
          {quote && (
            <blockquote
              className="text-[28px] xl:text-[32px] leading-[1.3] font-normal text-white"
              style={{ fontFamily: 'Georgia, "Noto Serif Devanagari", serif' }}
            >
              “{quote}”
            </blockquote>
          )}
          {appearance.signatureUrl ? (
            <img
              src={appearance.signatureUrl}
              alt={`${displayName} signature`}
              className="h-12 w-auto object-contain brightness-0 invert opacity-90"
            />
          ) : (
            <div
              className="text-[22px] italic text-white/85"
              style={{ fontFamily: 'Georgia, "Noto Serif Devanagari", serif' }}
            >
              — {displayName}
            </div>
          )}
        </div>

        <div className="relative z-10 flex items-end justify-between gap-4 border-t border-white/15 pt-5">
          {appearance.showClockDate ? (
            <div>
              <div className="text-[26px] font-light tabular-nums tracking-tight leading-none text-white">
                {formattedTime}
              </div>
              <div className="text-[13px] text-white/75 mt-1">{formattedDate}</div>
            </div>
          ) : (
            <div />
          )}
          <div className="text-[12px] text-white/60 text-right">
            salikramtimalsina.com.np
          </div>
        </div>
      </aside>

      {/* Mobile Header Strip */}
      <div className="lg:hidden relative bg-[#081B32] text-white px-5 py-6 overflow-hidden">
        {appearance.showBackground && (appearance.mobileBackgroundUrl || appearance.desktopBackgroundUrl) && (
          <img
            src={appearance.mobileBackgroundUrl || appearance.desktopBackgroundUrl}
            alt=""
            aria-hidden="true"
            onError={(e) => {
              const el = e.currentTarget;
              if (el.dataset.fb !== '1') {
                el.dataset.fb = '1';
                el.src = SALIKRAM_ASSET_URLS.admin.loginMobile;
                return;
              }
              el.style.display = 'none';
            }}
            className="absolute inset-0 w-full h-full object-cover"
            style={{ objectPosition: appearance.backgroundFocalPoint || '50% 42%' }}
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: appearance.showBackground
              ? `linear-gradient(180deg, ${overlayRgba} 0%, rgba(8, 27, 50, 0.9) 100%)`
              : '#081B32',
          }}
        />
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {appearance.logoUrl ? (
              <img
                src={appearance.logoUrl}
                alt={displayName}
                onError={(e) => {
                  const el = e.currentTarget;
                  if (el.dataset.fb !== '1' && appearance.logoUrl !== SALIKRAM_ASSET_URLS.branding.logoAdmin) {
                    el.dataset.fb = '1';
                    el.src = SALIKRAM_ASSET_URLS.branding.logoAdmin;
                  }
                }}
                className="w-10 h-10 rounded-full object-cover object-top ring-1 ring-[#FF7000]/50 bg-[#081B32] shrink-0"
              />
            ) : (
              <STLogoMark size={38} name={displayName} />
            )}
            <div className="min-w-0">
              <div
                className="text-[17px] font-semibold text-white truncate"
                style={{ fontFamily: 'Georgia, "Noto Serif Devanagari", serif' }}
              >
                {displayName}
              </div>
              <div className="text-[11px] uppercase tracking-[0.06em] text-white/75 truncate">
                {locale === 'ne' ? 'प्रशासन कन्सोल' : 'Administration Console'}
              </div>
            </div>
          </div>
          {appearance.showLanguageSelector && (
            <button
              type="button"
              onClick={() => onToggleLocale(locale === 'en' ? 'ne' : 'en')}
              className="h-8 px-2.5 rounded border border-white/25 bg-white/10 text-[12px] font-medium text-white shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7000]"
            >
              {locale === 'en' ? 'नेपाली' : 'EN'}
            </button>
          )}
        </div>
        {appearance.showClockDate && (
          <div className="relative z-10 mt-4 pt-3 border-t border-white/15 flex items-baseline justify-between gap-3 text-white/85">
            <span className="text-[18px] font-light tabular-nums">{formattedTime}</span>
            <span className="text-[12px] truncate">{formattedDate}</span>
          </div>
        )}
      </div>

      {/* Right Authentication Form Panel */}
      <main className="flex-1 flex flex-col justify-between px-5 py-8 sm:px-10 lg:px-14 xl:px-20 bg-white">
        <div className="flex items-center justify-end min-h-[32px]">
          {appearance.showLanguageSelector && (
            <div className="hidden lg:inline-flex items-center border border-[#E4E7EC] rounded-md overflow-hidden">
              <button
                type="button"
                onClick={() => onToggleLocale('en')}
                className={`px-3 py-1.5 text-[12px] font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7000] ${
                  locale === 'en' ? 'bg-[#081B32] text-white' : 'bg-white text-[#475467] hover:bg-[#F9FAFB]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onToggleLocale('ne')}
                className={`px-3 py-1.5 text-[12px] font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7000] ${
                  locale === 'ne' ? 'bg-[#081B32] text-white' : 'bg-white text-[#475467] hover:bg-[#F9FAFB]'
                }`}
              >
                नेपाली
              </button>
            </div>
          )}
        </div>

        <div className="w-full max-w-[400px] mx-auto my-auto py-4">
          {children}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 pt-6 border-t border-[#EAECF0] text-[13px] text-[#667085]">
          <span>{locale === 'ne' ? 'निजी प्रशासन कन्सोल' : 'Private Administration Console'}</span>
          {appearance.showReturnLink && (
            <a
              href={getPublicSiteUrl('/')}
              className="inline-flex items-center gap-1.5 text-[#081B32] font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7000] rounded"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{locale === 'ne' ? 'वेबसाइटमा फर्कनुहोस्' : 'Return to website'}</span>
            </a>
          )}
        </footer>
      </main>
    </div>
  );
}

export function AdminAuthFlow({
  initialView = 'login',
  resetTokenFromUrl = '',
  authMode = 'native',
  configError = null,
  turnstileSiteKey = '',
  turnstileRequired = false,
  onSignedIn,
  onNavigateView,
}: {
  initialView?: AuthScreenView;
  resetTokenFromUrl?: string;
  authMode?: string;
  configError?: string | null;
  turnstileSiteKey?: string;
  turnstileRequired?: boolean;
  onSignedIn: () => void;
  onNavigateView: (view: AuthScreenView) => void;
}) {
  const [view, setView] = useState<AuthScreenView>(initialView);
  const [locale, setLocale] = useState<'en' | 'ne'>('en');
  const [appearance, setAppearance] = useState<AdminLoginAppearance>(DEFAULT_ADMIN_LOGIN_APPEARANCE);
  const [tsSiteKey, setTsSiteKey] = useState(turnstileSiteKey);
  const [tsRequired, setTsRequired] = useState(turnstileRequired);
  const [resolvedAuthMode, setResolvedAuthMode] = useState(authMode);
  const [modeError, setModeError] = useState<string | null>(configError);

  // Login form state (NEVER prefill owner email!)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loginTsToken, setLoginTsToken] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);

  // MFA challenge state
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');

  // Forgot password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotTsToken, setForgotTsToken] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotSentMsg, setForgotSentMsg] = useState<string | null>(null);

  // Reset password state
  const [resetValid, setResetValid] = useState<boolean | null>(null);
  const [resetInvalidReason, setResetInvalidReason] = useState<string | null>(null);
  const [resetNewPw, setResetNewPw] = useState('');
  const [resetConfirmPw, setResetConfirmPw] = useState('');
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  // Fetch strictly allowlisted public login appearance (non-blocking — page renders instantly with defaults)
  useEffect(() => {
    let active = true;
    fetch('/api/auth/login-appearance', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: LoginAppearancePayload | null) => {
        if (!active || !data) return;
        if (data.appearance) {
          setAppearance({ ...DEFAULT_ADMIN_LOGIN_APPEARANCE, ...data.appearance });
        }
        if (data.turnstileSiteKey) setTsSiteKey(data.turnstileSiteKey);
        if (typeof data.turnstileRequired === 'boolean') setTsRequired(data.turnstileRequired);
        if (data.authMode) setResolvedAuthMode(data.authMode);
        if (data.configError) setModeError(data.configError);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Non-consuming GET check for reset link validity
  useEffect(() => {
    if (view !== 'reset-password') return;
    if (!resetTokenFromUrl) {
      setResetValid(false);
      setResetInvalidReason('missing');
      return;
    }
    let active = true;
    setResetValid(null);
    fetch(`/api/auth/reset-password/validate?token=${encodeURIComponent(resetTokenFromUrl)}`, {
      credentials: 'same-origin',
    })
      .then((r) => r.json())
      .then((data: { valid?: boolean; reason?: string | null }) => {
        if (!active) return;
        setResetValid(Boolean(data.valid));
        setResetInvalidReason(data.reason || null);
      })
      .catch(() => {
        if (active) {
          setResetValid(false);
          setResetInvalidReason('invalid');
        }
      });
    return () => {
      active = false;
    };
  }, [view, resetTokenFromUrl]);

  const switchView = (next: AuthScreenView) => {
    setLoginError(null);
    setForgotError(null);
    setForgotSentMsg(null);
    setResetError(null);
    setMfaChallengeToken(null);
    setMfaCode('');
    setRecoveryCode('');
    setUseRecoveryCode(false);
    setView(next);
    onNavigateView(next);
  };

  const accent = appearance.accentColor || '#FF7000';
  const heading = locale === 'ne' ? appearance.welcomeHeadingNe : appearance.welcomeHeading;
  const subtitle = locale === 'ne' ? appearance.subtitleNe : appearance.subtitle;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (tsRequired && !loginTsToken) {
      setLoginError(locale === 'ne' ? 'कृपया सुरक्षा जाँच पूरा गर्नुहोस्।' : 'Please complete the security verification check.');
      return;
    }
    setLoginBusy(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
          rememberMe,
          turnstileToken: loginTsToken || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoginError((data as { error?: string }).error || 'Invalid email address or password.');
        return;
      }
      if ((data as { mfaRequired?: boolean; challengeToken?: string }).mfaRequired && (data as { challengeToken?: string }).challengeToken) {
        setMfaChallengeToken((data as { challengeToken: string }).challengeToken);
        setPassword('');
        return;
      }
      setPassword('');
      onSignedIn();
    } catch {
      setLoginError('Unable to reach the authentication server. Please try again.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallengeToken) return;
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res = await fetch('/api/auth/mfa/verify', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          challengeToken: mfaChallengeToken,
          code: useRecoveryCode ? undefined : mfaCode.trim(),
          recoveryCode: useRecoveryCode ? recoveryCode.trim() : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoginError((data as { error?: string }).error || 'Invalid verification code.');
        return;
      }
      setMfaChallengeToken(null);
      onSignedIn();
    } catch {
      setLoginError('Unable to verify code. Please try again.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    if (tsRequired && !forgotTsToken) {
      setForgotError('Please complete the security verification check.');
      return;
    }
    setForgotBusy(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          turnstileToken: forgotTsToken || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setForgotError((data as { error?: string }).error || 'Could not process request. Please try again.');
        return;
      }
      setForgotSentMsg(
        (data as { message?: string }).message ||
          'If that email matches our registered administrator account, a password reset link has been sent.'
      );
    } catch {
      setForgotError('Unable to reach the server. Please try again.');
    } finally {
      setForgotBusy(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    const strength = evaluatePasswordStrength(resetNewPw);
    if (!strength.valid) {
      setResetError(strength.errors[0]);
      return;
    }
    if (resetNewPw !== resetConfirmPw) {
      setResetError('Passwords do not match.');
      return;
    }
    setResetBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          token: resetTokenFromUrl,
          password: resetNewPw,
          confirmPassword: resetConfirmPw,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResetError((data as { error?: string }).error || 'Unable to reset password.');
        return;
      }
      setResetNewPw('');
      setResetConfirmPw('');
      setResetSuccessMsg(
        (data as { message?: string }).message ||
          'Your password has been updated. Please sign in with your new password.'
      );
    } catch {
      setResetError('Unable to reach the server. Please try again.');
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <AdminAuthShell appearance={appearance} locale={locale} onToggleLocale={setLocale}>
      {modeError && (
        <div role="alert" className="mb-5 p-3.5 rounded-md border border-red-200 bg-red-50 text-red-800 text-[13px] flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{modeError}</span>
        </div>
      )}

      {view === 'login' && !mfaChallengeToken && (
        <div className="space-y-6">
          <div className="space-y-1.5">
            {resolvedAuthMode === 'transition' && (
              <div className="inline-block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#9A3412] bg-[#FFF7ED] border border-[#FED7AA] px-2 py-0.5 rounded mb-1">
                Transition Test Mode
              </div>
            )}
            <h1
              className="text-[28px] sm:text-[30px] font-semibold tracking-tight text-[#081B32] leading-tight"
              style={{ fontFamily: 'Georgia, "Noto Serif Devanagari", serif' }}
            >
              {heading}
            </h1>
            <p className="text-[15px] text-[#475467]">{subtitle}</p>
          </div>

          <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="st-login-email" className="block text-[13px] font-medium text-[#344054]">
                {locale === 'ne' ? 'इमेल ठेगाना' : 'Email address'}
              </label>
              <input
                id="st-login-email"
                name="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full h-11 px-3.5 rounded-md border border-[#D0D5DD] bg-white text-[16px] text-[#101828] placeholder:text-[#98A2B3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7000] focus:border-[#081B32]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="st-login-password" className="block text-[13px] font-medium text-[#344054]">
                {locale === 'ne' ? 'पासवर्ड' : 'Password'}
              </label>
              <div className="relative">
                <input
                  id="st-login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 pl-3.5 pr-11 rounded-md border border-[#D0D5DD] bg-white text-[16px] text-[#101828] placeholder:text-[#98A2B3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7000] focus:border-[#081B32]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-[#667085] hover:text-[#081B32] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7000] rounded-r-md"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <label className="inline-flex items-center gap-2 text-[14px] text-[#344054] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-[#D0D5DD] accent-[#081B32] focus-visible:ring-2 focus-visible:ring-[#FF7000]"
                />
                <span>{locale === 'ne' ? '७ दिनसम्म मलाई सम्झनुहोस्' : 'Remember me for 7 days'}</span>
              </label>

              <button
                type="button"
                onClick={() => switchView('forgot-password')}
                className="text-[14px] font-medium text-[#081B32] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7000] rounded"
              >
                {locale === 'ne' ? 'पासवर्ड बिर्सनुभयो?' : 'Forgot password?'}
              </button>
            </div>

            {tsRequired && tsSiteKey && (
              <StableTurnstile siteKey={tsSiteKey} action="admin_login" onToken={setLoginTsToken} />
            )}

            {loginError && (
              <div role="alert" className="p-3 rounded-md bg-red-50 border border-red-200 text-red-800 text-[13px] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loginBusy || Boolean(modeError)}
              className="w-full h-11 rounded-md text-white text-[15px] font-semibold flex items-center justify-center gap-2 transition-opacity motion-reduce:transition-none hover:opacity-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#081B32]"
              style={{ backgroundColor: accent }}
            >
              <Lock className="w-4 h-4" />
              <span>
                {loginBusy
                  ? locale === 'ne' ? 'प्रमाणीकरण हुँदैछ...' : 'Signing in...'
                  : locale === 'ne' ? 'साइन इन गर्नुहोस्' : 'Sign In'}
              </span>
            </button>
          </form>
        </div>
      )}

      {view === 'login' && mfaChallengeToken && (
        <div className="space-y-6">
          <div className="space-y-1.5">
            <div className="w-10 h-10 rounded-md bg-[#081B32] text-white flex items-center justify-center mb-3">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h1
              className="text-[26px] font-semibold text-[#081B32]"
              style={{ fontFamily: 'Georgia, "Noto Serif Devanagari", serif' }}
            >
              Two-factor verification
            </h1>
            <p className="text-[14px] text-[#475467]">
              {useRecoveryCode
                ? 'Enter one of your single-use emergency recovery codes.'
                : 'Enter the 6-digit code from your authenticator application.'}
            </p>
          </div>

          <form onSubmit={handleMfaSubmit} className="space-y-4">
            {useRecoveryCode ? (
              <div className="space-y-1.5">
                <label htmlFor="st-recovery-code" className="block text-[13px] font-medium text-[#344054]">
                  Recovery code
                </label>
                <input
                  id="st-recovery-code"
                  type="text"
                  autoComplete="one-time-code"
                  required
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  placeholder="XXXX-XXXX-XXXX"
                  className="w-full h-11 px-3.5 rounded-md border border-[#D0D5DD] font-mono text-[16px] tracking-wider uppercase focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7000]"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label htmlFor="st-mfa-code" className="block text-[13px] font-medium text-[#344054]">
                  6-digit authentication code
                </label>
                <input
                  id="st-mfa-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={7}
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="000000"
                  className="w-full h-11 px-3.5 rounded-md border border-[#D0D5DD] font-mono text-[18px] tracking-[0.25em] text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7000]"
                />
              </div>
            )}

            {loginError && (
              <div role="alert" className="p-3 rounded-md bg-red-50 border border-red-200 text-red-800 text-[13px]">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full h-11 rounded-md text-white text-[15px] font-semibold transition-opacity hover:opacity-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#081B32]"
              style={{ backgroundColor: accent }}
            >
              {loginBusy ? 'Verifying...' : 'Verify & Sign In'}
            </button>

            <div className="flex items-center justify-between text-[13px] pt-1">
              <button
                type="button"
                onClick={() => {
                  setUseRecoveryCode((v) => !v);
                  setLoginError(null);
                }}
                className="font-medium text-[#081B32] hover:underline"
              >
                {useRecoveryCode ? 'Use authenticator app' : 'Use a recovery code'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMfaChallengeToken(null);
                  setLoginError(null);
                }}
                className="text-[#667085] hover:text-[#081B32]"
              >
                Start over
              </button>
            </div>
          </form>
        </div>
      )}

      {view === 'forgot-password' && (
        <div className="space-y-6">
          <div className="space-y-1.5">
            <h1
              className="text-[28px] font-semibold text-[#081B32]"
              style={{ fontFamily: 'Georgia, "Noto Serif Devanagari", serif' }}
            >
              {locale === 'ne' ? 'पासवर्ड बिर्सनुभयो?' : 'Forgot your password?'}
            </h1>
            <p className="text-[15px] text-[#475467]">
              {locale === 'ne'
                ? 'सुरक्षित पासवर्ड रिसेट लिङ्क प्राप्त गर्न आफ्नो दर्ता गरिएको इमेल ठेगाना प्रविष्ट गर्नुहोस्।'
                : 'Enter your registered email address to receive a secure password reset link.'}
            </p>
          </div>

          {forgotSentMsg ? (
            <div className="space-y-5">
              <div className="p-4 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 text-[14px] flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-700 mt-0.5" />
                <span>{forgotSentMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => switchView('login')}
                className="w-full h-11 rounded-md border border-[#D0D5DD] text-[#081B32] text-[14px] font-semibold hover:bg-[#F9FAFB]"
              >
                Back to sign in
              </button>
            </div>
          ) : (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="st-forgot-email" className="block text-[13px] font-medium text-[#344054]">
                  Email address
                </label>
                <input
                  id="st-forgot-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full h-11 px-3.5 rounded-md border border-[#D0D5DD] text-[16px] text-[#101828] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7000]"
                />
              </div>

              {tsRequired && tsSiteKey && (
                <StableTurnstile siteKey={tsSiteKey} action="admin_forgot_password" onToken={setForgotTsToken} />
              )}

              {forgotError && (
                <div role="alert" className="p-3 rounded-md bg-red-50 border border-red-200 text-red-800 text-[13px]">
                  {forgotError}
                </div>
              )}

              <button
                type="submit"
                disabled={forgotBusy}
                className="w-full h-11 rounded-md text-white text-[15px] font-semibold transition-opacity hover:opacity-95 disabled:opacity-60"
                style={{ backgroundColor: accent }}
              >
                {forgotBusy ? 'Sending...' : 'Send reset link'}
              </button>

              <button
                type="button"
                onClick={() => switchView('login')}
                className="w-full h-10 text-[14px] font-medium text-[#081B32] hover:underline"
              >
                Back to sign in
              </button>
            </form>
          )}
        </div>
      )}

      {view === 'reset-password' && (
        <div className="space-y-6">
          <div className="space-y-1.5">
            <div className="w-10 h-10 rounded-md bg-[#081B32] text-white flex items-center justify-center mb-3">
              <KeyRound className="w-5 h-5" />
            </div>
            <h1
              className="text-[28px] font-semibold text-[#081B32]"
              style={{ fontFamily: 'Georgia, "Noto Serif Devanagari", serif' }}
            >
              Create a new password
            </h1>
            <p className="text-[14px] text-[#475467]">
              Choose a strong independent password of at least 15 characters or a long passphrase.
            </p>
          </div>

          {resetSuccessMsg ? (
            <div className="space-y-5">
              <div className="p-4 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 text-[14px] flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-700 mt-0.5" />
                <span>{resetSuccessMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => switchView('login')}
                className="w-full h-11 rounded-md text-white text-[15px] font-semibold"
                style={{ backgroundColor: accent }}
              >
                Return to Sign In
              </button>
            </div>
          ) : resetValid === null ? (
            <p className="text-[14px] text-[#475467]">Checking reset link validity...</p>
          ) : resetValid === false ? (
            <div className="space-y-5">
              <div role="alert" className="p-4 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-[14px] space-y-1">
                <div className="font-semibold">This reset link is no longer valid</div>
                <div>
                  {resetInvalidReason === 'expired'
                    ? 'The 15-minute reset window has expired.'
                    : resetInvalidReason === 'used'
                      ? 'This reset link has already been used.'
                      : 'The link is invalid or has been replaced by a newer request.'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => switchView('forgot-password')}
                className="w-full h-11 rounded-md text-white text-[15px] font-semibold"
                style={{ backgroundColor: accent }}
              >
                Request New Link
              </button>
            </div>
          ) : (
            <form onSubmit={handleResetSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="st-reset-new" className="block text-[13px] font-medium text-[#344054]">
                  New password
                </label>
                <div className="relative">
                  <input
                    id="st-reset-new"
                    type={showResetPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={resetNewPw}
                    onChange={(e) => setResetNewPw(e.target.value)}
                    className="w-full h-11 pl-3.5 pr-11 rounded-md border border-[#D0D5DD] text-[16px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7000]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPw((v) => !v)}
                    aria-label={showResetPw ? 'Hide password' : 'Show password'}
                    className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-[#667085] hover:text-[#081B32]"
                  >
                    {showResetPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <PasswordStrengthMeter password={resetNewPw} locale={locale} />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="st-reset-confirm" className="block text-[13px] font-medium text-[#344054]">
                  Confirm new password
                </label>
                <input
                  id="st-reset-confirm"
                  type={showResetPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={resetConfirmPw}
                  onChange={(e) => setResetConfirmPw(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-md border border-[#D0D5DD] text-[16px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7000]"
                />
              </div>

              {resetError && (
                <div role="alert" className="p-3 rounded-md bg-red-50 border border-red-200 text-red-800 text-[13px]">
                  {resetError}
                </div>
              )}

              <button
                type="submit"
                disabled={resetBusy}
                className="w-full h-11 rounded-md text-white text-[15px] font-semibold disabled:opacity-60"
                style={{ backgroundColor: accent }}
              >
                {resetBusy ? 'Updating password...' : 'Reset password'}
              </button>
            </form>
          )}
        </div>
      )}
    </AdminAuthShell>
  );
}
