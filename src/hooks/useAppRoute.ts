import { useCallback, useEffect, useRef, useState } from 'react';

export type AppRoute =
  | 'multiwatch'
  | 'eserler'
  | 'ekran-goruntuleri'
  | 'ai-gorseller'
  | 'videolar'
  | 'klipler'
  | 'kartlar'
  | 'credits'
  | 'admin';

const LEGACY_MEDYA_TABS: Record<string, AppRoute> = {
  eserler: 'eserler',
  fanart: 'eserler',
  'ekran-goruntuleri': 'ekran-goruntuleri',
  screenshots: 'ekran-goruntuleri',
  'ai-gorseller': 'ai-gorseller',
  ai: 'ai-gorseller',
  videolar: 'videolar',
  videos: 'videolar',
  klipler: 'klipler',
  clips: 'klipler',
  kartlar: 'kartlar',
  cards: 'kartlar',
};

export function parseAppRoute(pathname: string, search = ''): AppRoute {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/eserler' || normalized === '/fanart') return 'eserler';
  if (normalized === '/ekran-goruntuleri') return 'ekran-goruntuleri';
  if (normalized === '/ai-gorseller') return 'ai-gorseller';
  if (normalized === '/videolar') return 'videolar';
  if (normalized === '/klipler') return 'klipler';
  if (normalized === '/kartlar' || normalized === '/cards') return 'kartlar';
  if (normalized === '/credits' || normalized === '/katkida-bulunanlar') return 'credits';
  if (normalized === '/medya') {
    const tab = new URLSearchParams(search).get('tab') ?? '';
    return LEGACY_MEDYA_TABS[tab] ?? 'eserler';
  }
  if (normalized === '/admin') return 'admin';
  return 'multiwatch';
}

export function routeToPath(route: AppRoute): string {
  switch (route) {
    case 'eserler':
      return '/eserler';
    case 'ekran-goruntuleri':
      return '/ekran-goruntuleri';
    case 'videolar':
      return '/videolar';
    case 'klipler':
      return '/klipler';
    case 'kartlar':
      return '/kartlar';
    case 'credits':
      return '/credits';
    case 'admin':
      return '/admin';
    default:
      return '/';
  }
}

export function useAppRoute() {
  const [route, setRoute] = useState<AppRoute>(() => {
    if (typeof window === 'undefined') return 'multiwatch';
    return parseAppRoute(window.location.pathname, window.location.search);
  });

  const savedMultiwatchSearchRef = useRef<string>(
    typeof window !== 'undefined' &&
      parseAppRoute(window.location.pathname, window.location.search) === 'multiwatch'
      ? window.location.search
      : ''
  );

  useEffect(() => {
    const onPopState = () => {
      const next = parseAppRoute(window.location.pathname, window.location.search);
      if (next === 'multiwatch') {
        savedMultiwatchSearchRef.current = window.location.search;
      }
      setRoute(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback(
    (nextRoute: AppRoute, search = '') => {
      if (typeof window === 'undefined') {
        setRoute(nextRoute);
        return;
      }

      if (route === 'multiwatch' && nextRoute !== 'multiwatch') {
        savedMultiwatchSearchRef.current = window.location.search;
      }

      const targetPath = routeToPath(nextRoute);
      const targetUrl =
        nextRoute === 'multiwatch' && savedMultiwatchSearchRef.current
          ? `${targetPath}${savedMultiwatchSearchRef.current}`
          : search
          ? `${targetPath}${search.startsWith('?') ? search : `?${search}`}`
          : targetPath;

      if (window.location.pathname + window.location.search !== targetUrl) {
        window.history.pushState({ route: nextRoute }, '', targetUrl);
      }
      setRoute(nextRoute);
    },
    [route]
  );

  return { route, navigate };
}
