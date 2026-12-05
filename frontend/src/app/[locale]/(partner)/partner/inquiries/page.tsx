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

export default function Inquiries() {
  const t = useTranslations();
  const f = useFormat();
  const [tab, setTab] = React.useState('all');
  const q = useQuery({
    queryKey: ['partner-inquiries', tab],
    queryFn: () => partnerService.inquiries(tab === 'all' ? undefined : tab),
  });
  return (
    <div>
      <PageHeader title={t('ws.inquiries')} subtitle={t('partner.inquiriesSub')} />
      <Tabs value={tab} onValueChange={setTab} className="mb-4">
        <TabsList>
          {['all', 'new', 'review', 'quoted'].map((s) => (
            <TabsTrigger key={s} value={s}>
              {s === 'all' ? t('market.all') : t(`status.${s}` as 'status.new')}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Query
        q={q}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState title={t('partner.inboxEmpty')} />}
      >
        {(d) => (
          <DataTable
            rows={d.items}
            rowKey={(r) => r.id}
            caption={t('ws.inquiries')}
            columns={[
              {
                key: 'code',
                header: t('rfq.code'),
                cell: (r) => (
                  <Link className="font-semibold text-primary" href={`/partner/inquiries/${r.id}`}>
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
              { key: 'need', header: t('rfq.neededBy'), cell: (r) => f.date(r.neededBy) },
              { key: 's', header: t('common.status'), cell: (r) => <StatusChip status={r.inbox} /> },
            ]}
          />
        )}
      </Query>
    </div>
  );
}
