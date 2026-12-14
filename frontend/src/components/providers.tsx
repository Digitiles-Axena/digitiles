'use client';
import * as React from 'react';
import { QueryCache, QueryClient, QueryClientProvider, MutationCache } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { ToastProvider } from '@/components/ui/feedback';
import { ApiError, USE_MOCKS, setMockReady } from '@/services/http';
import { DIGITS_COOKIE, THEME_COOKIE, setPrefCookie } from '@/lib/prefs';

// ── Mock API boot (dev + preview). Requests wait for the worker; nothing is fetched before it is ready.
let started: Promise<void> | null = null;
function startMocks() {
  if (!USE_MOCKS || typeof window === 'undefined') return Promise.resolve();
  started ??= import('@/mocks/browser').then(({ worker }) =>
    worker
      .start({ onUnhandledRequest: 'bypass', quiet: true, serviceWorker: { url: '/mockServiceWorker.js' } })
      .then(() => undefined).catch(() => undefined),
  );
  return started;
}
if (typeof window !== 'undefined') setMockReady(startMocks());

// ── Preferences (theme, digits)
type Prefs = {
  theme: 'light' | 'dark';
  setTheme: (t: 'light' | 'dark') => void;
  latinDigits: boolean;
  setLatinDigits: (v: boolean) => void;
};
const PrefsCtx = React.createContext<Prefs>({
  theme: 'light',
  setTheme: () => {},
  latinDigits: false,
  setLatinDigits: () => {},
});
export const usePrefs = () => React.useContext(PrefsCtx);

function onSessionExpired(err: unknown) {
  if (
    err instanceof ApiError &&
    err.code === 'SESSION_EXPIRED' &&
    typeof window !== 'undefined' &&
    !window.location.pathname.includes('/session-expired')
  ) {
    const locale = window.location.pathname.split('/')[1] || 'bn';
    const next = encodeURIComponent(
      window.location.pathname.replace(/^\/(bn|en)/, '') + window.location.search,
    );
    window.location.assign(`/${locale}/session-expired?next=${next}`);
  }
}

export function Providers({
  children,
  initialTheme,
  initialLatinDigits,
}: {
  children: React.ReactNode;
  initialTheme: 'light' | 'dark';
  initialLatinDigits: boolean;
}) {
  const [client] = React.useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({ onError: onSessionExpired }),
        mutationCache: new MutationCache({ onError: onSessionExpired }),
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            retry: (n, e) => !(e instanceof ApiError && e.status >= 400 && e.status < 500) && n < 1,
          },
          mutations: { retry: false },
        },
      }),
  );
  const [theme, setThemeState] = React.useState(initialTheme);
  const [latinDigits, setLatin] = React.useState(initialLatinDigits);
  const prefs = React.useMemo<Prefs>(
    () => ({
      theme,
      setTheme: (t) => {
        setThemeState(t);
        document.documentElement.classList.toggle('dark', t === 'dark');
        setPrefCookie(THEME_COOKIE, t);
      },
      latinDigits,
      setLatinDigits: (v) => {
        setLatin(v);
        setPrefCookie(DIGITS_COOKIE, v ? 'latn' : 'beng');
      },
    }),
    [theme, latinDigits],
  );

  return (
    <PrefsCtx.Provider value={prefs}>
      <QueryClientProvider client={client}>
        <MotionConfig reducedMotion="user" transition={{ duration: 0.2, ease: 'easeOut' }}>
          <ToastProvider>{children}</ToastProvider>
        </MotionConfig>
      </QueryClientProvider>
    </PrefsCtx.Provider>
  );
}
