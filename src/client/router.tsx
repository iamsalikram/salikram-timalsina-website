import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

interface RouterContextValue {
  pathname: string;
  search: string;
  query: URLSearchParams;
  navigate: (to: string, opts?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterContextValue>({
  pathname: '/',
  search: '',
  query: new URLSearchParams(),
  navigate: () => {},
});

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [loc, setLoc] = useState(() => ({
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  }));

  useEffect(() => {
    const onPop = () => {
      setLoc({
        pathname: window.location.pathname || '/',
        search: window.location.search || '',
      });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string, opts?: { replace?: boolean }) => {
    const url = new URL(to, window.location.origin);
    const nextState = { pathname: url.pathname, search: url.search };
    if (opts?.replace) {
      window.history.replaceState(null, '', url.pathname + url.search);
    } else {
      window.history.pushState(null, '', url.pathname + url.search);
    }
    setLoc(nextState);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return (
    <RouterContext.Provider
      value={{
        pathname: loc.pathname,
        search: loc.search,
        query: new URLSearchParams(loc.search),
        navigate,
      }}
    >
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter() {
  return useContext(RouterContext);
}

export function Link({
  href,
  children,
  className,
  style,
  onClick,
  ariaLabel,
  target,
  rel,
  tabIndex,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  ariaLabel?: string;
  target?: string;
  rel?: string;
  tabIndex?: number;
}) {
  const { navigate } = useRouter();
  const isExternal = href.startsWith('http://') || href.startsWith('https://') || href.startsWith('mailto:');

  if (isExternal) {
    return (
      <a
        href={href}
        className={className}
        style={style}
        target={target || '_blank'}
        rel={rel || 'noopener noreferrer'}
        aria-label={ariaLabel}
        tabIndex={tabIndex}
        onClick={onClick}
      >
        {children}
      </a>
    );
  }

  return (
    <a
      href={href}
      className={className}
      style={style}
      target={target}
      rel={rel}
      aria-label={ariaLabel}
      tabIndex={tabIndex}
      onClick={(e) => {
        if (onClick) onClick(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || target === '_blank') return;
        e.preventDefault();
        navigate(href);
      }}
    >
      {children}
    </a>
  );
}
