'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { adminService } from '@/services/admin';
import { useFormat } from '@/hooks/use-format';
import { PageHeader, DataTable, Pagination } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { Input, Select } from '@/components/ui/input';
import { Alert } from '@/components/ui/feedback';

/** Append-only audit log: there is no edit or delete affordance anywhere in the UI or API. */
export default function AuditLog() {
  const t = useTranslations();
  const f = useFormat();
  const [actor, setActor] = React.useState('');
  const [action, setAction] = React.useState('');
  const [objectType, setObjectType] = React.useState('');
  const [page, setPage] = React.useState(1);
  const q = useQuery({
    queryKey: ['admin-audit', actor, action, objectType, page],
    queryFn: () =>
      adminService.audit({
        actor: actor || undefined,
        action: action || undefined,
        objectType: objectType || undefined,
        page,
      }),
    placeholderData: (p) => p,
  });
  return (
    <div>
      <PageHeader title={t('ws.audit')} subtitle={t('admin.auditSub')} />
      <Alert tone="info">{t('admin.auditNote')}</Alert>
      <div className="mb-4 grid gap-2 sm:grid-cols-3">
        <Input
          aria-label={t('admin.actor')}
          placeholder={t('admin.actor')}
          value={actor}
          onChange={(e) => {
            setActor(e.target.value);
            setPage(1);
          }}
        />
        <Input
          aria-label={t('admin.action')}
          placeholder={t('admin.action')}
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
        />
        <Select
          aria-label={t('admin.objectType')}
          value={objectType}
          onChange={(e) => {
            setObjectType(e.target.value);
            setPage(1);
          }}
        >
          <option value="">{t('market.all')}</option>
          {[
            'user',
            'role_application',
            'product',
            'rfq',
            'quotation',
            'order',
            'booking',
            'config',
            'homepage',
          ].map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </Select>
      </div>
      <Query q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('states.empty')} />}>
        {(d) => (
          <>
            <DataTable
              rows={d.items}
              rowKey={(r) => r.id}
              caption={t('ws.audit')}
              columns={[
                { key: 'at', header: t('admin.when'), cell: (r) => f.dateTime(r.at) },
                { key: 'a', header: t('admin.actor'), cell: (r) => r.actorName },
                {
                  key: 'ac',
                  header: t('admin.action'),
                  cell: (r) => <span className="font-mono text-xs">{r.action}</span>,
                },
                {
                  key: 'o',
                  header: t('admin.objectType'),
                  cell: (r) => `${r.objectType} • ${r.objectId}`,
                  mobileHidden: true,
                },
                { key: 'd', header: t('admin.detail'), cell: (r) => r.detail },
              ]}
            />
            <Pagination page={page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
          </>
        )}
      </Query>
    </div>
  );
}
