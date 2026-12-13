import type { Metadata } from 'next';
import { dealerLogo } from '@/lib/dealer-logos';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BookOpen, MapPin } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { directoryService } from '@/services/catalog';
import { PageHeader, Section, Stars, KeyValue } from '@/components/domain/blocks';
import { ProductCard } from '@/components/domain/product-card';
import { TileSwatch } from '@/components/domain/tile-swatch';
import { Badge } from '@/components/ui/badge';
import { ContactReveal } from '@/components/directory/contact-reveal';
import { districtName } from '@/lib/geo';
import { formatDate, formatNumber, type AppLocale } from '@/domain/format';
import { tx } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { vendorService } from '@/services/vendors';

const DIR_HREF: Record<string, string> = {
  dealer: '/dealers',
  showroom: '/dealers',
  supplier: '/suppliers',
  manufacturer: '/manufacturers',
  transport: '/transport',
};
const load = (slug: string) => directoryService.partner(slug).catch(() => null);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const d = await load(slug);
  return d
    ? { title: d.partner.name, description: tx(d.partner.about, locale).slice(0, 160) }
    : { title: 'Not found', robots: { index: false } };
}

export default async function PartnerPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const l = locale as AppLocale;
  const t = await getTranslations();
  const d = await load(slug);
  if (!d) notFound();
  const p = d.partner;
  const vendor = vendorService.vendor(p.slug);
  return (
    <div className="container pb-20 pt-6">
      {dealerLogo(p.id) ? (
        <div className="mb-6 h-40 rounded-card border border-border bg-white p-4 md:h-52">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={dealerLogo(p.id)!} alt="" className="size-full object-contain" />
        </div>
      ) : (
        <div className="mb-6 h-32 overflow-hidden rounded-card border border-border md:h-44">
          <TileSwatch swatch={p.swatch} seed={p.id} tileSize={80} />
        </div>
      )}
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {p.name}
            {p.verification === 'approved' && (
              <Badge tone="verified" icon>
                {t('trust.verified')}
              </Badge>
            )}
          </span>
        }
        subtitle={
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-4" aria-hidden />
            {[
              [p.area, p.district && districtName(p.district, l)].filter(Boolean).join(', '),
              t(`partnerType.${p.type}`),
            ]
              .filter(Boolean)
              .join(' • ')}
          </span>
        }
        crumbs={[
          { label: t('nav.home'), href: '/' },
          { label: t(`directory.${p.type}.title`), href: DIR_HREF[p.type] },
          { label: p.name },
        ]}
        actions={
          vendor && vendor.catalogues.length > 0 ? (
            <Button asChild>
              <Link href={`/catalogues/${vendor.slug}`}>
                <BookOpen aria-hidden />
                {t('catalogues.viewCatalogues')}
              </Link>
            </Button>
          ) : undefined
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <p className="text-base leading-relaxed">{tx(p.about, l)}</p>
          {d.products.length > 0 && (
            <Section title={t('storefront.products')} className="mt-0">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {d.products.map((x) => (
                  <ProductCard key={x.id} p={x} />
                ))}
              </div>
            </Section>
          )}
          <Section title={t('product.reviews')}>
            {d.reviews.length === 0 ? (
              <p className="text-text-muted">{t('product.noReviews')}</p>
            ) : (
              <ul className="space-y-3">
                {d.reviews.map((r) => (
                  <li key={r.id} className="card p-4">
                    <div className="flex justify-between">
                      <p className="font-semibold">{r.author}</p>
                      <Stars value={r.rating} />
                    </div>
                    <p className="mt-1">{tx(r.body, l)}</p>
                    <p className="text-xs text-text-muted">{formatDate(r.at, l)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
        <aside className="space-y-4">
          <div className="card p-4">
            <Stars value={p.rating} count={p.reviewCount} />
            <KeyValue
              className="mt-3"
              rows={[
                [t('storefront.joined'), formatDate(p.joinedAt, l)],
                [t('storefront.brands'), p.brands.join(', ') || '—'],
                [t('storefront.coverage'), p.coverageDistricts.map((x) => districtName(x, l)).join(', ')],
                [t('storefront.branches'), formatNumber(p.branches.length, l)],
              ]}
            />
          </div>
          {p.branches.length > 0 && (
            <div className="card p-4">
              <p className="mb-2 font-semibold">{t('storefront.branches')}</p>
              <ul className="space-y-1 text-sm">
                {p.branches.map((b) => (
                  <li key={b.id}>
                    {b.name} — {b.area}, {districtName(b.district, l)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ContactReveal partnerId={p.id} />
        </aside>
      </div>
    </div>
  );
}
