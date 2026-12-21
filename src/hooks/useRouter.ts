import { useCallback, useEffect, useState } from 'react';

function readCurrentRoute(): string {
  if (typeof window === 'undefined') return '/';

  // Prefer hash route (e.g. #/customer, #/admin/login) so static hosts &
  // AI Studio shared URLs NEVER return HTTP 404 on refresh or direct links.
  const rawHash = window.location.hash;
  if (rawHash && rawHash.startsWith('#/')) {
    return rawHash.slice(1).split('?')[0] || '/';
  }

  const rawPath = window.location.pathname;
  if (rawPath && rawPath !== '/' && rawPath !== '/index.html') {
    return rawPath;
  }

  return '/';
}

export function useRouter() {
  const [pathname, setPathname] = useState<string>(() => readCurrentRoute());

  useEffect(() => {
    const sync = () => setPathname(readCurrentRoute());
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);

  const navigate = useCallback((to: string, replace = false) => {
    if (typeof window === 'undefined') return;
    const cleanTarget = to.startsWith('/') ? to : `/${to}`;
    const targetHash = `#${cleanTarget}`;

    if (window.location.hash === targetHash) {
      setPathname(cleanTarget);
      return;
    }

    if (replace) {
      // Keep base path at "/" so refreshing never hits a server-side 404
      window.history.replaceState({}, '', `/${targetHash}`);
    } else {
      window.history.pushState({}, '', `/${targetHash}`);
    }

    setPathname(cleanTarget);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  return { pathname, navigate };
}
