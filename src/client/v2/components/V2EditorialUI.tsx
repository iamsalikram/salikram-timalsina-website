import React, { useEffect, useState } from 'react';
import { ArrowRight, Mountain } from 'lucide-react';
import { subscribeNewsletter } from '../../api';
import { TurnstileWidget } from '../../components/TurnstileWidget';
import { Link } from '../../router';
import type { SocialLinkItem } from '../../../shared/types';
import { getConfiguredVisibleSocialLinks } from '../../../shared/salikramTemplate';
import { useV2I18n } from '../../i18n/v2I18n';

export function V2SectionHeading({
  title,
  subtitle,
  actionLabel,
  actionHref,
  dark = false,
  className = '',
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  actionHref?: string;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-baseline justify-between gap-3 ${className}`}>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 min-w-0">
        <div className="flex items-center gap-3">
          <span className="inline-block w-8 h-[2px] bg-[#FF7000] shrink-0" aria-hidden="true" />
          <h2
            className={`font-v2-serif font-bold text-2xl sm:text-[28px] tracking-tight leading-tight ${
              dark ? 'text-white' : 'text-[#0B1930] dark:text-white'
            }`}
          >
            {title}
          </h2>
        </div>
        {subtitle && (
          <p className={`text-sm leading-snug ${dark ? 'text-slate-300' : 'text-[#64748B] dark:text-slate-400'}`}>
            {subtitle}
          </p>
        )}
      </div>
      {actionLabel && actionHref && (
        <Link
          href={actionHref}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#FF7000] hover:text-[#DE5800] whitespace-nowrap shrink-0 transition-colors"
        >
          <span>{actionLabel}</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      )}
    </div>
  );
}

export function V2ResilientImg({
  src,
  fallbackSrc,
  alt,
  className = '',
  fallbackTitle,
  loading = 'lazy',
  decoding = 'async',
}: {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  loading?: 'lazy' | 'eager';
  decoding?: 'async' | 'sync' | 'auto';
}) {
  const [failedPrimary, setFailedPrimary] = useState(false);
  const [failedFallback, setFailedFallback] = useState(false);

  const primary = typeof src === 'string' ? src.trim() : '';
  const fallback = typeof fallbackSrc === 'string' ? fallbackSrc.trim() : '';

  useEffect(() => {
    setFailedPrimary(false);
  }, [primary]);

  useEffect(() => {
    setFailedFallback(false);
  }, [fallback]);

  const activeSrc =
    primary && !failedPrimary
      ? primary
      : fallback && !failedFallback
        ? fallback
        : '';

  if (!activeSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0D223B] via-[#122D4F] to-[#1D3E66] text-white/80 p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Mountain className="w-7 h-7 text-[#FF7000] mb-1.5 opacity-90" />
        {fallbackTitle && <span className="font-v2-serif text-xs line-clamp-2 max-w-[180px]">{fallbackTitle}</span>}
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      loading={loading}
      decoding={decoding}
      referrerPolicy="no-referrer"
      onError={() => {
        if (activeSrc === primary && !failedPrimary) {
          setFailedPrimary(true);
        } else {
          setFailedFallback(true);
        }
      }}
      className={className}
    />
  );
}

export function V2HeroBanner({
  image,
  fallbackImage,
  priority = false,
  eyebrow,
  title,
  subtitle,
  ctaLabel,
  ctaHref,
  onCtaClick,
  lightScrim = false,
  heightClass = 'min-h-[260px] sm:min-h-[320px]',
  children,
}: {
  image: string;
  fallbackImage?: string;
  priority?: boolean;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaHref?: string;
  onCtaClick?: () => void;
  lightScrim?: boolean;
  heightClass?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className={`relative w-full overflow-hidden flex items-center ${heightClass}`}>
      <V2ResilientImg
        src={image}
        fallbackSrc={fallbackImage}
        alt={title}
        loading={priority ? 'eager' : 'eager'}
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div
        className={`absolute inset-0 ${
          lightScrim
            ? 'bg-gradient-to-r from-[#FCFBF9]/95 via-[#FCFBF9]/80 to-transparent dark:from-[#071526]/95 dark:via-[#071526]/75'
            : 'bg-gradient-to-r from-[#081B32]/90 via-[#081B32]/58 to-[#081B32]/15'
        }`}
        aria-hidden="true"
      />
      <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="max-w-xl">
          {eyebrow && (
            <p className="text-xs font-bold tracking-[0.18em] text-[#FF7000] uppercase mb-2.5">
              {eyebrow}
            </p>
          )}
          <h1
            className={`font-v2-serif font-bold text-3xl sm:text-5xl leading-[1.12] tracking-tight ${
              lightScrim ? 'text-[#0B1930] dark:text-white' : 'text-white'
            }`}
            style={{ textWrap: 'balance' }}
          >
            {title}
          </h1>
          {subtitle && (
            <p
              className={`font-v2-serif italic text-base sm:text-lg mt-3 leading-relaxed ${
                lightScrim ? 'text-[#374151] dark:text-slate-300' : 'text-slate-200'
              }`}
            >
              {subtitle}
            </p>
          )}
          {!subtitle && <span className="block w-10 h-[3px] bg-[#FF7000] mt-4" aria-hidden="true" />}
          {ctaLabel && (ctaHref ? (
            <Link
              href={ctaHref}
              className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold transition-colors shadow-sm"
            >
              <span>{ctaLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={onCtaClick}
              className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold transition-colors shadow-sm"
            >
              <span>{ctaLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ))}
          {children}
        </div>
      </div>
    </section>
  );
}

export function V2SocialIcon({ platform, className = 'w-4 h-4' }: { platform: string; className?: string }) {
  const p = platform.toLowerCase();
  if (p === 'instagram') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (p === 'youtube') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
        <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
        <path d="M10 9l5.5 3L10 15V9z" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (p === 'tiktok') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <path d="M14 4v11.5a3.5 3.5 0 1 1-2.5-3.35" />
        <path d="M14 4c.8 2.6 2.5 4.2 5 4.5" />
      </svg>
    );
  }
  if (p === 'x' || p === 'twitter') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M18.244 3H21l-6.02 6.88L22 21h-5.47l-4.28-5.6L7.35 21H4.59l6.44-7.36L2 3h5.61l3.87 5.12L18.244 3zm-.97 16.3h1.52L6.82 4.61H5.19l12.084 14.69z" />
      </svg>
    );
  }
  if (p === 'linkedin') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <path d="M8 11v5M8 8v.01M12 16v-5c0-1.5 1-2.5 2.5-2.5S17 9.5 17 11v5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M14 8h3V4h-3c-2.5 0-4 1.5-4 4v2H7v4h3v6h4v-6h3l1-4h-4V8z" />
    </svg>
  );
}

export function V2SocialLinksRow({
  links,
  dark = false,
  size = 'md',
}: {
  links: SocialLinkItem[];
  dark?: boolean;
  size?: 'sm' | 'md';
}) {
  const visible = getConfiguredVisibleSocialLinks(links);
  if (visible.length === 0) return null;
  return (
    <div className="flex items-center gap-3">
      {visible.map((soc) => (
        <a
          key={soc.id}
          href={soc.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={soc.label}
          className={`inline-flex items-center justify-center rounded-full transition-colors ${
            size === 'sm' ? 'w-8 h-8' : 'w-9 h-9'
          } ${
            dark
              ? 'text-white/90 hover:text-[#FF7000] hover:bg-white/10'
              : 'text-[#0B1930] dark:text-slate-200 hover:text-[#FF7000] hover:bg-[#FFF1E5] dark:hover:bg-white/10'
          }`}
        >
          <V2SocialIcon platform={soc.platform} className={size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} />
        </a>
      ))}
    </div>
  );
}

export function V2InlineNewsletter({
  turnstileSiteKey,
  previewBlocked = false,
  compact = false,
}: {
  turnstileSiteKey?: string;
  previewBlocked?: boolean;
  compact?: boolean;
}) {
  const { t } = useV2I18n();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'ok' | 'err'>('idle');
  const [msg, setMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    if (previewBlocked) {
      setStatus('ok');
      setMsg('Preview Mode: real newsletter signup is disabled.');
      return;
    }
    setStatus('submitting');
    setMsg('');
    try {
      const res = await subscribeNewsletter({ email: email.trim(), turnstileToken: token || undefined });
      setStatus('ok');
      setMsg(res.message || 'Please check your inbox to confirm.');
      setEmail('');
    } catch (err) {
      setStatus('err');
      setMsg((err as Error).message || 'Unable to subscribe.');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2.5">
      <div className={`flex ${compact ? 'flex-col sm:flex-row' : 'flex-col sm:flex-row'} gap-2`}>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t('home.subscribePlaceholder')}
          aria-label="Email address"
          className="flex-1 min-w-0 px-4 py-2.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#081B32] text-sm text-[#0B1930] dark:text-white placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#FF7000]/50"
        />
        <button
          type="submit"
          disabled={status === 'submitting'}
          className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
        >
          <span>{status === 'submitting' ? '...' : t('home.subscribeBtn')}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
      {turnstileSiteKey && !previewBlocked && (
        <TurnstileWidget siteKey={turnstileSiteKey} action="newsletter" onToken={setToken} />
      )}
      {msg && (
        <p className={`text-xs font-medium ${status === 'err' ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
          {msg}
        </p>
      )}
    </form>
  );
}
