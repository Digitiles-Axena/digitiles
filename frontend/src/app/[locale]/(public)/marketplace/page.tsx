import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Marketplace } from '@/components/market/marketplace';
import { GridSkeleton } from '@/components/domain/states';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale });
  return {
    title: t('market.title'),
    description: t('market.subtitle'),
    alternates: {
      canonical: `/${locale}/marketplace`,
      languages: { bn: '/bn/marketplace', en: '/en/marketplace' },
    },
  };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <Suspense
      fallback={
        <div className="container py-8">
          <GridSkeleton />
        </div>
      }
    >
      <Marketplace />
    </Suspense>
  );
}
