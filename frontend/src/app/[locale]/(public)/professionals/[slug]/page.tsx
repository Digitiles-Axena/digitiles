import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { directoryService } from '@/services/catalog';
import { PageHeader, Section, Stars } from '@/components/domain/blocks';
import { TileSwatch } from '@/components/domain/tile-swatch';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { districtName } from '@/lib/geo';
import { formatDate, formatMoney, formatNumber, type AppLocale } from '@/domain/format';
import { tx } from '@/lib/utils';

const load = (slug: string) => directoryService.professional(slug).catch(() => null);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const d = await load(slug);
  return d
    ? { title: d.professional.name, description: tx(d.professional.bio, locale).slice(0, 160) }
    : { title: 'Not found', robots: { index: false } };
}

export default async function ProPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const l = locale as AppLocale;
  const t = await getTranslations();
  const d = await load(slug);
  if (!d) notFound();
  const p = d.professional;
  return (
    <div className="container pb-20 pt-6">
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {p.name}
            <Badge tone="verified" icon>
              {t('trust.verified')}
            </Badge>
          </span>
        }
        subtitle={`${t(`profession.${p.profession}`)} • ${t('pro.years', { n: formatNumber(p.years, l) })} • ${p.serviceAreas.map((x) => districtName(x, l)).join(', ')}`}
        crumbs={[
          { label: t('nav.home'), href: '/' },
          { label: t('pro.directoryTitle'), href: '/professionals' },
          { label: p.name },
        ]}
        actions={
          <Button asChild size="lg">
            <Link href={`/professionals/${p.slug}/book`}>{t('pro.book')}</Link>
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <p className="text-base leading-relaxed">{tx(p.bio, l)}</p>
          <div className="flex flex-wrap gap-2">
            {p.skills.map((s) => (
              <Badge key={s} tone="neutral">
                {s}
              </Badge>
            ))}
          </div>
          <Section title={t('pro.services')} className="mt-0">
            <ul className="grid gap-3 md:grid-cols-2">
              {p.services
                .filter((s) => s.active)
                .map((s) => (
                  <li key={s.id} className="card p-4">
                    <p className="font-semibold">{tx(s.title, l)}</p>
                    <p className="mt-1 text-sm text-text-muted">{tx(s.description, l)}</p>
                    <p className="mt-2 text-base">
                      {t('pro.priceUnit', {
                        amount: formatMoney(s.priceFrom, l),
                        unit: t(`units.${s.unit}`),
                      })}
                    </p>
                  </li>
                ))}
            </ul>
          </Section>
          <Section title={t('pro.portfolio')}>
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {p.portfolio.map((x) => (
                <li key={x.id} className="card overflow-hidden">
                  <div className="h-28">
                    <TileSwatch swatch={x.swatch} seed={x.id} />
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-semibold">{tx(x.title, l)}</p>
                    <p className="text-xs text-text-muted">
                      {x.location} • {formatNumber(x.year, l, { useGrouping: false })}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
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
        <aside className="card h-fit space-y-2 p-4">
          <Stars value={p.rating} count={p.reviewCount} />
          <p>{t('pro.rateFrom', { amount: formatMoney(p.rateFrom, l) })}</p>
          <p className="text-sm text-text-muted">
            {t('pro.availability')}: {p.availability.map((d) => t(`days.${d}` as 'days.0')).join(', ')}
          </p>
          <p className="text-sm text-text-muted">{t('pro.contactPolicy')}</p>
          <Button asChild block>
            <Link href={`/professionals/${p.slug}/book`}>{t('pro.book')}</Link>
          </Button>
        </aside>
      </div>
    </div>
  );
}
