import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import '@fontsource/noto-sans-bengali/bengali-400.css';
import '@fontsource/noto-sans-bengali/bengali-500.css';
import '@fontsource/noto-sans-bengali/bengali-600.css';
import '@fontsource/noto-sans-bengali/bengali-700.css';
import '@fontsource/noto-sans-bengali/bengali-800.css';
import '@fontsource/noto-sans/latin-400.css';
import '@fontsource/noto-sans/latin-500.css';
import '@fontsource/noto-sans/latin-600.css';
import '@fontsource/noto-sans/latin-700.css';
import '@fontsource/noto-sans/latin-800.css';
import '@/styles/globals.css';
import { routing } from '@/i18n/routing';
import { Providers } from '@/components/providers';
import { DevPanel } from '@/components/layout/dev-panel';
import { WebVitals } from '@/components/layout/web-vitals';
import { DIGITS_COOKIE, THEME_COOKIE } from '@/lib/prefs';

import { SITE_URL } from '@/lib/site';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale });
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: `DigiTiles — ${t('brand.tagline')}`, template: '%s · DigiTiles' },
    description: t('brand.description'),
    alternates: { languages: { bn: '/bn', en: '/en', 'x-default': '/bn' } },
    openGraph: { siteName: 'DigiTiles', locale: locale === 'bn' ? 'bn_BD' : 'en_BD', type: 'website', images: [{ url: '/brand/digitiles-logo-reversed.svg', alt: 'DigiTiles — Build Smarter. Live Better.' }] },
    icons: {
      icon: [
        { url: '/brand/digitiles-icon.svg', type: 'image/svg+xml' },
        { url: '/favicon.png', sizes: '32x32', type: 'image/png' },
        { url: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
      ],
      apple: '/brand/icon-192.png',
    },
  };
}
export const viewport: Viewport = { themeColor: '#0B1F44', width: 'device-width', initialScale: 1 };

const SHOW_DEV = process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_SHOW_DEV_PANEL === 'true';

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // The admin console's texts are not sent to public pages: only the admin layouts add them (see (admin)/).
  const { admin: _admin, ...messages } = await getMessages();
  const jar = await cookies();
  const theme = jar.get(THEME_COOKIE)?.value === 'dark' ? 'dark' : 'light';
  const latin = jar.get(DIGITS_COOKIE)?.value === 'latn';
  return (
    <html
      lang={locale === 'bn' ? 'bn-BD' : 'en-BD'}
      className={theme === 'dark' ? 'dark' : undefined}
      suppressHydrationWarning
    >
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Providers initialTheme={theme} initialLatinDigits={latin}>
            {children}
            {SHOW_DEV && process.env.NEXT_PUBLIC_USE_MOCKS !== 'false' && <DevPanel />}
            <WebVitals />
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
