import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader } from '@/components/domain/blocks';
import { Badge } from '@/components/ui/badge';
import { CatalogueList } from '@/components/vendors/catalogue-list';
import { VendorLogo } from '@/components/vendors/vendor-logo';
import { vendorAbout, vendorService } from '@/services/vendors';

export const dynamicParams = false;
export function generateStaticParams() {
  return vendorService.all().map((v) => ({ slug: v.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const v = vendorService.vendor(slug);
  if (!v) return { title: 'Not found', robots: { index: false } };
  const t = await getTranslations({ locale });
  return {
    title: `${v.name} — ${t('catalogues.title')}`,
    description: vendorAbout(v, locale) || t('catalogues.metaDescription'),
  };
}

export default async function VendorCataloguesPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const v = vendorService.vendor(slug);
  if (!v) notFound();
  const about = vendorAbout(v, locale);
  return (
    <div className="container pb-20 pt-6">
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            <VendorLogo vendor={v} alt={t('catalogues.logoAlt', { name: v.name })} size={48} />
            {v.name}
            <Badge tone="verified" icon>
              {t('catalogues.verified')}
            </Badge>
          </span>
        }
        subtitle={t(`partnerType.${v.partnerType}`)}
        crumbs={[
          { label: t('nav.home'), href: '/' },
          { label: t('catalogues.title'), href: '/catalogues' },
          { label: v.name },
        ]}
      />
      {about && <p className="-mt-2 mb-6 max-w-3xl text-base leading-relaxed">{about}</p>}
      <CatalogueList slug={v.slug} catalogues={v.catalogues} />
    </div>
  );
}
