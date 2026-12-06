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

export default function AdminOverview() {
  const t = useTranslations();
  const f = useFormat();
  const q = useQuery({ queryKey: ['admin-stats'], queryFn: adminService.stats });
  return (
    <Query q={q}>
      {(s) => (
        <div className="space-y-6">
          <PageHeader title={t('admin.overview')} subtitle={t('admin.overviewSub')} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard value={f.num(s.users)} label={t('admin.stats.users')} href="/admin/users" />
            <StatCard value={f.num(s.partners)} label={t('admin.stats.partners')} tone="text" />
            <StatCard value={f.num(s.professionals)} label={t('admin.stats.professionals')} tone="text" />
            <StatCard
              value={f.num(s.pendingReview)}
              label={t('admin.stats.pending')}
              tone="success"
              href="/admin/verification"
            />
          </div>
          <section>
            <h2 className="mb-3 text-lg">{t('admin.queues')}</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {(
                [
                  ['partner', '/admin/verification?role=partner'],
                  ['professional', '/admin/verification?role=professional'],
                  ['extension', '/admin/role-applications'],
                  ['moderation', '/admin/moderation'],
                ] as const
              ).map(([k, h]) => (
                <Link key={k} href={h} className="card p-4 hover:border-primary">
                  <p className="text-xl font-bold">{f.num(s.queues[k])}</p>
                  <p className="text-sm text-text-muted">{t(`admin.queue.${k}`)}</p>
                </Link>
              ))}
            </div>
          </section>
          <section className="card p-5">
            <h2 className="mb-3 text-lg">{t('admin.system')}</h2>
            <ul className="grid gap-3 text-base sm:grid-cols-2 lg:grid-cols-4">
              <li className="flex items-center gap-2">
                <Activity className="size-4 text-primary" aria-hidden />
                {t('admin.api')}:{' '}
                <Badge tone={s.system.api === 'ok' ? 'verified' : 'pending'}>
                  {t(`admin.apiState.${s.system.api}`)}
                </Badge>
              </li>
              <li className="flex items-center gap-2">
                <Timer className="size-4 text-primary" aria-hidden />
                {t('admin.jobs', { n: f.num(s.system.pendingJobs) })}
              </li>
              <li className="flex items-center gap-2">
                <ShieldAlert className="size-4 text-primary" aria-hidden />
                {t('admin.securityEvents', { n: f.num(s.system.securityEvents) })}
              </li>
              <li className="flex items-center gap-2">
                <Database className="size-4 text-primary" aria-hidden />
                {t('admin.lastBackup', { at: f.dateTime(s.system.lastBackup) })}
              </li>
            </ul>
          </section>
        </div>
      )}
    </Query>
  );
}
