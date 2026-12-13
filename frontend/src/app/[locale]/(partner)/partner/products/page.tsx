'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { partnerService } from '@/services/partner';
import { isReal } from '@/services/real/config';
import { LiveListings } from '@/components/partner/live-listings';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, DataTable } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function PartnerProducts() {
  // Live backend: dealers manage their listings (edit price/availability, delete) instead of mock drafts.
  return isReal('partner-listings') ? <LiveListings /> : <MockPartnerProducts />;
}

function MockPartnerProducts() {
  const t = useTranslations();
  const f = useFormat();
  const [status, setStatus] = React.useState('all');
  const q = useQuery({
    queryKey: ['partner-products', status],
    queryFn: () => partnerService.products(status === 'all' ? undefined : status),
  });
  return (
    <div>
      <PageHeader
        title={t('ws.products')}
        subtitle={t('partner.productsSub')}
        actions={
          <Button asChild>
            <Link href="/partner/products/new">
              <Plus />
              {t('partner.addProduct')}
            </Link>
          </Button>
        }
      />
      <Tabs value={status} onValueChange={setStatus} className="mb-4">
        <TabsList className="overflow-x-auto">
          {[
            'all',
            'published',
            'draft',
            'submitted',
            'in_review',
            'needs_changes',
            'rejected',
            'unpublished',
          ].map((s) => (
            <TabsTrigger key={s} value={s}>
              {s === 'all' ? t('market.all') : t(`status.${s}` as 'status.draft')}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Query
        q={q}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyState
            title={t('partner.noProducts')}
            action={
              <Button asChild>
                <Link href="/partner/products/new">{t('partner.addProduct')}</Link>
              </Button>
            }
          />
        }
      >
        {(d) => (
          <DataTable
            rows={d.items}
            rowKey={(r) => r.id}
            caption={t('ws.products')}
            columns={[
              {
                key: 'name',
                header: t('partner.product'),
                cell: (r) => (
                  <Link className="font-semibold text-primary" href={`/partner/products/${r.id}`}>
                    {f.tx(r.name)}
                  </Link>
                ),
              },
              { key: 'sku', header: 'SKU', cell: (r) => r.variants[0].sku, mobileHidden: true },
              { key: 'price', header: t('compare.price'), cell: (r) => f.money(r.variants[0].pricePerBox) },
              { key: 'stock', header: t('partner.stock'), cell: (r) => f.num(r.stock) },
              {
                key: 'missing',
                header: t('partner.specs'),
                cell: (r) =>
                  r.missing.length ? (
                    <span className="text-warning-fg">
                      {t('partner.missingN', { n: f.num(r.missing.length) })}
                    </span>
                  ) : (
                    <span className="text-success-fg">{t('partner.complete')}</span>
                  ),
                mobileHidden: true,
              },
              { key: 's', header: t('common.status'), cell: (r) => <StatusChip status={r.status} /> },
            ]}
          />
        )}
      </Query>
    </div>
  );
}
