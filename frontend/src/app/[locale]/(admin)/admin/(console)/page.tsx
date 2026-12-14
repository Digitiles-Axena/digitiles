'use client';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { Activity, Database, ShieldAlert, Timer } from 'lucide-react';
import { adminService } from '@/services/admin';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, StatCard } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { Badge } from '@/components/ui/badge';
import { AdminLevelBadge, BarChart, DataSourceBadge, ShareRow, useAdminAccess } from '@/components/admin/admin-ui';

/**
 * Main-admin command centre: full ecosystem + business overview.
 * Sub-admins see only the sections their policy grants (queues they may work,
 * nothing else). All numbers come from the admin API; demo/mock data is labelled.
 */
export default function AdminOverview() {
  const t = useTranslations();
  const f = useFormat();
  const access = useAdminAccess();
  const q = useQuery({ queryKey: ['admin-stats'], queryFn: adminService.stats });
  const reports = useQuery({
    queryKey: ['admin-reports', '30d'],
    queryFn: () => adminService.reports('30d'),
    enabled: access.can('reports.read'),
  });
  const orders = useQuery({
    queryKey: ['admin-orders'],
    queryFn: () => adminService.orders(),
    enabled: access.can('orders.read'),
  });
  const orderValue = (orders.data?.items ?? []).reduce((sum, o) => sum + o.totals.total, 0);
  const points = reports.data?.points ?? [];
  const visits = points.reduce((s, p) => s + p.visits, 0);
  const rfqs = points.reduce((s, p) => s + p.rfqs, 0);
  const orderCount = points.reduce((s, p) => s + p.orders, 0);

  return (
    <Query q={q}>
      {(s) => (
        <div className="space-y-6">
          <PageHeader
            title={t('admin.overview')}
            subtitle={access.isMain ? t('admin.overviewMainSub') : t('admin.overviewSubAdminSub')}
            actions={
              <span className="flex flex-wrap items-center gap-2">
                <AdminLevelBadge />
                <DataSourceBadge />
              </span>
            }
          />

          {(access.isMain || access.canAny(['overview.read', 'users.read', 'ecosystem.read'])) && (
            <section aria-label={t('admin.ecosystem')}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg">{t('admin.ecosystem')}</h2>
                <Link href="/admin/ecosystem" className="text-sm font-semibold text-primary">
                  {t('admin.viewAll')}
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard value={f.num(s.users)} label={t('admin.stats.users')} href={access.can('users.read') ? '/admin/users' : undefined} />
                <StatCard value={f.num(s.partners)} label={t('admin.stats.partners')} tone="text" href="/admin/ecosystem" />
                <StatCard value={f.num(s.professionals)} label={t('admin.stats.professionals')} tone="text" href="/admin/ecosystem" />
                <StatCard value={f.num(s.pendingReview)} label={t('admin.stats.pending')} tone="success" href="/admin/approvals" />
              </div>
            </section>
          )}

          {access.can('reports.read') && (
            <section className="card p-5" aria-label={t('admin.business')}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg">{t('admin.business')}</h2>
                <Link href="/admin/analytics" className="text-sm font-semibold text-primary">
                  {t('admin.viewAnalytics')}
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard value={f.num(visits)} label={t('admin.visits30')} />
                <StatCard value={f.num(rfqs)} label={t('admin.rfqs30')} tone="text" />
                <StatCard value={f.num(orderCount)} label={t('admin.orders30')} tone="text" />
                <StatCard
                  value={orders.data ? f.money(orderValue) : '—'}
                  label={t('admin.orderValueLoaded')}
                  tone="success"
                  hint={orders.data ? t('admin.ordersLoaded', { n: f.num(orders.data.items.length) }) : undefined}
                />
              </div>
              <div className="mt-5 grid gap-6 lg:grid-cols-2">
                <div>
                  <h3 className="mb-2 text-base font-semibold">{t('admin.rfqTrend')}</h3>
                  <BarChart
                    label={t('admin.rfqTrend')}
                    format={(n) => f.num(n)}
                    points={points.map((p) => ({ label: p.label, value: p.rfqs, value2: p.orders }))}
                  />
                  <p className="mt-2 flex flex-wrap gap-4 text-xs text-text-muted">
                    <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-primary" aria-hidden />{t('admin.rfqs')}</span>
                    <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-navy/70" aria-hidden />{t('admin.orders')}</span>
                  </p>
                </div>
                <div className="space-y-4">
                  <h3 className="text-base font-semibold">{t('admin.funnel')}</h3>
                  <ShareRow label={t('admin.visits')} value={visits} max={visits} display={f.num(visits)} />
                  <ShareRow label={t('admin.rfqs')} value={rfqs} max={visits} display={`${f.num(rfqs)}${visits ? ` · ${f.num(Math.round((rfqs / visits) * 1000) / 10)}%` : ''}`} />
                  <ShareRow label={t('admin.orders')} value={orderCount} max={visits} display={`${f.num(orderCount)}${rfqs ? ` · ${f.num(Math.round((orderCount / rfqs) * 1000) / 10)}%` : ''}`} />
                </div>
              </div>
            </section>
          )}

          {access.canAny(['applications.decide', 'moderation.decide']) && (
            <section aria-label={t('admin.queues')}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg">{t('admin.queues')}</h2>
                <Link href="/admin/approvals" className="text-sm font-semibold text-primary">
                  {t('admin.viewAll')}
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {(
                  [
                    ['partner', '/admin/verification?role=partner', 'applications.decide'],
                    ['professional', '/admin/verification?role=professional', 'applications.decide'],
                    ['extension', '/admin/role-applications', 'applications.decide'],
                    ['moderation', '/admin/moderation', 'moderation.decide'],
                  ] as const
                )
                  .filter(([, , perm]) => access.can(perm))
                  .map(([k, h]) => (
                    <Link key={k} href={h} className="card p-4 hover:border-primary">
                      <p className="text-xl font-bold">{f.num(s.queues[k])}</p>
                      <p className="text-sm text-text-muted">{t(`admin.queue.${k}`)}</p>
                    </Link>
                  ))}
              </div>
            </section>
          )}

          {!access.isMain && !access.canAny(['applications.decide', 'moderation.decide', 'reports.read', 'users.read', 'orders.read']) && (
            <p className="card p-5 text-base text-text-muted">{t('admin.noSectionsYet')}</p>
          )}

          {access.isMain && (
            <section className="card p-5">
              <h2 className="mb-3 text-lg">{t('admin.system')}</h2>
              <ul className="grid gap-3 text-base sm:grid-cols-2 lg:grid-cols-4">
                <li className="flex items-center gap-2">
                  <Activity className="size-4 shrink-0 text-primary" aria-hidden />
                  {t('admin.api')}:{' '}
                  <Badge tone={s.system.api === 'ok' ? 'verified' : 'pending'}>
                    {t(`admin.apiState.${s.system.api}`)}
                  </Badge>
                </li>
                <li className="flex items-center gap-2">
                  <Timer className="size-4 shrink-0 text-primary" aria-hidden />
                  {t('admin.jobs', { n: f.num(s.system.pendingJobs) })}
                </li>
                <li className="flex items-center gap-2">
                  <ShieldAlert className="size-4 shrink-0 text-primary" aria-hidden />
                  {t('admin.securityEvents', { n: f.num(s.system.securityEvents) })}
                </li>
                <li className="flex items-center gap-2">
                  <Database className="size-4 shrink-0 text-primary" aria-hidden />
                  {t('admin.lastBackup', { at: f.dateTime(s.system.lastBackup) })}
                </li>
              </ul>
            </section>
          )}
        </div>
      )}
    </Query>
  );
}
