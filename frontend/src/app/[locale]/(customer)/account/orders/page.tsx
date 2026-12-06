'use client';
import { useTranslations } from 'next-intl';
import { useMyOrders } from '@/hooks/use-api';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, DataTable } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Button } from '@/components/ui/button';

export default function MyOrders() {
  const t = useTranslations();
  const f = useFormat();
  const q = useMyOrders();
  return (
    <div>
      <PageHeader title={t('order.mineTitle')} subtitle={t('order.mineSub')} />
      <Query
        q={q}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyState
            title={t('order.empty')}
            action={
              <Button asChild>
                <Link href="/marketplace">{t('nav.marketplace')}</Link>
              </Button>
            }
          />
        }
      >
        {(d) => (
          <DataTable
            rows={d.items}
            rowKey={(r) => r.id}
            caption={t('order.mineTitle')}
            columns={[
              {
                key: 'code',
                header: t('order.code'),
                cell: (r) => (
                  <Link className="font-semibold text-primary" href={`/account/orders/${r.id}`}>
                    #{r.code}
                  </Link>
                ),
              },
              { key: 'seller', header: t('order.seller'), cell: (r) => r.partnerName },
              {
                key: 'items',
                header: t('order.items'),
                cell: (r) => f.num(r.items.reduce((s, i) => s + i.boxes, 0)),
                mobileHidden: true,
              },
              { key: 'total', header: t('order.total'), cell: (r) => f.money(r.totals.total) },
              {
                key: 'date',
                header: t('order.placed'),
                cell: (r) => f.date(r.createdAt),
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
