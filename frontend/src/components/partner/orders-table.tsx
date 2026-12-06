'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { partnerService } from '@/services/partner';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, DataTable } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { districtName } from '@/lib/geo';

export function PartnerOrders({ mode }: { mode: 'orders' | 'deliveries' }) {
  const t = useTranslations();
  const f = useFormat();
  const tabs =
    mode === 'orders'
      ? ['all', 'placed', 'confirmed', 'preparing', 'in_transit', 'delivered', 'cancelled']
      : ['picked_up', 'in_transit', 'delivered'];
  const [tab, setTab] = React.useState(tabs[0]);
  const q = useQuery({
    queryKey: ['partner-orders', tab],
    queryFn: () => partnerService.orders(tab === 'all' ? undefined : tab),
  });
  return (
    <div>
      <PageHeader title={t(`ws.${mode}`)} subtitle={t(`partner.${mode}Sub`)} />
      <Tabs value={tab} onValueChange={setTab} className="mb-4">
        <TabsList className="overflow-x-auto">
          {tabs.map((s) => (
            <TabsTrigger key={s} value={s}>
              {s === 'all' ? t('market.all') : t(`status.${s}` as 'status.placed')}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Query q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('order.empty')} />}>
        {(d) => (
          <DataTable
            rows={d.items}
            rowKey={(r) => r.id}
            caption={t(`ws.${mode}`)}
            columns={[
              {
                key: 'code',
                header: t('order.code'),
                cell: (r) => (
                  <Link className="font-semibold text-primary" href={`/partner/orders/${r.id}`}>
                    #{r.code}
                  </Link>
                ),
              },
              { key: 'cust', header: t('partner.customer'), cell: (r) => r.customerName },
              {
                key: 'dest',
                header: t('order.address'),
                cell: (r) => `${r.address.area}, ${districtName(r.address.district, f.locale)}`,
                mobileHidden: true,
              },
              { key: 'total', header: t('order.total'), cell: (r) => f.money(r.totals.total) },
              {
                key: 'assignee',
                header: t('partner.assignee'),
                cell: (r) => r.delivery.assignee ?? '—',
                mobileHidden: mode === 'orders',
              },
              { key: 's', header: t('common.status'), cell: (r) => <StatusChip status={r.status} /> },
            ]}
          />
        )}
      </Query>
    </div>
  );
}
