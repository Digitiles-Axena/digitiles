'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { partnerService } from '@/services/partner';
import { demandRow, DEFAULT_THRESHOLDS, MIN_COHORT } from '@/domain/demand';
import { useFormat } from '@/hooks/use-format';
import { PageHeader, DataTable, Sparkline } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';

export default function DemandPage() {
  const t = useTranslations();
  const f = useFormat();
  const q = useQuery({ queryKey: ['partner-demand'], queryFn: partnerService.demand });
  const [target, setTarget] = React.useState(30);
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('ws.demand')}
        subtitle={t('partner.demand.sub')}
        crumbs={[{ label: t('ws.analytics'), href: '/partner/analytics' }, { label: t('ws.demand') }]}
      />
      <section className="card space-y-2 p-5 text-sm" aria-labelledby="formulas">
        <h2 id="formulas" className="text-md font-bold">
          {t('partner.demand.formulas')}
        </h2>
        <ul className="list-disc space-y-1 pl-5 font-mono text-xs">
          <li>velocity₃₀ = Σ(sold, last 30 days) ÷ 30</li>
          <li>velocity₉₀ = Σ(sold, last 90 days) ÷ 90</li>
          <li>days_of_cover = stock ÷ max(velocity₃₀, ε)</li>
          <li>
            risk = high if cover &lt; lead × {DEFAULT_THRESHOLDS.high}; medium if cover &lt; lead ×{' '}
            {DEFAULT_THRESHOLDS.medium}; else low
          </li>
          <li>reorder = max(0, ⌈velocity₃₀ × (lead + target_cover)⌉ − stock)</li>
        </ul>
        <p className="text-text-muted">{t('partner.demand.privacy', { n: f.num(MIN_COHORT) })}</p>
        <div className="flex items-center gap-2 pt-2">
          <Label htmlFor="tc">{t('partner.demand.target')}</Label>
          <Input
            id="tc"
            type="number"
            min={7}
            max={120}
            className="w-24"
            value={target}
            onChange={(e) => setTarget(Math.max(1, Number(e.target.value) || 30))}
          />
        </div>
      </section>
      <Query
        q={q}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState title={t('partner.demand.empty')} />}
      >
        {(d) => (
          <DataTable
            rows={d.items.map((x) => ({ ...x, r: demandRow(x, target) }))}
            rowKey={(x) => x.variantId}
            caption={t('ws.demand')}
            columns={[
              {
                key: 'sku',
                header: 'SKU',
                cell: (x) => (
                  <span>
                    <span className="font-semibold">{x.sku}</span>
                    <span className="block text-xs text-text-muted">{x.name}</span>
                  </span>
                ),
              },
              {
                key: 'trend',
                header: t('partner.demand.trend'),
                cell: (x) => (
                  <Sparkline
                    data={x.daily.slice(-30)}
                    className="h-8 w-28"
                    label={t('partner.demand.trendAlt', { sku: x.sku })}
                  />
                ),
                mobileHidden: true,
              },
              { key: 'v30', header: 'v₃₀', cell: (x) => f.num(x.r.v30, { maximumFractionDigits: 2 }) },
              {
                key: 'v90',
                header: 'v₉₀',
                cell: (x) => f.num(x.r.v90, { maximumFractionDigits: 2 }),
                mobileHidden: true,
              },
              { key: 'stock', header: t('partner.stock'), cell: (x) => f.num(x.stockBoxes) },
              {
                key: 'cover',
                header: t('partner.demand.cover'),
                cell: (x) =>
                  Number.isFinite(x.r.cover)
                    ? t('partner.demand.days', { n: f.num(Math.round(x.r.cover)) })
                    : '∞',
              },
              {
                key: 'risk',
                header: t('partner.demand.risk'),
                cell: (x) => (
                  <Badge
                    tone={x.r.risk === 'high' ? 'rejected' : x.r.risk === 'medium' ? 'pending' : 'verified'}
                  >
                    {t(`partner.demand.riskLevel.${x.r.risk}`)}
                  </Badge>
                ),
              },
              { key: 'reorder', header: t('partner.demand.reorder'), cell: (x) => f.num(x.r.reorder) },
            ]}
          />
        )}
      </Query>
    </div>
  );
}
