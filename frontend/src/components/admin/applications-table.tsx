'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { adminService } from '@/services/admin';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, DataTable } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select } from '@/components/ui/input';

/** Shared queue for verification (initial applications) and role applications (extensions). */
export function ApplicationsQueue({
  kind,
  initialRole,
}: {
  kind: 'initial' | 'extension';
  initialRole?: string;
}) {
  const t = useTranslations();
  const f = useFormat();
  const [status, setStatus] = React.useState('pending');
  const [role, setRole] = React.useState(initialRole ?? '');
  const q = useQuery({
    queryKey: ['admin-apps', kind, status, role],
    queryFn: () =>
      adminService.applications({
        kind,
        status: status === 'all' ? undefined : status,
        role: role || undefined,
      }),
  });
  return (
    <div>
      <PageHeader
        title={kind === 'initial' ? t('ws.verification') : t('ws.applications')}
        subtitle={kind === 'initial' ? t('admin.verificationSub') : t('admin.applicationsSub')}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Tabs value={status} onValueChange={setStatus}>
          <TabsList>
            {['pending', 'needs_info', 'approved', 'rejected', 'all'].map((s) => (
              <TabsTrigger key={s} value={s}>
                {s === 'all' ? t('market.all') : t(`status.${s}` as 'status.pending')}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Select
          aria-label={t('admin.role')}
          className="w-auto"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="">{t('admin.allRoles')}</option>
          <option value="partner">{t('workspace.partner')}</option>
          <option value="professional">{t('workspace.professional')}</option>
        </Select>
      </div>
      <Query q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('admin.queueEmpty')} />}>
        {(d) => (
          <DataTable
            rows={d.items}
            rowKey={(r) => r.id}
            caption={t('ws.verification')}
            columns={[
              {
                key: 'n',
                header: t('admin.applicant'),
                cell: (r) => (
                  <Link className="font-semibold text-primary" href={`/admin/verification/${r.id}`}>
                    {r.applicantName}
                  </Link>
                ),
              },
              {
                key: 'r',
                header: t('admin.role'),
                cell: (r) => `${t(`workspace.${r.role}`)} • ${r.subtype}`,
              },
              {
                key: 'd',
                header: t('apply.documents'),
                cell: (r) => f.num(r.documents.length),
                mobileHidden: true,
              },
              { key: 'at', header: t('admin.submitted'), cell: (r) => f.date(r.submittedAt) },
              { key: 's', header: t('common.status'), cell: (r) => <StatusChip status={r.status} /> },
            ]}
          />
        )}
      </Query>
    </div>
  );
}
