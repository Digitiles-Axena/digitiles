import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { catalogService, directoryService } from '@/services/catalog';
import { ApiError } from '@/services/http';
import { TileSwatch } from '@/components/domain/tile-swatch';
import { productPhoto } from '@/lib/product-photos';
import { PageHeader, KeyValue, Section, Stars } from '@/components/domain/blocks';
import { ProductCard } from '@/components/domain/product-card';
import { Badge } from '@/components/ui/badge';
import { BuyBox } from '@/components/market/buy-box';
import { Link } from '@/i18n/navigation';
import { formatDate, formatMoney, formatNumber, type AppLocale } from '@/domain/format';
import { tx } from '@/lib/utils';
import { SITE_URL } from '@/lib/site';
import { finishLabel } from '@/lib/geo';

async function load(slug: string) {
  try {
    return await catalogService.product(slug);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.code === 'NOT_FOUND')) return null;
    throw e;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const d = await load(slug).catch(() => null);
  if (!d) return { title: 'Not found', robots: { index: false } };
  const name = tx(d.product.name, locale);
  return {
    title: name,
    description: tx(d.product.description, locale).slice(0, 160),
    alternates: {
      canonical: `/${locale}/marketplace/${slug}`,
      languages: { bn: `/bn/marketplace/${slug}`, en: `/en/marketplace/${slug}` },
    },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const l = locale as AppLocale;
  const t = await getTranslations();
  const d = await load(slug);
  if (!d) notFound();
  const p = d.product;
  const photo = productPhoto(p.id);
  const v = p.variants[0];
  const reviews = await directoryService.reviews('product', p.id).catch(() => ({ items: [] }));
  // JSON-LD only for verified (public) products — this page 404s for anything else.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: tx(p.name, l),
    sku: v.sku,
    brand: { '@type': 'Brand', name: d.brand.name },
    description: tx(p.description, l),
    url: `${SITE_URL}/${l}/marketplace/${p.slug}`,
    aggregateRating: reviews.items.length
      ? { '@type': 'AggregateRating', ratingValue: p.rating, reviewCount: reviews.items.length }
      : undefined,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'BDT',
      price: (v.pricePerBox / 100).toFixed(2),
      availability: v.lots.some((x) => x.boxes - x.reserved > 0)
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      seller: { '@type': 'Organization', name: d.partner.name },
    },
  };
  const s = p.specs;
  return (
    <div className="container pb-20 pt-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <PageHeader
        title={tx(p.name, l)}
        crumbs={[
          { label: t('nav.home'), href: '/' },
          { label: t('nav.marketplace'), href: '/marketplace' },
          { label: tx(d.category.name, l), href: `/marketplace?category=${d.category.slug}` },
          { label: tx(p.name, l) },
        ]}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
            <div className="h-72 overflow-hidden rounded-card border border-border md:h-96">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt={tx(p.name, l)} className="size-full object-cover" />
              ) : (
                <TileSwatch swatch={p.swatch} seed={p.id} label={tx(p.name, l)} tileSize={90} />
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-1">
              {photo && (
                <div className="h-20 overflow-hidden rounded-ctl border border-border sm:h-[7.5rem]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo} alt="" loading="lazy" className="size-full object-cover" />
                </div>
              )}
              {(photo ? [60, 140] : [30, 60, 140]).map((z) => (
                <div key={z} className="h-20 overflow-hidden rounded-ctl border border-border sm:h-[7.5rem]">
                  <TileSwatch swatch={p.swatch} seed={`${p.id}-${z}`} tileSize={z} />
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{d.brand.name}</Badge>
            <Badge tone="neutral">{v.size}</Badge>
            <Badge tone="neutral">{finishLabel(t, v.finish)}</Badge>
            {d.partner.verification === 'approved' && (
              <Badge tone="verified" icon>
                {t('trust.verifiedSeller')}
              </Badge>
            )}
            {s.antiSkid && <Badge tone="primary">{t('product.antiSkid')}</Badge>}
            <Stars value={p.rating} count={reviews.items.length} />
          </div>
          <p className="text-base leading-relaxed">{tx(p.description, l)}</p>
          <Section title={t('product.specs')} className="mt-0">
            <KeyValue
              rows={[
                [t('product.spec.size'), v.size],
                [t('product.spec.finish'), finishLabel(t, v.finish)],
                [t('product.spec.piecesPerBox'), formatNumber(v.piecesPerBox, l)],
                [t('product.spec.coverage'), `${formatNumber(v.coveragePerBoxSqft, l)} ${t('units.sqft')}`],
                [t('product.spec.weight'), `${formatNumber(v.weightPerBoxKg, l)} kg`],
                [t('product.spec.origin'), s.origin],
                [t('product.spec.usage'), tx(s.usage, l)],
                [t('product.spec.water'), s.waterAbsorption ?? '—'],
                [t('product.spec.pei'), s.pei ?? '—'],
                [t('product.spec.slip'), s.slipResistance ?? '—'],
                [t('product.spec.thickness'), s.thicknessMm ? `${formatNumber(s.thicknessMm, l)} mm` : '—'],
                [t('product.spec.sku'), v.sku],
              ]}
            />
          </Section>
          <Section title={t('product.lotsTitle')} subtitle={t('product.lotsSub')}>
            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full text-left text-base">
                <caption className="sr-only">{t('product.lotsTitle')}</caption>
                <thead className="bg-fill-warm/60 text-sm text-text">
                  <tr>
                    <th className="px-4 py-2">{t('lot.no')}</th>
                    <th className="px-4 py-2">{t('lot.shade')}</th>
                    <th className="px-4 py-2">{t('lot.caliber')}</th>
                    <th className="px-4 py-2">{t('lot.available')}</th>
                  </tr>
                </thead>
                <tbody>
                  {v.lots.map((x) => (
                    <tr key={x.id} className="border-t border-border">
                      <td className="px-4 py-2">{x.lotNo}</td>
                      <td className="px-4 py-2">{x.shadeCode}</td>
                      <td className="px-4 py-2">{x.caliber}</td>
                      <td className="px-4 py-2">{formatNumber(Math.max(0, x.boxes - x.reserved), l)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
          {d.offers.length > 1 && (
            <Section title={t('product.otherSellers')}>
              <ul className="space-y-2">
                {d.offers.map((o) => (
                  <li key={o.partnerId} className="card flex items-center justify-between p-3 text-base">
                    <span>
                      {o.partnerName}{' '}
                      {o.verified && (
                        <Badge tone="verified" icon>
                          {t('trust.verified')}
                        </Badge>
                      )}
                    </span>
                    <strong>{formatMoney(o.pricePerBox, l)}</strong>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <Section title={t('product.reviews')}>
            {reviews.items.length === 0 ? (
              <p className="text-text-muted">{t('product.noReviews')}</p>
            ) : (
              <ul className="space-y-3">
                {reviews.items.map((r) => (
                  <li key={r.id} className="card p-4">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold">{r.author}</p>
                      <Stars value={r.rating} />
                    </div>
                    <p className="mt-1 text-base">{tx(r.body, l)}</p>
                    <p className="mt-1 text-xs text-text-muted">{formatDate(r.at, l)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <BuyBox d={d} />
          <p className="mt-3 text-sm text-text-muted">
            {t('product.soldBy')}{' '}
            <Link className="font-semibold text-primary-on-tint" href={`/dealers/${d.partner.slug}`}>
              {d.partner.name}
            </Link>
          </p>
        </aside>
      </div>
      {d.related.length > 0 && (
        <Section title={t('product.related')}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {d.related.slice(0, 4).map((r) => (
              <ProductCard key={r.id} p={r} />
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
