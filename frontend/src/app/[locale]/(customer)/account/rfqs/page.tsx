'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { rfqService } from '@/services/commerce';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, DataTable } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { districtName } from '@/lib/geo';

export default function MyRfqs() {
  const t = useTranslations();
  const f = useFormat();
  const [status, setStatus] = React.useState('all');
  const q = useQuery({
    queryKey: ['my-rfqs', status],
    queryFn: () => rfqService.mine(status === 'all' ? undefined : status),
  });
  return (
    <div>
      <PageHeader
        title={t('rfq.mineTitle')}
        subtitle={t('rfq.mineSub')}
        actions={
          <Button asChild>
            <Link href="/rfq/new">{t('account.newRfq')}</Link>
          </Button>
        }
      />
      <Tabs value={status} onValueChange={setStatus} className="mb-4">
        <TabsList>
          {['all', 'open', 'quoted', 'accepted', 'closed'].map((s) => (
            <TabsTrigger key={s} value={s}>
              {s === 'all' ? t('market.all') : t(`status.${s}` as 'status.open')}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Query
        q={q}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState title={t('rfq.empty')} body={t('rfq.emptyBody')} />}
      >
        {(d) => (
          <DataTable
            rows={d.items}
            rowKey={(r) => r.id}
            caption={t('rfq.mineTitle')}
            columns={[
              {
                key: 'code',
                header: t('rfq.code'),
                cell: (r) => (
                  <Link className="font-semibold text-primary" href={`/account/rfqs/${r.id}/quotations`}>
                    #{r.code}
                  </Link>
                ),
              },
              { key: 'title', header: t('rfq.titleCol'), cell: (r) => r.title },
              {
                key: 'qty',
                header: t('rfq.quantity'),
                cell: (r) => `${f.num(r.quantity)} ${t(`units.${r.unit}`)}`,
              },
              {
                key: 'loc',
                header: t('rfq.location'),
                cell: (r) => `${r.area}, ${districtName(r.district, f.locale)}`,
                mobileHidden: true,
              },
              { key: 'q', header: t('rfq.quotations'), cell: (r) => f.num(r.quotationCount) },
              { key: 'date', header: t('rfq.created'), cell: (r) => f.date(r.createdAt), mobileHidden: true },
              { key: 's', header: t('common.status'), cell: (r) => <StatusChip status={r.status} /> },
            ]}
          />
        )}
      </Query>
    </div>
  );
}
