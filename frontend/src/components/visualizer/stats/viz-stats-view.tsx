'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import type { PartnerVizStats, StatsRange, VizStats, VizStatsProduct } from '@/contracts';
import { useFormat } from '@/hooks/use-format';
import { visualizerService } from '@/services/visualizer';
import { DataTable, StatCard } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

const PERIODS = [7, 30, 90] as const;
type Period = (typeof PERIODS)[number];

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The last `days` days, today included, as the stats endpoints take them. */
export function lastDays(days: number, today = new Date()): StatsRange {
  const from = new Date(today);
  from.setDate(from.getDate() - (days - 1));
  return { from: ymd(from), to: ymd(today) };
}

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

function Products({ rows, share }: { rows: VizStatsProduct[]; share: boolean }) {
  const t = useTranslations();
  const f = useFormat();
  if (rows.length === 0) return <p className="text-sm text-text-muted">{t('vizStats.noProducts')}</p>;
  return (
    <DataTable
      rows={rows}
      rowKey={(r) => r.productId}
      caption={t('vizStats.productsTitle')}
      columns={[
        {
          key: 'n',
          header: t('vizStats.product'),
          cell: (r) => (
            <span>
              {r.name ?? t('vizStats.unknownProduct', { id: r.productId })}
              {r.brand && <span className="block text-xs text-text-muted">{r.brand}</span>}
            </span>
          ),
        },
        { key: 't', header: t('vizStats.tried'), cell: (r) => f.num(r.try) },
        { key: 's', header: t('vizStats.saved'), cell: (r) => f.num(r.save) },
        ...(share
          ? [{ key: 'sh', header: t('vizStats.shared'), cell: (r: VizStatsProduct) => f.num(r.share ?? 0) }]
          : []),
        { key: 'q', header: t('vizStats.quoted'), cell: (r) => f.num(r.rfq) },
        { key: 'c', header: t('vizStats.carted'), cell: (r) => f.num(r.cart) },
      ]}
    />
  );
}

/** Visualizer activity: the platform (admin) or the partner's own products. Counts only, never customers. */
export function VizStatsView({ scope }: { scope: 'admin' | 'partner' }) {
  const t = useTranslations();
  const f = useFormat();
  const [period, setPeriod] = React.useState<Period>(30);
  const range = lastDays(period);
  const q = useQuery<VizStats | PartnerVizStats>({
    queryKey: ['viz-stats', scope, range.from, range.to],
    queryFn: () =>
      scope === 'admin' ? visualizerService.adminStats(range) : visualizerService.partnerStats(range),
  });
  return (
    <div className="space-y-4" data-testid="viz-stats">
      <Tabs value={String(period)} onValueChange={(v) => setPeriod(Number(v) as Period)}>
        <TabsList aria-label={t('vizStats.period')}>
          {PERIODS.map((p) => (
            <TabsTrigger key={p} value={String(p)}>
              {t('vizStats.lastDays', { n: f.num(p) })}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Query q={q}>
        {(d) => {
          const admin = 'sessions' in d ? d : null;
          return (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard
                  value={f.num(d.totals.try)}
                  label={t('vizStats.tried')}
                  hint={t('vizStats.triedHint')}
                />
                <StatCard value={f.num(d.totals.save)} label={t('vizStats.saved')} tone="text" />
                <StatCard value={f.num(d.totals.rfq)} label={t('vizStats.quoted')} tone="success" />
                <StatCard value={f.num(d.totals.cart)} label={t('vizStats.carted')} tone="success" />
              </div>
              {admin && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <StatCard value={f.num(admin.sessions)} label={t('vizStats.sessions')} tone="text" />
                  <StatCard
                    value={`${f.num(pct(admin.convertingSessions, admin.sessions))}%`}
                    label={t('vizStats.conversion')}
                    hint={t('vizStats.conversionHint', { n: f.num(admin.convertingSessions) })}
                    tone="success"
                  />
                  <StatCard value={f.num(admin.totals.share)} label={t('vizStats.shared')} tone="text" />
                  <StatCard
                    value={f.num(admin.catalogue.readyProducts)}
                    label={t('vizStats.ready')}
                    hint={t('vizStats.pending', { n: f.num(admin.catalogue.pendingAssets) })}
                    href="/admin/visualizer-assets"
                    tone="text"
                  />
                </div>
              )}
              {!admin && 'listedProducts' in d && (
                <p className="text-sm text-text-muted">
                  {t('vizStats.partnerScope', { n: f.num(d.listedProducts) })}
                </p>
              )}
              <section>
                <h2 className="mb-3 text-lg">{t('vizStats.productsTitle')}</h2>
                <Products rows={d.products} share={!!admin} />
              </section>
              <p className="text-xs text-text-muted">{t('vizStats.privacy')}</p>
            </div>
          );
        }}
      </Query>
    </div>
  );
}
