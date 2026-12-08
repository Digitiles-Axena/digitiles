'use client';
import { Suspense } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useQueries } from '@tanstack/react-query';
import { catalogService } from '@/services/catalog';
import { useFormat } from '@/hooks/use-format';
import { PageHeader } from '@/components/domain/blocks';
import { EmptyState, ListSkeleton } from '@/components/domain/states';
import { TileSwatch } from '@/components/domain/tile-swatch';
import { productPhoto } from '@/lib/product-photos';
import { Button } from '@/components/ui/button';
import { finishLabel } from '@/lib/geo';
import { Link } from '@/i18n/navigation';

function Compare() {
  const t = useTranslations();
  const f = useFormat();
  const ids = (useSearchParams().get('ids') ?? '').split(',').filter(Boolean).slice(0, 4);
  const all = useQueries({
    queries: [
      { queryKey: ['products', { pageSize: 50 }], queryFn: () => catalogService.products({ pageSize: 50 }) },
    ],
  });
  const cards = all[0].data?.items.filter((p) => ids.includes(p.id)) ?? [];
  const details = useQueries({
    queries: cards.map((c) => ({
      queryKey: ['product', c.slug],
      queryFn: () => catalogService.product(c.slug),
    })),
  });
  if (ids.length < 2)
    return (
      <EmptyState
        title={t('compare.empty')}
        body={t('compare.emptyBody')}
        action={
          <Button asChild>
            <Link href="/marketplace">{t('nav.marketplace')}</Link>
          </Button>
        }
      />
    );
  if (all[0].isLoading || details.some((d) => d.isLoading)) return <ListSkeleton />;
  const rows: [string, (i: number) => React.ReactNode][] = [
    [t('compare.price'), (i) => f.money(cards[i].pricePerBox)],
    [t('product.spec.size'), (i) => f.digits(cards[i].size)],
    [t('compare.brand'), (i) => cards[i].brand],
    [t('product.spec.coverage'), (i) => `${f.num(cards[i].coveragePerBoxSqft)} ${t('units.sqft')}`],
    [
      t('product.spec.finish'),
      (i) => {
        const v = details[i].data?.product.variants[0];
        return v ? finishLabel(t, v.finish) : '—';
      },
    ],
    [t('product.spec.water'), (i) => details[i].data?.product.specs.waterAbsorption ?? '—'],
    [t('product.spec.pei'), (i) => details[i].data?.product.specs.pei ?? '—'],
    [t('product.spec.slip'), (i) => details[i].data?.product.specs.slipResistance ?? '—'],
    [t('product.spec.origin'), (i) => details[i].data?.product.specs.origin ?? '—'],
    [t('compare.stock'), (i) => (cards[i].inStock ? t('compare.inStock') : t('compare.outOfStock'))],
    [t('compare.seller'), (i) => cards[i].sellerName],
  ];
  return (
    <div className="overflow-x-auto rounded-card border border-border bg-card">
      <table className="w-full min-w-[640px] text-left text-base">
        <caption className="sr-only">{t('compare.title')}</caption>
        <thead>
          <tr>
            <th className="w-40 p-3" scope="col">
              <span className="sr-only">{t('compare.attribute')}</span>
            </th>
            {cards.map((c) => (
              <th key={c.id} scope="col" className="p-3 align-top">
                <div className="h-24 overflow-hidden rounded-ctl">
                  {productPhoto(c.id) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={productPhoto(c.id)!} alt="" className="size-full object-cover" />
                  ) : (
                    <TileSwatch swatch={c.swatch} seed={c.id} />
                  )}
                </div>
                <Link href={`/marketplace/${c.slug}`} className="mt-2 block font-semibold hover:text-primary">
                  {f.tx(c.name)}
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, cell]) => (
            <tr key={label} className="border-t border-border">
              <th scope="row" className="p-3 text-sm font-semibold text-text-muted">
                {label}
              </th>
              {cards.map((c, i) => (
                <td key={c.id} className="p-3">
                  {cell(i)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ComparePage() {
  const t = useTranslations();
  return (
    <div className="container pb-20 pt-6">
      <PageHeader
        title={t('compare.title')}
        subtitle={t('compare.subtitle')}
        crumbs={[
          { label: t('nav.home'), href: '/' },
          { label: t('nav.marketplace'), href: '/marketplace' },
          { label: t('compare.title') },
        ]}
      />
      <Suspense fallback={<ListSkeleton />}>
        <Compare />
      </Suspense>
    </div>
  );
}
