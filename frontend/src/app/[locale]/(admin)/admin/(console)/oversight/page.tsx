'use client';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { adminService } from '@/services/admin';
import { useFormat } from '@/hooks/use-format';
import { PageHeader, DataTable } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { districtName } from '@/lib/geo';

export default function Oversight() {
  const t = useTranslations();
  const f = useFormat();
  const rfqs = useQuery({ queryKey: ['admin-rfqs'], queryFn: adminService.rfqs });
  const orders = useQuery({ queryKey: ['admin-orders'], queryFn: () => adminService.orders() });
  return (
    <div>
      <PageHeader title={t('ws.oversight')} subtitle={t('admin.oversightSub')} />
      <Tabs defaultValue="rfqs">
        <TabsList>
          <TabsTrigger hasPanel value="rfqs">
            {t('admin.rfqs')}
          </TabsTrigger>
          <TabsTrigger hasPanel value="orders">
            {t('admin.orders')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="rfqs">
          <Query q={rfqs}>
            {(d) => (
              <DataTable
                rows={d.items}
                rowKey={(r) => r.id}
                caption={t('admin.rfqs')}
                columns={[
                  { key: 'c', header: t('rfq.code'), cell: (r) => `#${r.code}` },
                  { key: 't', header: t('rfq.titleCol'), cell: (r) => r.title },
                  {
                    key: 'cu',
                    header: t('partner.customer'),
                    cell: (r) => r.customerName,
                    mobileHidden: true,
                  },
                  {
                    key: 'l',
                    header: t('rfq.location'),
                    cell: (r) => districtName(r.district, f.locale),
                    mobileHidden: true,
                  },
                  { key: 'rt', header: t('admin.routed'), cell: (r) => f.num(r.routedPartnerIds.length) },
                  { key: 'q', header: t('rfq.quotations'), cell: (r) => f.num(r.quotations) },
                  { key: 's', header: t('common.status'), cell: (r) => <StatusChip status={r.status} /> },
                ]}
              />
            )}
          </Query>
        </TabsContent>
        <TabsContent value="orders">
          <Query q={orders}>
            {(d) => (
              <DataTable
                rows={d.items}
                rowKey={(r) => r.id}
                caption={t('admin.orders')}
                columns={[
                  { key: 'c', header: t('order.code'), cell: (r) => `#${r.code}` },
                  { key: 'cu', header: t('partner.customer'), cell: (r) => r.customerName },
                  { key: 'p', header: t('order.seller'), cell: (r) => r.partnerName, mobileHidden: true },
                  { key: 't', header: t('order.total'), cell: (r) => f.money(r.totals.total) },
                  {
                    key: 'i',
                    header: t('admin.issue'),
                    cell: (r) => (r.issue ? t(`issue.${r.issue.kind}`) : '—'),
                    mobileHidden: true,
                  },
                  { key: 's', header: t('common.status'), cell: (r) => <StatusChip status={r.status} /> },
                ]}
              />
            )}
          </Query>
        </TabsContent>
      </Tabs>
    </div>
  );
}
