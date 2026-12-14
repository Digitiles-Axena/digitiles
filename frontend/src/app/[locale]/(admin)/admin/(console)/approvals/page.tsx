'use client';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { adminService } from '@/services/admin';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, StatCard, DataTable } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { DataSourceBadge, PermissionGate, useAdminAccess } from '@/components/admin/admin-ui';

/** Unified approvals queue: role applications + product moderation, each section permission-gated. */
export default function Approvals() {
  const t = useTranslations();
  const f = useFormat();
  const access = useAdminAccess();
  const stats = useQuery({ queryKey: ['admin-stats'], queryFn: adminService.stats });
  const apps = useQuery({
    queryKey: ['admin-apps-pending'],
    queryFn: () => adminService.applications({ status: 'pending' }),
    enabled: access.can('applications.decide'),
  });
  const mod = useQuery({
    queryKey: ['admin-mod-pending'],
    queryFn: () => adminService.moderation(),
    enabled: access.can('moderation.decide'),
  });
  return (
    <PermissionGate anyOf={['applications.decide', 'moderation.decide']}>
      <div className="space-y-6">
        <PageHeader title={t('ws.approvals')} subtitle={t('admin.approvalsSub')} actions={<DataSourceBadge />} />
        <Query q={stats}>
          {(s) => (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {access.can('applications.decide') && (
                <>
                  <StatCard value={f.num(s.queues.partner)} label={t('admin.queue.partner')} href="/admin/verification?role=partner" />
                  <StatCard value={f.num(s.queues.professional)} label={t('admin.queue.professional')} tone="text" href="/admin/verification?role=professional" />
                  <StatCard value={f.num(s.queues.extension)} label={t('admin.queue.extension')} tone="text" href="/admin/role-applications" />
                </>
              )}
              {access.can('moderation.decide') && (
                <StatCard value={f.num(s.queues.moderation)} label={t('admin.queue.moderation')} tone="success" href="/admin/moderation" />
              )}
            </div>
          )}
        </Query>

        {access.can('applications.decide') && (
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg">{t('admin.applications')}</h2>
              <Link href="/admin/role-applications" className="text-sm font-semibold text-primary">{t('admin.viewAll')}</Link>
            </div>
            <Query q={apps} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('admin.queueEmpty')} />}>
              {(d) => (
                <DataTable
                  rows={d.items.slice(0, 10)}
                  rowKey={(r) => r.id}
                  caption={t('admin.applications')}
                  columns={[
                    { key: 'a', header: t('admin.applicant'), cell: (r) => r.applicantName },
                    { key: 'r', header: t('admin.role'), cell: (r) => `${t(`workspace.${r.role}`)}${r.subtype ? ` · ${r.subtype}` : ''}`, mobileHidden: true },
                    { key: 'k', header: t('admin.kindCol'), cell: (r) => t(`admin.kind.${r.kind}`), mobileHidden: true },
                    { key: 's', header: t('admin.submitted'), cell: (r) => f.date(r.submittedAt) },
                    { key: 'st', header: t('common.status'), cell: (r) => <StatusChip status={r.status} /> },
                  ]}
                />
              )}
            </Query>
          </section>
        )}

        {access.can('moderation.decide') && (
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg">{t('ws.moderation')}</h2>
              <Link href="/admin/moderation" className="text-sm font-semibold text-primary">{t('admin.viewAll')}</Link>
            </div>
            <Query q={mod} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('admin.queueEmpty')} />}>
              {(d) => (
                <DataTable
                  rows={d.items.slice(0, 10)}
                  rowKey={(r) => r.id}
                  caption={t('ws.moderation')}
                  columns={[
                    { key: 'p', header: t('admin.listing'), cell: (r) => f.tx(r.productName) },
                    { key: 'pa', header: t('admin.stats.partners'), cell: (r) => r.partnerName, mobileHidden: true },
                    { key: 's', header: t('admin.submitted'), cell: (r) => f.date(r.submittedAt) },
                    { key: 'st', header: t('common.status'), cell: (r) => <StatusChip status={r.status} /> },
                  ]}
                />
              )}
            </Query>
          </section>
        )}
      </div>
    </PermissionGate>
  );
}
