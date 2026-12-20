import React, { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          action?: string;
          theme?: 'light' | 'dark' | 'auto';
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
          'timeout-callback'?: () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
    __cfTurnstileLoaderPromise?: Promise<void> | null;
  }
}

function loadTurnstileScriptOnce(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (window.__cfTurnstileLoaderPromise) return window.__cfTurnstileLoaderPromise;

  window.__cfTurnstileLoaderPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-cf-turnstile="1"]');
    if (existing) {
      if (window.turnstile) {
        resolve();
        return;
      }
      const onLoad = () => resolve();
      const onError = () => {
        window.__cfTurnstileLoaderPromise = null;
        reject(new Error('Failed to load Turnstile script'));
      };
      existing.addEventListener('load', onLoad, { once: true });
      existing.addEventListener('error', onError, { once: true });
      return;
    }

    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.defer = true;
    s.setAttribute('data-cf-turnstile', '1');
    s.onload = () => resolve();
    s.onerror = () => {
      window.__cfTurnstileLoaderPromise = null;
      reject(new Error('Failed to load Turnstile script'));
    };
    document.head.appendChild(s);
  });

  return window.__cfTurnstileLoaderPromise;
}

export function TurnstileWidget({
  siteKey,
  action,
  theme = 'auto',
  resetKey = 0,
  onToken,
  onVerify,
}: {
  siteKey?: string | null;
  action: 'contact' | 'comment' | 'newsletter' | string;
  theme?: 'light' | 'dark' | 'auto';
  resetKey?: number;
  onToken?: (token: string) => void;
  onVerify?: (token: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const onVerifyRef = useRef(onVerify);
  const [status, setStatus] = useState<'loading' | 'ready' | 'verified' | 'expired' | 'error'>('loading');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    onTokenRef.current = onToken;
    onVerifyRef.current = onVerify;
  });

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;

    const emitToken = (t: string) => {
      onTokenRef.current?.(t);
      onVerifyRef.current?.(t);
    };

    const removeCurrentWidget = () => {
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore
        }
        widgetIdRef.current = null;
      }
    };

    setStatus('loading');
    emitToken('');

    loadTurnstileScriptOnce()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        removeCurrentWidget();
        containerRef.current.innerHTML = '';
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          action,
          theme,
          callback: (t) => {
            if (cancelled) return;
            setStatus('verified');
            emitToken(t);
          },
          'expired-callback': () => {
            if (cancelled) return;
            setStatus('expired');
            emitToken('');
          },
          'error-callback': () => {
            if (cancelled) return;
            setStatus('error');
            emitToken('');
          },
          'timeout-callback': () => {
            if (cancelled) return;
            setStatus('expired');
            emitToken('');
          },
        });
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('error');
          emitToken('');
        }
      });

    return () => {
      cancelled = true;
      removeCurrentWidget();
    };
  }, [siteKey, action, theme, resetKey, retryCount]);

  if (!siteKey) return null;

  const handleManualRetry = () => {
    onTokenRef.current?.('');
    onVerifyRef.current?.('');
    if (widgetIdRef.current && window.turnstile) {
      try {
        setStatus('ready');
        window.turnstile.reset(widgetIdRef.current);
        return;
      } catch {
        // fall through to full remount
      }
    }
    setRetryCount((n) => n + 1);
  };

  return (
    <div className="my-2 space-y-1.5">
      <div ref={containerRef} />
      {(status === 'expired' || status === 'error') && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-lg px-2.5 py-1.5">
          <span>
            {status === 'expired'
              ? 'Security verification expired. Please retry.'
              : 'Security verification could not complete.'}
          </span>
          <button
            type="button"
            onClick={handleManualRetry}
            className="font-semibold text-[#0667FD] dark:text-[#38BDF8] hover:underline shrink-0"
          >
            Retry verification
          </button>
        </div>
      )}
    </div>
  );
}
