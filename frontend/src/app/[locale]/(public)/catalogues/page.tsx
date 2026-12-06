import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader } from '@/components/domain/blocks';
import { VendorGrid } from '@/components/vendors/vendor-grid';
import { vendorService } from '@/services/vendors';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale });
  return { title: t('catalogues.title'), description: t('catalogues.metaDescription') };
}

export default async function CataloguesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  return (
    <div className="container pb-20 pt-6">
      <PageHeader
        title={t('catalogues.title')}
        subtitle={t('catalogues.subtitle')}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('catalogues.title') }]}
      />
      <VendorGrid vendors={vendorService.curated()} />
    </div>
  );
}
