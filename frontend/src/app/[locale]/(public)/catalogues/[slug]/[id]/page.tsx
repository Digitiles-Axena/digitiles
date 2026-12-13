import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CatalogueViewer } from '@/components/vendors/catalogue-viewer';
import { vendorService } from '@/services/vendors';

export const dynamicParams = false;
export function generateStaticParams() {
  return vendorService.all().flatMap((v) => v.catalogues.map((c) => ({ slug: v.slug, id: c.id })));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string; id: string }>;
}): Promise<Metadata> {
  const { locale, slug, id } = await params;
  const d = vendorService.catalogue(slug, id);
  if (!d) return { title: 'Not found', robots: { index: false } };
  const t = await getTranslations({ locale });
  return {
    title: `${d.catalogue.title} — ${d.vendor.name}`,
    description: `${d.vendor.name} · ${t('catalogues.title')}`,
  };
}

export default async function CatalogueViewerPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string; id: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const { locale, slug, id } = await params;
  setRequestLocale(locale);
  const d = vendorService.catalogue(slug, id);
  if (!d) notFound();
  const raw = (await searchParams).page;
  const page = Number(Array.isArray(raw) ? raw[0] : (raw ?? 1));
  return (
    <CatalogueViewer
      key={d.catalogue.id}
      slug={d.vendor.slug}
      vendorName={d.vendor.name}
      catalogue={d.catalogue}
      initialPage={page}
    />
  );
}
