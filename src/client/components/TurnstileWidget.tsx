import React, { useEffect, useRef } from 'react';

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
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

export function TurnstileWidget({
  siteKey,
  action,
  theme = 'auto',
  onToken,
  onVerify,
}: {
  siteKey?: string | null;
  action: 'contact' | 'comment' | 'newsletter' | string;
  theme?: 'light' | 'dark' | 'auto';
  onToken?: (token: string) => void;
  onVerify?: (token: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!siteKey) return;
    const emitToken = (t: string) => {
      onToken?.(t);
      onVerify?.(t);
    };

    const mount = () => {
      if (!containerRef.current || !window.turnstile) return;
      if (widgetIdRef.current) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore
        }
      }
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        action,
        theme,
        callback: (t) => emitToken(t),
        'expired-callback': () => emitToken(''),
        'error-callback': () => emitToken(''),
      });
    };

    if (window.turnstile) {
      mount();
      return () => {
        if (widgetIdRef.current && window.turnstile) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            // ignore
          }
        }
      };
    }

    const existing = document.querySelector('script[data-cf-turnstile="1"]');
    if (!existing) {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.defer = true;
      s.setAttribute('data-cf-turnstile', '1');
      s.onload = mount;
      document.head.appendChild(s);
    } else {
      existing.addEventListener('load', mount, { once: true });
    }
  }, [siteKey, action, theme, onToken, onVerify]);

  if (!siteKey) return null;
  return <div ref={containerRef} className="my-2" />;
}
