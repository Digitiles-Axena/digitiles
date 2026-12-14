'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { adminService } from '@/services/admin';
import { useFormat } from '@/hooks/use-format';
import { PageHeader, DataTable } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BarChart, DataSourceBadge, PermissionGate } from '@/components/admin/admin-ui';
import { toCsv } from '@/lib/csv';

export default function Reports() {
  const t = useTranslations();
  const f = useFormat();
  const [period, setPeriod] = React.useState('30d');
  const q = useQuery({ queryKey: ['admin-reports', period], queryFn: () => adminService.reports(period) });
  const csv = () => {
    if (!q.data) return;
    const rows = [
      ['label', 'visits', 'rfqs', 'orders', 'responseRate'],
      ...q.data.points.map((p) => [p.label, p.visits, p.rfqs, p.orders, p.responseRate]),
    ];
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `digitiles-report-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <PermissionGate perm="reports.read">
    <div className="space-y-4">
      <PageHeader
        title={t('ws.reports')}
        actions={
          <span className="flex flex-wrap items-center gap-2">
            <DataSourceBadge />
            <Button variant="secondary" onClick={csv} disabled={!q.data}>
              <Download />
              {t('admin.exportCsv')}
            </Button>
          </span>
        }
      />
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
          return (
            <>
              <section className="card p-5">
                <h2 className="mb-3 text-lg">{t('admin.rfqTrend')}</h2>
                <BarChart
                  label={t('admin.rfqTrend')}
                  format={(n) => f.num(n)}
                  points={d.points.map((p) => ({ label: p.label, value: p.rfqs, value2: p.orders }))}
                />
              </section>
              <DataTable
                rows={d.points}
                rowKey={(r) => r.label}
                caption={t('ws.reports')}
                columns={[
                  { key: 'l', header: t('admin.periodCol'), cell: (r) => r.label },
                  { key: 'v', header: t('admin.visits'), cell: (r) => f.num(r.visits) },
                  { key: 'r', header: t('admin.rfqs'), cell: (r) => f.num(r.rfqs) },
                  { key: 'o', header: t('admin.orders'), cell: (r) => f.num(r.orders) },
                  {
                    key: 'rr',
                    header: t('admin.responseRate'),
                    cell: (r) => `${f.num(Math.round((r.responseRate > 1 ? r.responseRate : r.responseRate * 100) * 10) / 10)}%`,
                  },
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
