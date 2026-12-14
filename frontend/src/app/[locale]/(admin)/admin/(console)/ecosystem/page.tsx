'use client';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { adminService } from '@/services/admin';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, StatCard } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { DataSourceBadge, PermissionGate, ShareRow, useAdminAccess } from '@/components/admin/admin-ui';
import type { User } from '@/contracts';

const GROUPS = [
  { key: 'customers', role: 'customer', subtypes: [] as string[] },
  { key: 'dealers', role: 'partner', subtypes: ['dealer', 'showroom', 'supplier', 'manufacturer'] },
  { key: 'transport', role: 'partner', subtypes: ['transport'] },
  { key: 'professionals', role: 'professional', subtypes: ['engineer', 'contractor', 'architect', 'designer'] },
  { key: 'workers', role: 'professional', subtypes: ['mistri', 'skilled_worker', 'installer'] },
] as const;

function groupUsers(users: User[], role: string, subtypes: readonly string[]) {
  return users.filter((u) =>
    u.roles.some((r) => r.role === role && (subtypes.length === 0 || subtypes.includes(r.subtype ?? ''))),
  );
}

/** Whole-ecosystem control view: customers, dealers/manufacturers, transport, professionals, workers, listings, orders. */
export default function Ecosystem() {
  const t = useTranslations();
  const f = useFormat();
  const access = useAdminAccess();
  const users = useQuery({
    queryKey: ['admin-ecosystem-users'],
    queryFn: () => adminService.users({ pageSize: 100 }),
    enabled: access.can('users.read'),
  });
  const listings = useQuery({
    queryKey: ['admin-mod-all'],
    queryFn: () => adminService.moderation(),
    enabled: access.canAny(['ecosystem.read', 'moderation.decide']),
  });
  const orders = useQuery({
    queryKey: ['admin-orders'],
    queryFn: () => adminService.orders(),
    enabled: access.can('orders.read'),
  });
  const rfqs = useQuery({
    queryKey: ['admin-rfqs'],
    queryFn: adminService.rfqs,
    enabled: access.can('orders.read'),
  });

  return (
    <PermissionGate anyOf={['ecosystem.read', 'users.read', 'orders.read']}>
      <div className="space-y-6">
        <PageHeader title={t('ws.ecosystem')} subtitle={t('admin.ecosystemSub')} actions={<DataSourceBadge />} />

        {users.data && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              {GROUPS.map((g) => (
                <StatCard
                  key={g.key}
                  value={f.num(groupUsers(users.data.items, g.role, g.subtypes).length)}
                  label={t(`admin.eco.${g.key}`)}
                  tone="text"
                />
              ))}
            </div>
            {users.data.total > users.data.items.length && (
              <p className="text-sm text-text-muted">
                {t('admin.loadedOfTotal', { n: f.num(users.data.items.length), total: f.num(users.data.total) })}
              </p>
            )}
            <div className="grid gap-4 lg:grid-cols-2">
              {GROUPS.map((g) => {
                const rows = groupUsers(users.data.items, g.role, g.subtypes);
                return (
                  <section key={g.key} className="card p-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-lg">{t(`admin.eco.${g.key}`)}</h2>
                      {access.can('users.read') && (
                        <Link href={`/admin/users?role=${g.role}`} className="text-sm font-semibold text-primary">
                          {t('admin.viewAll')}
                        </Link>
                      )}
                    </div>
                    {rows.length === 0 ? (
                      <p className="py-4 text-sm text-text-muted">{t('admin.noDataYet')}</p>
                    ) : (
                      <ul className="divide-y divide-border">
                        {rows.slice(0, 6).map((u) => {
                          const m = u.roles.find((r) => r.role === g.role);
                          return (
                            <li key={u.id} className="flex min-w-0 items-center justify-between gap-3 py-2.5">
                              <span className="min-w-0">
                                <span className="block truncate font-medium">{u.name}</span>
                                <span className="block truncate text-sm text-text-muted">
                                  {[m?.subtype, u.district].filter(Boolean).join(' · ') || '—'}
                                </span>
                              </span>
                              {m && <StatusChip status={m.status} />}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                );
              })}

              <section className="card p-5">
                <h2 className="mb-3 text-lg">{t('admin.eco.listingsOrders')}</h2>
                <div className="space-y-4">
                  {listings.data && (
                    <ShareRow label={t('admin.listings')} value={listings.data.total} max={Math.max(1, listings.data.total)} display={f.num(listings.data.total)} />
                  )}
                  {rfqs.data && (
                    <ShareRow label={t('admin.rfqs')} value={rfqs.data.total} max={Math.max(1, rfqs.data.total)} display={f.num(rfqs.data.total)} />
                  )}
                  {orders.data && (
                    <ShareRow label={t('admin.orders')} value={orders.data.total} max={Math.max(1, orders.data.total)} display={f.num(orders.data.total)} />
                  )}
                  {!listings.data && !orders.data && !rfqs.data && (
                    <p className="text-sm text-text-muted">{t('admin.noDataYet')}</p>
                  )}
                </div>
                <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold text-primary">
                  {access.can('moderation.decide') && <Link href="/admin/moderation">{t('ws.moderation')}</Link>}
                  {access.can('orders.read') && <Link href="/admin/oversight">{t('ws.oversight')}</Link>}
                  {access.can('catalog.edit') && <Link href="/admin/catalog">{t('ws.catalog')}</Link>}
                </div>
              </section>
            </div>
          </>
        )}
        {users.isLoading && <Query q={users}>{() => null}</Query>}
        {users.isError && <Query q={users}>{() => null}</Query>}
        {!users.data && !users.isLoading && !users.isError && orders.data && (
          <EmptyState title={t('admin.noDataYet')} body={t('admin.ecosystemOrdersOnly')} />
        )}
      </div>
    </PermissionGate>
  );
}
