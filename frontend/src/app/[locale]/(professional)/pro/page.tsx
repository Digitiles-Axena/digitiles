'use client';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { proService } from '@/services/professional';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, StatCard, DataTable } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { districtName } from '@/lib/geo';

export default function ProHome() {
  const t = useTranslations();
  const f = useFormat();
  const me = useQuery({ queryKey: ['pro-me'], queryFn: proService.me });
  const stats = useQuery({ queryKey: ['pro-stats'], queryFn: proService.stats });
  const req = useQuery({
    queryKey: ['pro-requests', 'requested'],
    queryFn: () => proService.requests('requested'),
  });
  const s = stats.data;
  return (
    <div className="space-y-6">
      <PageHeader title={me.data?.professional?.name ?? t('ws.overview')} subtitle={t('pro.dashSub')} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          value={s ? f.num(s.newRequests) : '—'}
          label={t('pro.stats.requests')}
          href="/pro/requests"
        />
        <StatCard
          value={s ? f.num(s.upcomingBookings) : '—'}
          label={t('pro.stats.upcoming')}
          tone="success"
          href="/pro/requests"
        />
        <StatCard
          value={s ? f.num(s.activeProjects) : '—'}
          label={t('pro.stats.projects')}
          tone="text"
          href="/pro/projects"
        />
        <StatCard
          value={s ? `★ ${f.num(s.rating)}` : '—'}
          label={t('pro.stats.rating')}
          tone="text"
          href="/pro/reviews"
        />
      </div>
      <section>
        <h2 className="mb-3 text-lg">{t('pro.newRequests')}</h2>
        <Query
          q={req}
          isEmpty={(d) => d.items.length === 0}
          empty={<EmptyState title={t('pro.noRequests')} />}
        >
          {(d) => (
            <DataTable
              rows={d.items}
              rowKey={(r) => r.id}
              caption={t('pro.newRequests')}
              columns={[
                {
                  key: 'code',
                  header: t('booking.code'),
                  cell: (r) => (
                    <Link className="font-semibold text-primary" href="/pro/requests">
                      #{r.code}
                    </Link>
                  ),
                },
                { key: 'svc', header: t('booking.service'), cell: (r) => f.tx(r.serviceTitle) },
                {
                  key: 'date',
                  header: t('booking.date'),
                  cell: (r) => `${f.date(r.date)} • ${t(`slot.${r.slot}`)}`,
                },
                {
                  key: 'loc',
                  header: t('rfq.location'),
                  cell: (r) => `${r.area}, ${districtName(r.district, f.locale)}`,
                  mobileHidden: true,
                },
                { key: 's', header: t('common.status'), cell: (r) => <StatusChip status={r.status} /> },
              ]}
            />
          )}
        </Query>
      </section>
    </div>
  );
}
