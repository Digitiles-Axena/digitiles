'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { adminService } from '@/services/admin';
import { useFormat } from '@/hooks/use-format';
import { PageHeader, StatCard, DataTable } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BarChart, DataSourceBadge, PermissionGate, ShareRow, useAdminAccess } from '@/components/admin/admin-ui';

/** Business analysis: traffic → requests → orders funnel, conversion, order value, trend. API numbers only. */
export default function Analytics() {
  const t = useTranslations();
  const f = useFormat();
  const access = useAdminAccess();
  const [period, setPeriod] = React.useState('30d');
  const q = useQuery({ queryKey: ['admin-reports', period], queryFn: () => adminService.reports(period) });
  const orders = useQuery({
    queryKey: ['admin-orders'],
    queryFn: () => adminService.orders(),
    enabled: access.can('orders.read'),
  });
  const pct = (a: number, b: number) => (b ? `${f.num(Math.round((a / b) * 1000) / 10)}%` : '—');
  // API may send responseRate as fraction (0–1) or percent (0–100); normalise instead of guessing.
  const rate = (v: number) => `${f.num(Math.round((v > 1 ? v : v * 100) * 10) / 10)}%`;

  return (
    <PermissionGate perm="reports.read">
      <div className="space-y-5">
        <PageHeader title={t('ws.analytics')} subtitle={t('admin.analyticsSub')} actions={<DataSourceBadge />} />
        <Tabs value={period} onValueChange={setPeriod}>
          <TabsList>
            {['7d', '30d', '90d'].map((p) => (
              <TabsTrigger key={p} value={p}>
                {t(`admin.period.${p}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Query q={q}>
          {(d) => {
            const visits = d.points.reduce((s, p) => s + p.visits, 0);
            const rfqs = d.points.reduce((s, p) => s + p.rfqs, 0);
            const orderCount = d.points.reduce((s, p) => s + p.orders, 0);
            const avgRate = d.points.length
              ? d.points.reduce((s, p) => s + (p.responseRate > 1 ? p.responseRate / 100 : p.responseRate), 0) / d.points.length
              : 0;
            const loaded = orders.data?.items ?? [];
            const orderValue = loaded.reduce((s, o) => s + o.totals.total, 0);
            return (
              <>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <StatCard value={f.num(visits)} label={t('admin.visits')} />
                  <StatCard value={f.num(rfqs)} label={t('admin.rfqs')} tone="text" hint={pct(rfqs, visits)} />
                  <StatCard value={f.num(orderCount)} label={t('admin.orders')} tone="text" hint={pct(orderCount, rfqs)} />
                  <StatCard value={rate(avgRate)} label={t('admin.responseRate')} tone="success" />
                  {orders.data && (
                    <>
                      <StatCard value={f.money(orderValue)} label={t('admin.orderValueLoaded')} hint={t('admin.ordersLoaded', { n: f.num(loaded.length) })} />
                      <StatCard value={loaded.length ? f.money(Math.round(orderValue / loaded.length)) : '—'} label={t('admin.avgOrderValue')} tone="text" />
                    </>
                  )}
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  <section className="card p-5">
                    <h2 className="mb-3 text-lg">{t('admin.rfqTrend')}</h2>
                    <BarChart
                      label={t('admin.rfqTrend')}
                      format={(n) => f.num(n)}
                      points={d.points.map((p) => ({ label: p.label, value: p.rfqs, value2: p.orders }))}
                    />
                    <p className="mt-2 flex flex-wrap gap-4 text-xs text-text-muted">
                      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-primary" aria-hidden />{t('admin.rfqs')}</span>
                      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-navy/70" aria-hidden />{t('admin.orders')}</span>
                    </p>
                  </section>
                  <section className="card space-y-4 p-5">
                    <h2 className="text-lg">{t('admin.funnel')}</h2>
                    <ShareRow label={t('admin.visits')} value={visits} max={visits} display={f.num(visits)} />
                    <ShareRow label={t('admin.rfqs')} value={rfqs} max={visits} display={`${f.num(rfqs)} · ${pct(rfqs, visits)}`} />
                    <ShareRow label={t('admin.orders')} value={orderCount} max={visits} display={`${f.num(orderCount)} · ${pct(orderCount, rfqs)}`} />
                    <p className="text-sm text-text-muted">{t('admin.funnelNote')}</p>
                  </section>
                </div>
                <DataTable
                  rows={d.points}
                  rowKey={(r) => r.label}
                  caption={t('ws.analytics')}
                  columns={[
                    { key: 'l', header: t('admin.periodCol'), cell: (r) => r.label },
                    { key: 'v', header: t('admin.visits'), cell: (r) => f.num(r.visits) },
                    { key: 'r', header: t('admin.rfqs'), cell: (r) => f.num(r.rfqs) },
                    { key: 'o', header: t('admin.orders'), cell: (r) => f.num(r.orders) },
                    { key: 'rr', header: t('admin.responseRate'), cell: (r) => rate(r.responseRate) },
                  ]}
                />
              </>
            );
          }}
        </Query>
      </div>
    </PermissionGate>
  );
}
