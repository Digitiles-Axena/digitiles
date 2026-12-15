import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { DocsPage } from '@/components/docs/docs-page';
import { getDocsAccessConfig } from '@/lib/docs-config';

export const metadata: Metadata = {
  title: 'Live Docs & Pitch Deck',
  description:
    'DigiTiles live documentation: YC-style pitch deck and full technical documentation for the connected, AI-powered construction ecosystem of Bangladesh.',
  alternates: { canonical: '/bn/docs', languages: { bn: '/bn/docs', en: '/en/docs' } },
};

// Gate state depends on the current date when scheduling is enforced.
export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <DocsPage locale={locale} serverConfig={getDocsAccessConfig()} />;
}
