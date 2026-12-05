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
    <div className="space-y-4">
      <PageHeader
        title={t('ws.reports')}
        actions={
          <Button variant="secondary" onClick={csv} disabled={!q.data}>
            <Download />
            {t('admin.exportCsv')}
          </Button>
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
          const max = Math.max(1, ...d.points.map((p) => p.rfqs));
          return (
            <>
              <section className="card p-5">
                <h2 className="mb-3 text-lg">{t('admin.rfqTrend')}</h2>
                <div className="flex h-40 items-end gap-1" role="img" aria-label={t('admin.rfqTrend')}>
                  {d.points.map((p) => (
                    <div
                      key={p.label}
                      className="flex-1 rounded-t bg-primary"
                      style={{ height: `${(p.rfqs / max) * 100}%` }}
                      title={`${p.label}: ${p.rfqs}`}
                    />
                  ))}
                </div>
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
                    cell: (r) => `${f.num(Math.round(r.responseRate * 100))}%`,
                  },
                ]}
              />
            </>
          );
        }}
      </Query>
    </div>
  );
}
