'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { adminService } from '@/services/admin';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, DataTable } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function Moderation() {
  const t = useTranslations();
  const f = useFormat();
  const [status, setStatus] = React.useState('open');
  const q = useQuery({
    queryKey: ['admin-moderation', status],
    queryFn: () => adminService.moderation(status === 'open' ? undefined : status),
  });
  return (
    <div>
      <PageHeader title={t('ws.moderation')} subtitle={t('admin.moderationSub')} />
      <Tabs value={status} onValueChange={setStatus} className="mb-4">
        <TabsList>
          {['open', 'published', 'needs_changes', 'rejected'].map((s) => (
            <TabsTrigger key={s} value={s}>
              {s === 'open' ? t('admin.openQueue') : t(`status.${s}` as 'status.published')}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Query q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('admin.queueEmpty')} />}>
        {(d) => (
          <DataTable
            rows={d.items}
            rowKey={(r) => r.id}
            caption={t('ws.moderation')}
            columns={[
              {
                key: 'p',
                header: t('partner.product'),
                cell: (r) => (
                  <Link className="font-semibold text-primary" href={`/admin/moderation/${r.id}`}>
                    {f.tx(r.productName)}
                  </Link>
                ),
              },
              { key: 'pa', header: t('order.seller'), cell: (r) => r.partnerName },
              {
                key: 'm',
                header: t('partner.specs'),
                cell: (r) =>
                  r.missingSpecs.length ? (
                    <span className="text-warning-fg">
                      {t('partner.missingN', { n: f.num(r.missingSpecs.length) })}
                    </span>
                  ) : (
                    <span className="text-success-fg">{t('partner.complete')}</span>
                  ),
              },
              {
                key: 'at',
                header: t('admin.submitted'),
                cell: (r) => f.date(r.submittedAt),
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
