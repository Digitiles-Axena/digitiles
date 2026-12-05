'use client';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { partnerService } from '@/services/partner';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, StatCard, DataTable } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { Button } from '@/components/ui/button';

export default function Analytics() {
  const t = useTranslations();
  const f = useFormat();
  const q = useQuery({ queryKey: ['partner-analytics'], queryFn: partnerService.analytics });
  return (
    <Query q={q}>
      {(d) => {
        const max = Math.max(1, ...d.monthly.map((m) => Math.max(m.orders, m.rfqs)));
        return (
          <div className="space-y-6">
            <PageHeader
              title={t('ws.analytics')}
              subtitle={t('partner.analyticsSub')}
              actions={
                <Button asChild variant="secondary">
                  <Link href="/partner/analytics/demand">{t('ws.demand')}</Link>
                </Button>
              }
            />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard value={f.money(d.revenue)} label={t('partner.an.revenue')} />
              <StatCard value={f.num(d.orders)} label={t('partner.an.orders')} tone="text" />
              <StatCard
                value={`${f.num(Math.round(d.quoteRate * 100))}%`}
                label={t('partner.an.quoteRate')}
                tone="success"
                hint={t('partner.an.quoteRateHint')}
              />
              <StatCard
                value={`${f.num(Math.round(d.winRate * 100))}%`}
                label={t('partner.an.winRate')}
                tone="text"
                hint={t('partner.an.winRateHint')}
              />
            </div>
            <section className="card p-5">
              <h2 className="mb-4 text-lg">{t('partner.an.monthly')}</h2>
              <figure>
                <div className="flex h-48 items-end gap-3" role="img" aria-label={t('partner.an.monthlyAlt')}>
                  {d.monthly.map((m) => (
                    <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
                      <div className="flex h-40 w-full items-end justify-center gap-1">
                        <div
                          className="w-1/3 rounded-t bg-primary"
                          style={{ height: `${(m.rfqs / max) * 100}%` }}
                          title={`${t('partner.an.rfqs')}: ${m.rfqs}`}
                        />
                        <div
                          className="w-1/3 rounded-t bg-success"
                          style={{ height: `${(m.orders / max) * 100}%` }}
                          title={`${t('partner.an.orders')}: ${m.orders}`}
                        />
                      </div>
                      <span className="text-xs text-text-muted">
                        {f.date(new Date(new Date().getFullYear(), m.month, 1).toISOString(), {
                          month: 'short',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
                <figcaption className="mt-3 flex gap-4 text-sm">
                  <span className="flex items-center gap-1">
                    <span className="size-3 rounded-sm bg-primary" aria-hidden />
                    {t('partner.an.rfqs')}
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="size-3 rounded-sm bg-success" aria-hidden />
                    {t('partner.an.orders')}
                  </span>
                </figcaption>
              </figure>
            </section>
            <section>
              <h2 className="mb-3 text-lg">{t('partner.an.top')}</h2>
              <DataTable
                rows={d.topProducts}
                rowKey={(r) => r.id}
                caption={t('partner.an.top')}
                columns={[
                  { key: 'n', header: t('partner.product'), cell: (r) => f.tx(r.name) },
                  { key: 'v', header: t('partner.an.views'), cell: (r) => f.num(r.views) },
                  { key: 'r', header: t('partner.an.rfqs'), cell: (r) => f.num(r.rfqs) },
                  { key: 'o', header: t('partner.an.orders'), cell: (r) => f.num(r.orders) },
                ]}
              />
            </section>
          </div>
        );
      }}
    </Query>
  );
}
