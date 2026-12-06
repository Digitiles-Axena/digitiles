'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { adminService } from '@/services/admin';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, DataTable, Pagination } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Input, Select } from '@/components/ui/input';

export default function AdminUsers() {
  const t = useTranslations();
  const f = useFormat();
  const [q, setQ] = React.useState('');
  const [role, setRole] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [page, setPage] = React.useState(1);
  const users = useQuery({
    queryKey: ['admin-users', q, role, status, page],
    queryFn: () =>
      adminService.users({ q: q || undefined, role: role || undefined, status: status || undefined, page }),
    placeholderData: (p) => p,
  });
  return (
    <div>
      <PageHeader title={t('ws.users')} />
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_180px_180px]">
        <Input
          type="search"
          aria-label={t('admin.searchUsers')}
          placeholder={t('admin.searchUsers')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <Select
          aria-label={t('admin.role')}
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
        >
          <option value="">{t('admin.allRoles')}</option>
          {['customer', 'partner', 'professional', 'admin'].map((r) => (
            <option key={r} value={r}>
              {t(`workspace.${r}` as 'workspace.admin')}
            </option>
          ))}
        </Select>
        <Select
          aria-label={t('common.status')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">{t('market.all')}</option>
          {['active', 'suspended', 'unverified'].map((s) => (
            <option key={s} value={s}>
              {t(`status.${s}` as 'status.active')}
            </option>
          ))}
        </Select>
      </div>
      <Query q={users} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('states.empty')} />}>
        {(d) => (
          <>
            <DataTable
              rows={d.items}
              rowKey={(r) => r.id}
              caption={t('ws.users')}
              columns={[
                {
                  key: 'n',
                  header: t('form.name'),
                  cell: (r) => (
                    <Link className="font-semibold text-primary" href={`/admin/users/${r.id}`}>
                      {r.name}
                    </Link>
                  ),
                },
                {
                  key: 'c',
                  header: t('admin.contact'),
                  cell: (r) => r.email ?? r.phone ?? '—',
                  mobileHidden: true,
                },
                {
                  key: 'roleNames',
                  header: t('admin.role'),
                  cell: (r) =>
                    r.roles.map((x) => `${t(`workspace.${x.role}`)} (${t(`status.${x.status}`)})`).join(', '),
                },
                { key: 's', header: t('common.status'), cell: (r) => <StatusChip status={r.status} /> },
                { key: 'd', header: t('admin.joined'), cell: (r) => f.date(r.createdAt), mobileHidden: true },
              ]}
            />
            <Pagination page={page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
          </>
        )}
      </Query>
    </div>
  );
}
