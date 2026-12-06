'use client';
import * as React from 'react';
import { use } from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminService } from '@/services/admin';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, KeyValue } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Button } from '@/components/ui/button';
import { Textarea, Label } from '@/components/ui/input';
import { Alert } from '@/components/ui/feedback';

export default function AdminUser({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-user', id], queryFn: () => adminService.user(id) });
  const [reason, setReason] = React.useState('');
  const done = () => {
    setReason('');
    void qc.invalidateQueries({ queryKey: ['admin-user', id] });
  };
  const status = useMutation({
    mutationFn: (s: 'active' | 'suspended') => adminService.setUserStatus(id, s, reason),
    onSuccess: done,
  });
  const role = useMutation({
    mutationFn: (v: { role: string; status: string }) =>
      adminService.setRoleStatus(id, v.role, v.status, reason),
    onSuccess: done,
  });
  const err = status.error ?? role.error;
  const ok = reason.trim().length >= 5;
  return (
    <Query q={q}>
      {({ user: u, applications, audit }) => (
        <div className="space-y-6">
          <PageHeader
            title={u.name}
            crumbs={[{ label: t('ws.users'), href: '/admin/users' }, { label: u.name }]}
            actions={<StatusChip status={u.status} />}
          />
          {err && <Alert tone="error">{err instanceof ApiError ? f.tx(err.text) : t('states.error')}</Alert>}
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="space-y-4">
              <section className="card p-5">
                <KeyValue
                  rows={[
                    [t('form.email'), u.email ?? '—'],
                    [t('form.mobile'), u.phone ?? '—'],
                    [t('admin.joined'), f.date(u.createdAt)],
                    [t('admin.defaultWs'), u.defaultWorkspace ? t(`workspace.${u.defaultWorkspace}`) : '—'],
                  ]}
                />
              </section>
              <section className="card p-5">
                <h2 className="mb-2 text-md font-bold">{t('admin.roles')}</h2>
                <ul className="space-y-2">
                  {u.roles.map((r) => (
                    <li key={r.role} className="flex flex-wrap items-center gap-2">
                      <span className="flex-1">
                        {t(`workspace.${r.role}`)}
                        {r.subtype ? ` • ${r.subtype}` : ''}
                      </span>
                      <StatusChip status={r.status} />
                      {r.role !== 'admin' && r.status === 'approved' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!ok}
                          loading={role.isPending}
                          onClick={() => role.mutate({ role: r.role, status: 'suspended' })}
                        >
                          {t('admin.suspendRole')}
                        </Button>
                      )}
                      {r.role !== 'admin' && r.status === 'suspended' && (
                        <Button
                          size="sm"
                          disabled={!ok}
                          loading={role.isPending}
                          onClick={() => role.mutate({ role: r.role, status: 'approved' })}
                        >
                          {t('admin.reinstate')}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
              <section className="card p-5">
                <h2 className="mb-2 text-md font-bold">{t('admin.applications')}</h2>
                {applications.length === 0 ? (
                  <p className="text-sm text-text-muted">{t('states.empty')}</p>
                ) : (
                  <ul className="space-y-1 text-sm">
                    {applications.map((a) => (
                      <li key={a.id} className="flex justify-between">
                        <Link className="text-primary" href={`/admin/verification/${a.id}`}>
                          {a.role} • {a.subtype} • {t(`admin.kind.${a.kind}`)}
                        </Link>
                        <StatusChip status={a.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section className="card p-5">
                <h2 className="mb-2 text-md font-bold">{t('ws.audit')}</h2>
                <ul className="space-y-1 text-sm">
                  {audit.map((a) => (
                    <li key={a.id}>
                      <span className="text-text-muted">{f.dateTime(a.at)}</span> — {a.action} — {a.detail}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
            <aside className="card h-fit space-y-3 p-5">
              <h2 className="text-md font-bold">{t('admin.accountActions')}</h2>
              <div>
                <Label htmlFor="u-reason">{t('admin.reason')}</Label>
                <Textarea id="u-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
                <p className="text-sm text-text-muted">{t('validation.reasonRequired')}</p>
              </div>
              {u.status === 'active' ? (
                <Button
                  block
                  variant="danger"
                  disabled={!ok}
                  loading={status.isPending}
                  onClick={() => status.mutate('suspended')}
                >
                  {t('admin.suspendAccount')}
                </Button>
              ) : (
                <Button
                  block
                  disabled={!ok}
                  loading={status.isPending}
                  onClick={() => status.mutate('active')}
                >
                  {t('admin.reactivate')}
                </Button>
              )}
              <p className="text-xs text-text-muted">{t('admin.auditNote')}</p>
            </aside>
          </div>
        </div>
      )}
    </Query>
  );
}
